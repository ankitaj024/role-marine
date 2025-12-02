import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateDefectCommentDto } from './dto/create-defect-comment.dto';
import { UpdateDefectCommentDto } from './dto/update-defect-comment.dto';
import {
  internalServerError,
  pleaseProvideRequireFields,
  pleaseProvideValidId,
  defectCommentCreatedSuccessfully,
  defectCommentDeletedSuccessfully,
  defectCommentfoundSuccessfully,
  defectCommentNotFound,
  defectCommentUpdatedSuccessfully,
  defectNotFound,
  userNotFound,
  pleaseProvideValidCompanyId
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';

@Injectable()
export class DefectCommentService {
  constructor(private readonly prisma: PrismaService) { }

  // ----------------------------------------------
  // CREATE DEFECT COMMENT
  // ----------------------------------------------
  async create(createDefectCommentDto: CreateDefectCommentDto, authorId: string) {
    try {
      if (!createDefectCommentDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }
      console.log(createDefectCommentDto);

      // Check defect exists
      const defect = await this.prisma.defect.findUnique({ 
        where: { id: createDefectCommentDto.defectId } 
      });
      if (!defect) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }
      if(createDefectCommentDto.authorId){
        authorId = createDefectCommentDto.authorId;
      }
      // Check author user exists
      const author = await this.prisma.user.findUnique({ where: { id: authorId } });
      if (!author) {
        throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
      }

      const sanitizedDto = {
        defectId: createDefectCommentDto.defectId,
        authorId: authorId,
        comment: createDefectCommentDto.comment.trim(),
        attachmentKey: createDefectCommentDto.attachmentKey?.trim() || null,
      };

      const newComment = await this.prisma.defectComment.create({
        data: sanitizedDto,
        include: {
          defect: {
            select: {
              id: true,
              equipmentName: true,
              status: true,
            },
          },
          author: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      return response(HttpStatus.CREATED, defectCommentCreatedSuccessfully, newComment);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // GET ALL COMMENTS FOR A DEFECT
  // ----------------------------------------------
  async findAll(defectId: string, companyId?: string) {
    try {
      if (!defectId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      // Check defect exists and belongs to company if companyId provided
      const where: any = { defectId };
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

      const comments = await this.prisma.defectComment.findMany({
        where,
        include: {
          author: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      return response(HttpStatus.OK, defectCommentfoundSuccessfully, comments);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // GET COMMENT BY ID
  // ----------------------------------------------
  async findOne(id: string, companyId?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const comment = await this.prisma.defectComment.findUnique({
        where: { id },
        include: {
          defect: {
            select: {
              id: true,
              equipmentName: true,
              status: true,
              companyId: true,
            },
          },
          author: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      if (!comment) {
        throw new HttpException(defectCommentNotFound, HttpStatus.NOT_FOUND);
      }

      // Check if defect belongs to company if companyId provided
      if (companyId && comment.defect.companyId !== companyId) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      return response(HttpStatus.OK, defectCommentfoundSuccessfully, comment);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // UPDATE COMMENT
  // ----------------------------------------------
  async update(id: string, companyId: string, updateDefectCommentDto: UpdateDefectCommentDto, userId: string) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidCompanyId, HttpStatus.BAD_REQUEST);
      }

      if (!updateDefectCommentDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }

      // Check comment exists and belongs to defect in company
      const comment = await this.prisma.defectComment.findUnique({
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

      if (!comment) {
        throw new HttpException(defectCommentNotFound, HttpStatus.NOT_FOUND);
      }

      // Verify defect belongs to company
      if (comment.defect.companyId !== companyId) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      // Only allow author to update their own comment
      if (comment.authorId !== userId) {
        throw new HttpException('You can only update your own comments', HttpStatus.FORBIDDEN);
      }

      const updateData: any = {};
      if (updateDefectCommentDto.comment) {
        updateData.comment = updateDefectCommentDto.comment.trim();
      }
      if (updateDefectCommentDto.attachmentKey !== undefined) {
        updateData.attachmentKey = updateDefectCommentDto.attachmentKey?.trim() || null;
      }

      const updatedComment = await this.prisma.defectComment.update({
        where: { id },
        data: updateData,
        include: {
          defect: {
            select: {
              id: true,
              equipmentName: true,
              status: true,
            },
          },
          author: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      return response(HttpStatus.OK, defectCommentUpdatedSuccessfully, updatedComment);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // DELETE COMMENT
  // ----------------------------------------------
  async delete(id: string, companyId: string, userId: string) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      // Check comment exists and belongs to defect in company
      const comment = await this.prisma.defectComment.findUnique({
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

      if (!comment) {
        throw new HttpException(defectCommentNotFound, HttpStatus.NOT_FOUND);
      }

      // Verify defect belongs to company
      if (comment.defect.companyId !== companyId) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      // Only allow author to delete their own comment (or admin roles)
      // For now, allowing author only - can be extended for admin roles
      if (comment.authorId !== userId) {
        throw new HttpException('You can only delete your own comments', HttpStatus.FORBIDDEN);
      }

      const deletedComment = await this.prisma.defectComment.delete({ where: { id } });

      return response(HttpStatus.OK, defectCommentDeletedSuccessfully, deletedComment);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }
}

