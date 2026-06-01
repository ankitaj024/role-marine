import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateDefectCommentDto } from './dto/create-defect-comment.dto';
import { UpdateDefectCommentDto } from './dto/update-defect-comment.dto';
import { NotificationService } from '../notification/notification.service';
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
  pleaseProvideValidCompanyId,
  updateOwnCommentOnly,
  deleteOwnCommentOnly,
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response, cleanDefectNumber } from '../utils/common';
import { RlsUserContext } from '../common/interfaces/rls-user-context.interface';

@Injectable()
export class DefectCommentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  // ----------------------------------------------
  // CREATE DEFECT COMMENT
  // ----------------------------------------------
  async create(
    user: RlsUserContext,
    createDefectCommentDto: CreateDefectCommentDto,
    authorId: string,
    companyId?: string,
  ) {
    try {
      if (!createDefectCommentDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      if (createDefectCommentDto.authorId) {
        authorId = createDefectCommentDto.authorId;
      }

      // Perform all DB operations inside RLS context
      const { newComment, defectCreatedById, defectAssignedToId } =
        await this.prisma.withRLS(user, async (tx) => {
          const defect = await tx.defect.findUnique({
            where: { id: createDefectCommentDto.defectId },
          });
          if (!defect) {
            throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
          }

          const author = await tx.user.findUnique({ where: { id: authorId } });
          if (!author) {
            throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
          }

          const sanitizedDto: any = {
            defectId: createDefectCommentDto.defectId,
            authorId: authorId,
            companyId: companyId || defect.companyId,
            comment: createDefectCommentDto.comment.trim(),
            attachmentKey: createDefectCommentDto.attachmentKey?.trim() || null,
          };

          if (createDefectCommentDto.commentType !== undefined) {
            sanitizedDto.commentType = createDefectCommentDto.commentType;
          }

          const newComment = await tx.defectComment.create({
            data: sanitizedDto,
            include: {
              defect: {
                select: {
                  id: true,
                  status: true,
                  defectNumber: true,
                  title: true,
                  companyId: true,
                  createdById: true,
                  assignedToId: true,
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

          return {
            newComment,
            defectCreatedById: newComment.defect.createdById,
            defectAssignedToId: newComment.defect.assignedToId,
          };
        });

      // Notifications are sent OUTSIDE of withRLS — they write for other users
      const defectData = newComment.defect;
      if (defectData) {
        defectData.defectNumber = cleanDefectNumber(defectData.defectNumber);
      }

      if (defectCreatedById) {
        await this.notificationService.create({
          userId: defectCreatedById,
          companyId: defectData.companyId,
          title: 'New Comment on Defect',
          message: `New comment on defect ${defectData.defectNumber}: ${defectData.title}`,
          type: 'DEFECT_COMMENT',
          metadata: {
            defectId: defectData.id,
            defectNumber: defectData.defectNumber,
          },
        });
      }
      if (defectAssignedToId) {
        await this.notificationService.create({
          userId: defectAssignedToId,
          companyId: defectData.companyId,
          title: 'New Comment on Defect',
          message: `New comment on defect ${defectData.defectNumber}: ${defectData.title}`,
          type: 'DEFECT_COMMENT',
          metadata: {
            defectId: defectData.id,
            defectNumber: defectData.defectNumber,
          },
        });
      }

      return response(
        HttpStatus.CREATED,
        defectCommentCreatedSuccessfully,
        newComment,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // GET ALL COMMENTS FOR A DEFECT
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

        const comments = await tx.defectComment.findMany({
          where: { defectId },
          include: {
            author: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        });

        return response(
          HttpStatus.OK,
          defectCommentfoundSuccessfully,
          comments,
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
  // GET COMMENT BY ID
  // ----------------------------------------------
  async findOne(user: RlsUserContext, id: string, companyId?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const comment = await tx.defectComment.findUnique({
          where: { id },
          include: {
            defect: {
              select: {
                id: true,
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

        if (comment.defect?.companyId !== companyId) {
          throw new HttpException(defectCommentNotFound, HttpStatus.NOT_FOUND);
        }

        return response(HttpStatus.OK, defectCommentfoundSuccessfully, comment);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // UPDATE COMMENT
  // ----------------------------------------------
  async update(
    user: RlsUserContext,
    id: string,
    companyId: string,
    updateDefectCommentDto: UpdateDefectCommentDto,
    userId: string,
  ) {
    try {
      if (!id) {
        throw new HttpException(
          pleaseProvideValidCompanyId,
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!updateDefectCommentDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const comment = await tx.defectComment.findUnique({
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

        if (companyId && comment.defect.companyId !== companyId) {
          throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
        }

        if (comment.authorId !== userId) {
          throw new HttpException(updateOwnCommentOnly, HttpStatus.FORBIDDEN);
        }

        const updateData: any = {};
        if (updateDefectCommentDto.comment) {
          updateData.comment = updateDefectCommentDto.comment.trim();
        }
        if (updateDefectCommentDto.attachmentKey !== undefined) {
          updateData.attachmentKey =
            updateDefectCommentDto.attachmentKey?.trim() || null;
        }
        if (updateDefectCommentDto.commentType !== undefined) {
          updateData.commentType = updateDefectCommentDto.commentType;
        }

        const updatedComment = await tx.defectComment.update({
          where: { id },
          data: updateData,
          include: {
            defect: {
              select: {
                id: true,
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

        return response(
          HttpStatus.OK,
          defectCommentUpdatedSuccessfully,
          updatedComment,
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
  // DELETE COMMENT
  // ----------------------------------------------
  async delete(user: RlsUserContext, id: string, userId: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const comment = await tx.defectComment.findUnique({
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

        if (comment.authorId !== userId) {
          throw new HttpException(deleteOwnCommentOnly, HttpStatus.FORBIDDEN);
        }

        const deletedComment = await tx.defectComment.delete({ where: { id } });

        return response(
          HttpStatus.OK,
          defectCommentDeletedSuccessfully,
          deletedComment,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
