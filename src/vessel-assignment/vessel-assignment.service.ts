import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateVesselAssignmentDto } from './dto/create-vessel-assignment.dto';
import { UpdateVesselAssignmentDto } from './dto/update-vessel-assignment.dto';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import { RlsUserContext } from '../common/interfaces/rls-user-context.interface';
import {
  internalServerError,
  pleaseProvideRequireFields,
  pleaseProvideValidId,
  pleaseProvideValidCompanyId,
  vesselAssignmentNotFound,
  vesselAssignmentCreatedSuccessfully,
  vesselAssignmentUpdatedSuccessfully,
  vesselAssignmentDeletedSuccessfully,
  vesselAssignmentFoundSuccessfully,
} from '../utils/constant';

@Injectable()
export class VesselAssignmentService {
  constructor(private readonly prisma: PrismaService) {}

  // ----------------------------------------------
  // CREATE ASSIGNMENT
  // ----------------------------------------------
  async create(createDto: CreateVesselAssignmentDto, user: RlsUserContext) {
    try {
      if (!createDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }

      const companyId = user.companyId || createDto.companyId;
      if (!companyId) {
        throw new HttpException(pleaseProvideValidCompanyId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const dataPayload: any = {
          vesselId: createDto.vesselId,
          type: createDto.type,
          companyId: companyId,
          fleetId: createDto.fleetId,
          techSupId: createDto.techSupId,
          marineSupId: createDto.marineSupId,
          hseSupId: createDto.hseSupId,
          vesselStaffId: createDto.vesselStaffId,
          vesselStaffRank: createDto.vesselStaffRank,
          dpaId: createDto.dpaId,
          status: createDto.status || 'ACTIVE',
          responsibility: createDto.responsibility || 'INCOMPLETE',
          reasonForChange: createDto.reasonForChange,
          notes: createDto.notes,
        };

        if (createDto.effectiveFrom) {
          dataPayload.effectiveFrom = new Date(createDto.effectiveFrom);
        }

        const newAssignment = await tx.vesselAssignment.create({
          data: dataPayload,
          include: {
            vessel: true,
            fleet: true,
            techSup: { select: { id: true, name: true, email: true } },
            marineSup: { select: { id: true, name: true, email: true } },
            hseSup: { select: { id: true, name: true, email: true } },
            dpa: { select: { id: true, name: true, email: true } },
            staff: { select: { id: true, name: true, email: true } },
          },
        });

        return response(
          HttpStatus.CREATED,
          vesselAssignmentCreatedSuccessfully,
          newAssignment,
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
  // FIND ALL ASSIGNMENTS (PAGINATED & FILTERED)
  // ----------------------------------------------
  async findAll(
    user: RlsUserContext,
    companyId: string,
    page = 1,
    limit = 10,
    search = '',
    fleetId?: string,
    type?: string,
    status?: string,
    responsibility?: string,
  ) {
    try {
      if (!companyId) {
        throw new HttpException(pleaseProvideValidCompanyId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const where: any = {
          isDeleted: false,
          companyId,
        };

        if (search) {
          where.vessel = {
            vesselName: { contains: search, mode: 'insensitive' },
          };
        }

        if (fleetId) {
          where.fleetId = fleetId;
        }

        if (type) {
          where.type = { equals: type, mode: 'insensitive' };
        }

        if (status) {
          where.status = { equals: status, mode: 'insensitive' };
        }

        if (responsibility) {
          where.responsibility = { equals: responsibility, mode: 'insensitive' };
        }

        const [assignments, total] = await Promise.all([
          tx.vesselAssignment.findMany({
            skip: (page - 1) * limit,
            take: limit,
            where,
            orderBy: { createdAt: 'desc' },
            include: {
              vessel: true,
              fleet: true,
              company: true,
              techSup: { select: { id: true, name: true, email: true, profileImage: true } },
              marineSup: { select: { id: true, name: true, email: true, profileImage: true } },
              hseSup: { select: { id: true, name: true, email: true, profileImage: true } },
              dpa: { select: { id: true, name: true, email: true, profileImage: true } },
              staff: { select: { id: true, name: true, email: true, profileImage: true } },
            },
          }),
          tx.vesselAssignment.count({ where }),
        ]);

        return response(HttpStatus.OK, vesselAssignmentFoundSuccessfully, {
          assignments,
          meta: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
          },
        });
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // FIND SINGLE ASSIGNMENT BY ID
  // ----------------------------------------------
  async findOne(user: RlsUserContext, id: string, companyId: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const assignment = await tx.vesselAssignment.findFirst({
          where: {
            id,
            companyId,
            isDeleted: false,
          },
          include: {
            vessel: true,
            fleet: true,
            company: true,
            techSup: { select: { id: true, name: true, email: true } },
            marineSup: { select: { id: true, name: true, email: true } },
            hseSup: { select: { id: true, name: true, email: true } },
            dpa: { select: { id: true, name: true, email: true } },
            staff: { select: { id: true, name: true, email: true } },
          },
        });

        if (!assignment) {
          throw new HttpException(vesselAssignmentNotFound, HttpStatus.NOT_FOUND);
        }

        return response(
          HttpStatus.OK,
          vesselAssignmentFoundSuccessfully,
          assignment,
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
  // UPDATE ASSIGNMENT
  // ----------------------------------------------
  async update(
    user: RlsUserContext,
    id: string,
    companyId: string,
    updateDto: UpdateVesselAssignmentDto,
  ) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const assignment = await tx.vesselAssignment.findFirst({
          where: {
            id,
            companyId,
            isDeleted: false,
          },
        });

        if (!assignment) {
          throw new HttpException(vesselAssignmentNotFound, HttpStatus.NOT_FOUND);
        }

        const dataPayload: any = { ...updateDto };

        if (updateDto.effectiveFrom) {
          dataPayload.effectiveFrom = new Date(updateDto.effectiveFrom);
        }

        const updatedAssignment = await tx.vesselAssignment.update({
          where: { id },
          data: dataPayload,
          include: {
            vessel: true,
            fleet: true,
            techSup: { select: { id: true, name: true, email: true } },
            marineSup: { select: { id: true, name: true, email: true } },
            hseSup: { select: { id: true, name: true, email: true } },
            dpa: { select: { id: true, name: true, email: true } },
            staff: { select: { id: true, name: true, email: true } },
          },
        });

        return response(
          HttpStatus.OK,
          vesselAssignmentUpdatedSuccessfully,
          updatedAssignment,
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
  // SOFT DELETE ASSIGNMENT
  // ----------------------------------------------
  async delete(user: RlsUserContext, id: string, companyId: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const assignment = await tx.vesselAssignment.findFirst({
          where: {
            id,
            companyId,
            isDeleted: false,
          },
        });

        if (!assignment) {
          throw new HttpException(vesselAssignmentNotFound, HttpStatus.NOT_FOUND);
        }

        const softDeletedAssignment = await tx.vesselAssignment.update({
          where: { id },
          data: { isDeleted: true },
        });

        return response(
          HttpStatus.OK,
          vesselAssignmentDeletedSuccessfully,
          softDeletedAssignment,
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
