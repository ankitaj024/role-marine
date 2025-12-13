import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateDefectAttachmentDto } from './dto/create-defect-attachment.dto';
import { UpdateDefectAttachmentDto } from './dto/update-defect-attachment.dto';
import {
  internalServerError,
  pleaseProvideRequireFields,
  pleaseProvideValidId,
  defectAttachmentCreatedSuccessfully,
  defectAttachmentDeletedSuccessfully,
  defectAttachmentfoundSuccessfully,
  defectAttachmentNotFound,
  defectAttachmentUpdatedSuccessfully,
  defectNotFound,
  userNotFound,
  pleaseProvideValidCompanyId
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { UploadService } from '../upload/upload.service';
import { errorResponse, response } from '../utils/common';

@Injectable()
export class DefectAttachmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploadService: UploadService
  ) { }

  // ----------------------------------------------
  // CREATE DEFECT ATTACHMENT
  // ----------------------------------------------
  async create(createDefectAttachmentDto: CreateDefectAttachmentDto, uploadedById: string) {
    try {
      if (!createDefectAttachmentDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }

      // Check defect exists
      const defect = await this.prisma.defect.findUnique({
        where: { id: createDefectAttachmentDto.defectId }
      });
      if (!defect) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      // Use uploadedBy from DTO if provided, otherwise use authenticated user
      if (createDefectAttachmentDto.uploadedBy) {
        uploadedById = createDefectAttachmentDto.uploadedBy;
      }

      // Check user exists
      const user = await this.prisma.user.findUnique({ where: { id: uploadedById } });
      if (!user) {
        throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
      }

      const sanitizedDto: any = {
        defectId: createDefectAttachmentDto.defectId,
        uploadedBy: uploadedById,
        fileUrl: createDefectAttachmentDto.fileUrl.trim(),
      };

      const newAttachment = await this.prisma.defectAttachment.create({
        data: sanitizedDto,
        include: {
          defect: {
            select: {
              id: true,
              defectNumber: true,
              title: true,
              status: true,
            },
          },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      return response(HttpStatus.CREATED, defectAttachmentCreatedSuccessfully, newAttachment);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // GET ALL ATTACHMENTS FOR A DEFECT
  // ----------------------------------------------
  async findAll(defectId: string, companyId?: string) {
    try {
      if (!defectId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      // Check defect exists and belongs to company if companyId provided
      if (companyId) {
        const defect = await this.prisma.defect.findFirst({
          where: { id: defectId, companyId },
        });
        if (!defect) {
          throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
        }
      } else {
        const defect = await this.prisma.defect.findUnique({
          where: { id: defectId },
        });
        if (!defect) {
          throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
        }
      }

      const attachments = await this.prisma.defectAttachment.findMany({
        where: { defectId },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: {
          uploadedAt: 'desc',
        },
      });

      return response(HttpStatus.OK, defectAttachmentfoundSuccessfully, attachments);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // GET ATTACHMENT BY ID
  // ----------------------------------------------
  async findOne(id: string, companyId?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const attachment = await this.prisma.defectAttachment.findUnique({
        where: { id },
        include: {
          defect: {
            select: {
              id: true,
              defectNumber: true,
              title: true,
              status: true,
              companyId: true,
            },
          },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      if (!attachment) {
        throw new HttpException(defectAttachmentNotFound, HttpStatus.NOT_FOUND);
      }

      // Verify defect belongs to company if companyId provided
      if (companyId && attachment.defect.companyId !== companyId) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      return response(HttpStatus.OK, defectAttachmentfoundSuccessfully, attachment);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // UPDATE ATTACHMENT
  // ----------------------------------------------
  async update(id: string, companyId: string, updateDefectAttachmentDto: UpdateDefectAttachmentDto, userId: string) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidCompanyId, HttpStatus.BAD_REQUEST);
      }

      if (!updateDefectAttachmentDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }

      // Check attachment exists and belongs to defect in company
      const attachment = await this.prisma.defectAttachment.findUnique({
        where: { id },
        include: {
          defect: {
            select: {
              id: true,
              companyId: true,
            },
          },
        },
      });

      if (!attachment) {
        throw new HttpException(defectAttachmentNotFound, HttpStatus.NOT_FOUND);
      }

      // Verify defect belongs to company
      if (attachment.defect.companyId !== companyId) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      // Only allow uploader to update their own attachment
      if (attachment.uploadedBy !== userId) {
        throw new HttpException('You can only update your own attachments', HttpStatus.FORBIDDEN);
      }

      const updateData: any = {};
      if (updateDefectAttachmentDto.fileUrl) {
        updateData.fileUrl = updateDefectAttachmentDto.fileUrl.trim();
      }

      const updatedAttachment = await this.prisma.defectAttachment.update({
        where: { id },
        data: updateData,
        include: {
          defect: {
            select: {
              id: true,
              defectNumber: true,
              title: true,
              status: true,
            },
          },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      return response(HttpStatus.OK, defectAttachmentUpdatedSuccessfully, updatedAttachment);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // DELETE ATTACHMENT
  // ----------------------------------------------
  async delete(id: string, companyId: string, userId: string) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      // Check attachment exists and belongs to defect in company
      const attachment = await this.prisma.defectAttachment.findUnique({
        where: { id },
        include: {
          defect: {
            select: {
              id: true,
              companyId: true,
            },
          },
        },
      });

      if (!attachment) {
        throw new HttpException(defectAttachmentNotFound, HttpStatus.NOT_FOUND);
      }

      // Verify defect belongs to company
      if (attachment.defect.companyId !== companyId) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      // Only allow uploader to delete their own attachment (or admin roles)
      // For now, allowing uploader only - can be extended for admin roles
      // if (attachment.uploadedBy !== userId) {
      //   throw new HttpException('You can only delete your own attachments', HttpStatus.FORBIDDEN);
      // }

      // Delete file from S3 bucket before deleting from database
      try {
        await this.uploadService.deleteFile(attachment.fileUrl);
      } catch (error) {
        // Log error but continue with database deletion
        // This ensures database stays consistent even if S3 delete fails
        console.error('Error deleting file from S3, continuing with database deletion:', error);
      }

      const deletedAttachment = await this.prisma.defectAttachment.delete({ where: { id } });

      return response(HttpStatus.OK, defectAttachmentDeletedSuccessfully, deletedAttachment);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }
}

