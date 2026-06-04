import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReminderDto } from './dto/create-reminder.dto';
import { UpdateReminderDto } from './dto/update-reminder.dto';
import { RlsUserContext } from '../common/interfaces/rls-user-context.interface';
import { errorResponse, response } from '../utils/common';
import {
  internalServerError,
  pleaseProvideRequireFields,
  pleaseProvideValidId,
  reminderCreatedSuccessfully,
  reminderSchedulesRetrievedSuccessfully,
  reminderScheduleRetrievedSuccessfully,
  reminderScheduleNotFound,
  reminderScheduleUpdatedSuccessfully,
  reminderScheduleDeletedSuccessfully,
} from '../utils/constant';

@Injectable()
export class ReminderService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userCtx: RlsUserContext, createDto: CreateReminderDto) {
    try {
      if (!createDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      return await this.prisma.withRLS(userCtx, async (tx) => {
        const reminder = await tx.userReminder.create({
          data: {
            userId: userCtx.id,
            type: createDto.type,
            leadDays: createDto.leadDays ?? 7,
            channel: createDto.channel ?? 'BOTH',
            isEnabled: createDto.isEnabled ?? true,
            isCustom: createDto.isCustom ?? false,
            label: createDto.label,
            scheduleExpr: createDto.scheduleExpr,
            companyId: userCtx.companyId,
          },
        });

        return response(
          HttpStatus.CREATED,
          reminderCreatedSuccessfully,
          reminder,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async findAll(userCtx: RlsUserContext) {
    try {
      return await this.prisma.withRLS(userCtx, async (tx) => {
        const reminders = await tx.userReminder.findMany({
          where: { userId: userCtx.id },
          orderBy: { createdAt: 'desc' },
        });

        return response(
          HttpStatus.OK,
          reminderSchedulesRetrievedSuccessfully,
          reminders,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async findOne(userCtx: RlsUserContext, id: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(userCtx, async (tx) => {
        const reminder = await tx.userReminder.findUnique({
          where: { id },
        });

        if (!reminder) {
          throw new HttpException(reminderScheduleNotFound, HttpStatus.NOT_FOUND);
        }

        return response(
          HttpStatus.OK,
          reminderScheduleRetrievedSuccessfully,
          reminder,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async update(userCtx: RlsUserContext, id: string, updateDto: UpdateReminderDto) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(userCtx, async (tx) => {
        const reminder = await tx.userReminder.findUnique({
          where: { id },
        });

        if (!reminder) {
          throw new HttpException(reminderScheduleNotFound, HttpStatus.NOT_FOUND);
        }

        const updateData: any = {};
        if (updateDto.type !== undefined) updateData.type = updateDto.type;
        if (updateDto.leadDays !== undefined) updateData.leadDays = updateDto.leadDays;
        if (updateDto.channel !== undefined) updateData.channel = updateDto.channel;
        if (updateDto.isEnabled !== undefined) updateData.isEnabled = updateDto.isEnabled;
        if (updateDto.isCustom !== undefined) updateData.isCustom = updateDto.isCustom;
        if (updateDto.label !== undefined) updateData.label = updateDto.label;
        if (updateDto.scheduleExpr !== undefined) updateData.scheduleExpr = updateDto.scheduleExpr;

        const updated = await tx.userReminder.update({
          where: { id },
          data: updateData,
        });

        return response(
          HttpStatus.OK,
          reminderScheduleUpdatedSuccessfully,
          updated,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async remove(userCtx: RlsUserContext, id: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(userCtx, async (tx) => {
        const reminder = await tx.userReminder.findUnique({
          where: { id },
        });

        if (!reminder) {
          throw new HttpException(reminderScheduleNotFound, HttpStatus.NOT_FOUND);
        }

        await tx.userReminder.delete({
          where: { id },
        });

        return response(
          HttpStatus.OK,
          reminderScheduleDeletedSuccessfully,
          reminder,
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
