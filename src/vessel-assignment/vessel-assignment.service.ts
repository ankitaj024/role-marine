import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateVesselAssignmentDto } from './dto/create-vessel-assignment.dto';
import { UpdateVesselAssignmentDto } from './dto/update-vessel-assignment.dto';
import { BulkReassignDto } from './dto/bulk-reassign.dto';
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
  fleetNotFound,
} from '../utils/constant';

export const ROLE_NAME_MAP: Record<string, string> = {
  techSupId: 'Technical Superintendent',
  marineSupId: 'Marine Superintendent',
  hseSupId: 'HSE Superintendent',
  dpaId: 'DPA',
  vesselStaffId: 'Vessel Staff',
  fleetManagerId: 'Fleet Manager',
};

export const ROLE_TO_FIELD_MAP: Record<string, string> = {
  'Technical Superintendent': 'techSupId',
  'Marine Superintendent': 'marineSupId',
  'HSE Superintendent': 'hseSupId',
  'DPA': 'dpaId',
  'Vessel Staff': 'vesselStaffId',
  'Fleet Manager': 'fleetManagerId',
};

@Injectable()
export class VesselAssignmentService {
  constructor(private readonly prisma: PrismaService) { }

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
          reasonForChange: createDto.reasonForChange,
          notes: createDto.notes,
        };

        const isComplete = !!(
          dataPayload.techSupId &&
          dataPayload.marineSupId &&
          dataPayload.hseSupId &&
          dataPayload.dpaId
        );
        dataPayload.responsibility = isComplete ? 'COMPLETED' : 'INCOMPLETE';

        if (createDto.effectiveFrom) {
          dataPayload.effectiveFrom = new Date(createDto.effectiveFrom);
        }

        const newAssignment = await tx.vesselAssignment.create({
          data: dataPayload,
          include: {
            vessel: true,
            fleet: {
              include: {
                fleetManager: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    profileImage: true,
                  },
                },
              },
            },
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
    sortOrder: 'asc' | 'desc' = 'asc',
  ) {
    try {
      if (!companyId) {
        throw new HttpException(pleaseProvideValidCompanyId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const isSuperAdmin = user.userType === 'admin' || user.role?.name === 'SUPER-ADMIN';
        const where: any = {
          companyId,
        };

        if (!isSuperAdmin) {
          where.isDeleted = false;
          where.vessel = {
            isDeleted: false,
          };
        }

        if (search) {
          if (!where.vessel) where.vessel = {};
          where.vessel.vesselName = { contains: search, mode: 'insensitive' };
        }

        if (fleetId && fleetId !== 'all' && fleetId !== 'undefined' && fleetId !== 'null') {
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
            orderBy: {
              vessel: {
                vesselName: sortOrder === 'desc' ? 'desc' : 'asc',
              },
            },
            include: {
              vessel: true,
              fleet: {
                include: {
                  fleetManager: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                      profileImage: true,
                    },
                  },
                },
              },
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
        const isSuperAdmin = user.userType === 'admin' || user.role?.name === 'SUPER-ADMIN';
        const whereClause: any = {
          id,
          companyId,
        };

        if (!isSuperAdmin) {
          whereClause.isDeleted = false;
          whereClause.vessel = {
            isDeleted: false,
          };
        }

        const assignment = await tx.vesselAssignment.findFirst({
          where: whereClause,
          include: {
            vessel: true,
            fleet: {
              include: {
                fleetManager: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    profileImage: true,
                  },
                },
              },
            },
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
        const whereClause: any = {
          id,
          isDeleted: false,
        };
        if (companyId) {
          whereClause.companyId = companyId;
        }

        const assignment = await tx.vesselAssignment.findFirst({
          where: whereClause,
        });

        if (!assignment) {
          throw new HttpException(vesselAssignmentNotFound, HttpStatus.NOT_FOUND);
        }

        const dataPayload: any = { ...updateDto };

        const finalTechSup = dataPayload.techSupId !== undefined ? dataPayload.techSupId : assignment.techSupId;
        const finalMarineSup = dataPayload.marineSupId !== undefined ? dataPayload.marineSupId : assignment.marineSupId;
        const finalHseSup = dataPayload.hseSupId !== undefined ? dataPayload.hseSupId : assignment.hseSupId;
        const finalDpa = dataPayload.dpaId !== undefined ? dataPayload.dpaId : assignment.dpaId;

        const isComplete = !!(
          finalTechSup &&
          finalMarineSup &&
          finalHseSup &&
          finalDpa
        );
        dataPayload.responsibility = isComplete ? 'COMPLETED' : 'INCOMPLETE';

        if (updateDto.effectiveFrom) {
          dataPayload.effectiveFrom = new Date(updateDto.effectiveFrom);
        }

        // Track and log role assignment history
        const rolesToTrack = [
          { roleName: 'Technical Superintendent', field: 'techSupId' },
          { roleName: 'Marine Superintendent', field: 'marineSupId' },
          { roleName: 'HSE Superintendent', field: 'hseSupId' },
          { roleName: 'Vessel Staff', field: 'vesselStaffId' },
          { roleName: 'DPA', field: 'dpaId' },
        ];

        const historyRecords = [];
        const effectiveDate = updateDto.effectiveFrom ? new Date(updateDto.effectiveFrom) : new Date();

        for (const role of rolesToTrack) {
          const newVal = updateDto[role.field];
          if (newVal !== undefined && newVal !== assignment[role.field]) {
            historyRecords.push({
              assignmentId: id,
              vesselId: assignment.vesselId,
              companyId: assignment.companyId,
              roleName: role.roleName,
              oldUserId: assignment[role.field] || null,
              newUserId: newVal || null,
              changedById: user.id,
              effectiveFrom: effectiveDate,
              reasonForChange: updateDto.reasonForChange || null,
              notes: updateDto.notes || null,
            });
          }
        }

        if (historyRecords.length > 0) {
          await tx.vesselAssignmentHistory.createMany({
            data: historyRecords,
          });
        }

        const updatedAssignment = await tx.vesselAssignment.update({
          where: { id },
          data: dataPayload,
          include: {
            vessel: true,
            fleet: {
              include: {
                fleetManager: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    profileImage: true,
                  },
                },
              },
            },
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

  // ----------------------------------------------
  // BULK REASSIGN ROLE
  // ----------------------------------------------
  async bulkReassign(user: RlsUserContext, companyId: string, dto: BulkReassignDto) {
    try {
      if (!companyId) {
        throw new HttpException(pleaseProvideValidCompanyId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        // Validate fleet belongs to company
        const fleet = await tx.fleet.findFirst({
          where: {
            id: dto.fleetId,
            companyId,
            isDeleted: false,
          },
        });
        if (!fleet) {
          throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
        }

        const effectiveDate = dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date();
        let affectedCount = 0;

        if (dto.roleToReassign === 'Fleet Manager') {
          // 1. Update the fleet manager on the fleet record itself
          if (fleet.fleetManagerId === dto.replaceUserId || fleet.fleetManagerId === null) {
            await tx.fleet.update({
              where: { id: dto.fleetId },
              data: { fleetManagerId: dto.withUserId || null },
            });
          }

          // 2. Log history for all vessels in the fleet
          const vessels = await tx.vessel.findMany({
            where: {
              fleetId: dto.fleetId,
              companyId,
              isDeleted: false,
            },
          });

          if (vessels.length > 0) {
            const historyRecords = [];
            for (const vessel of vessels) {
              const assignment = await tx.vesselAssignment.findFirst({
                where: {
                  vesselId: vessel.id,
                  companyId,
                  isDeleted: false,
                },
              });

              historyRecords.push({
                assignmentId: assignment ? assignment.id : null,
                vesselId: vessel.id,
                companyId,
                roleName: 'Fleet Manager',
                oldUserId: fleet.fleetManagerId,
                newUserId: dto.withUserId || null,
                changedById: user.id,
                effectiveFrom: effectiveDate,
                reasonForChange: dto.reasonForChange || null,
                notes: dto.notes || null,
              });
            }

            if (historyRecords.length > 0) {
              await tx.vesselAssignmentHistory.createMany({
                data: historyRecords,
              });
            }
            affectedCount = vessels.length;
          }

          return response(
            HttpStatus.OK,
            `Successfully reassigned Fleet Manager for the fleet and updated history for ${affectedCount} vessels.`,
            {
              success: true,
              affectedVesselCount: affectedCount,
            },
          );
        } else {
          // Vessel roles reassignment (techSupId, marineSupId, hseSupId, dpaId, vesselStaffId)
          const roleField = ROLE_TO_FIELD_MAP[dto.roleToReassign] || dto.roleToReassign;
          const assignments = await tx.vesselAssignment.findMany({
            where: {
              vessel: {
                fleetId: dto.fleetId,
                isDeleted: false,
              },
              companyId,
              isDeleted: false,
              OR: [
                { [roleField]: dto.replaceUserId },
                { [roleField]: null },
              ],
            },
          });

          if (assignments.length > 0) {
            const historyRecords = [];

            for (const assignment of assignments) {
              const updatedTechSup = roleField === 'techSupId' ? (dto.withUserId || null) : assignment.techSupId;
              const updatedMarineSup = roleField === 'marineSupId' ? (dto.withUserId || null) : assignment.marineSupId;
              const updatedHseSup = roleField === 'hseSupId' ? (dto.withUserId || null) : assignment.hseSupId;
              const updatedDpa = roleField === 'dpaId' ? (dto.withUserId || null) : assignment.dpaId;

              const isComplete = !!(
                updatedTechSup &&
                updatedMarineSup &&
                updatedHseSup &&
                updatedDpa
              );
              const responsibility = isComplete ? 'COMPLETED' : 'INCOMPLETE';

              await tx.vesselAssignment.update({
                where: { id: assignment.id },
                data: {
                  [roleField]: dto.withUserId || null,
                  responsibility,
                  effectiveFrom: effectiveDate,
                  reasonForChange: dto.reasonForChange || null,
                  notes: dto.notes || null,
                },
              });

              historyRecords.push({
                assignmentId: assignment.id,
                vesselId: assignment.vesselId,
                companyId,
                roleName: dto.roleToReassign,
                oldUserId: assignment[roleField],
                newUserId: dto.withUserId || null,
                changedById: user.id,
                effectiveFrom: effectiveDate,
                reasonForChange: dto.reasonForChange || null,
                notes: dto.notes || null,
              });
            }

            if (historyRecords.length > 0) {
              await tx.vesselAssignmentHistory.createMany({
                data: historyRecords,
              });
            }
            affectedCount = assignments.length;
          }

          return response(
            HttpStatus.OK,
            `Successfully reassigned role ${dto.roleToReassign} for ${affectedCount} vessels in the fleet.`,
            {
              success: true,
              affectedVesselCount: affectedCount,
            },
          );
        }
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // GET ASSIGNMENT HISTORY
  // ----------------------------------------------
  async getHistory(user: RlsUserContext, vesselId: string, companyId: string, page = 1, limit = 10) {
    try {
      if (!vesselId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      if (!companyId) {
        throw new HttpException(pleaseProvideValidCompanyId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const where = {
          vesselId,
          companyId,
        };

        const [history, total] = await Promise.all([
          tx.vesselAssignmentHistory.findMany({
            skip: (page - 1) * limit,
            take: limit,
            where,
            orderBy: {
              createdAt: 'desc',
            },
            include: {
              oldUser: { select: { id: true, name: true, email: true } },
              newUser: { select: { id: true, name: true, email: true } },
              changedBy: { select: { id: true, name: true, email: true } },
            },
          }),
          tx.vesselAssignmentHistory.count({ where }),
        ]);

        return response(HttpStatus.OK, 'Assignment history retrieved successfully', {
          history,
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
}
