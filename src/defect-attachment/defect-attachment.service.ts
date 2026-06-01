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
  pleaseProvideValidCompanyId,
  userNotFoundWithId,
  updateOwnAttachmentOnly,
  deleteOwnAttachmentOnly,
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { UploadService } from '../upload/upload.service';
import { errorResponse, response, cleanDefectNumber } from '../utils/common';
import { RlsUserContext } from '../common/interfaces/rls-user-context.interface';

@Injectable()
export class DefectAttachmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploadService: UploadService,
  ) {}

  // ----------------------------------------------
  // CREATE DEFECT ATTACHMENT
  // ----------------------------------------------
  async create(
    user: RlsUserContext,
    createDefectAttachmentDto: CreateDefectAttachmentDto,
    uploadedById: string,
    companyId?: string,
  ) {
    try {
      if (!createDefectAttachmentDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const defect = await tx.defect.findUnique({
          where: { id: createDefectAttachmentDto.defectId },
        });
        if (!defect) {
          throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
        }

        if (uploadedById) {
          const userRecord = await tx.user.findUnique({
            where: { id: uploadedById },
          });
          if (!userRecord) {
            throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
          }
        }

        const newAttachment = await tx.defectAttachment.create({
          data: {
            defectId: createDefectAttachmentDto.defectId,
            fileUrl: createDefectAttachmentDto.fileUrl,
            uploadedBy: uploadedById || null,
            companyId: companyId || defect.companyId,
          } as any,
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

        if (newAttachment.defect) {
          newAttachment.defect.defectNumber = cleanDefectNumber(newAttachment.defect.defectNumber);
        }

        return response(
          HttpStatus.CREATED,
          defectAttachmentCreatedSuccessfully,
          newAttachment,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // GET ALL ATTACHMENTS FOR A DEFECT
  // ----------------------------------------------
  async findAll(user: RlsUserContext, defectId: string, companyId?: string) {
    try {
      if (!defectId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const defect = await tx.defect.findFirst({
          where: { id: defectId, companyId },
        });

        if (!defect) {
          throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
        }

        const attachments = await tx.defectAttachment.findMany({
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
          orderBy: { uploadedAt: 'desc' },
        });

        return response(
          HttpStatus.OK,
          defectAttachmentfoundSuccessfully,
          attachments,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // GET ATTACHMENT BY ID
  // ----------------------------------------------
  async findOne(user: RlsUserContext, id: string, companyId?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const attachment = await tx.defectAttachment.findUnique({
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
          throw new HttpException(
            defectAttachmentNotFound,
            HttpStatus.NOT_FOUND,
          );
        }

        if (attachment.defect.companyId !== companyId) {
          throw new HttpException(
            defectAttachmentNotFound,
            HttpStatus.NOT_FOUND,
          );
        }

        if (attachment.defect) {
          attachment.defect.defectNumber = cleanDefectNumber(attachment.defect.defectNumber);
        }

        return response(
          HttpStatus.OK,
          defectAttachmentfoundSuccessfully,
          attachment,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // UPDATE ATTACHMENT
  // ----------------------------------------------
  async update(
    user: RlsUserContext,
    id: string,
    companyId: string,
    updateDefectAttachmentDto: UpdateDefectAttachmentDto,
    userId: string,
  ) {
    try {
      if (!id) {
        throw new HttpException(
          pleaseProvideValidCompanyId,
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!updateDefectAttachmentDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const attachment = await tx.defectAttachment.findUnique({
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
          throw new HttpException(
            defectAttachmentNotFound,
            HttpStatus.NOT_FOUND,
          );
        }

        if (companyId && attachment.defect.companyId !== companyId) {
          throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
        }

        if (attachment.uploadedBy !== userId) {
          throw new HttpException(
            updateOwnAttachmentOnly,
            HttpStatus.FORBIDDEN,
          );
        }

        const updateData: any = {};
        if (updateDefectAttachmentDto.fileUrl) {
          updateData.fileUrl = updateDefectAttachmentDto.fileUrl.trim();
        }

        const updatedAttachment = await tx.defectAttachment.update({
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

        if (updatedAttachment.defect) {
          updatedAttachment.defect.defectNumber = cleanDefectNumber(updatedAttachment.defect.defectNumber);
        }

        return response(
          HttpStatus.OK,
          defectAttachmentUpdatedSuccessfully,
          updatedAttachment,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // DELETE ATTACHMENT
  // ----------------------------------------------
  async delete(user: RlsUserContext, id: string, userId: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      // Fetch attachment info inside RLS to respect row-level visibility
      const { fileUrl } = await this.prisma.withRLS(user, async (tx) => {
        const attachment = await tx.defectAttachment.findUnique({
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
          throw new HttpException(
            defectAttachmentNotFound,
            HttpStatus.NOT_FOUND,
          );
        }

        await tx.defectAttachment.delete({ where: { id } });

        return { fileUrl: attachment.fileUrl };
      });

      // Delete from S3 OUTSIDE of the DB transaction
      try {
        await this.uploadService.deleteFile(fileUrl);
      } catch (error) {
        console.error('Error deleting file from S3, continuing:', error);
      }

      return response(HttpStatus.OK, defectAttachmentDeletedSuccessfully, null);
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
