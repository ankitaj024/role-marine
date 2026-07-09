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
  masterId: 'Master',
  chiefEngineerId: 'Chief Engineer',
  secondEngineerId: '2nd Engineer',
  chiefOfficerId: 'Chief Officer',
  etoId: 'ETO',
};

export const ROLE_TO_FIELD_MAP: Record<string, string> = {
  'Technical Superintendent': 'techSupId',
  'Marine Superintendent': 'marineSupId',
  'HSE Superintendent': 'hseSupId',
  'DPA': 'dpaId',
  'Vessel Staff': 'vesselStaffId',
  'Fleet Manager': 'fleetManagerId',
  'Master': 'masterId',
  'Chief Engineer': 'chiefEngineerId',
  '2nd Engineer': 'secondEngineerId',
  'Second Engineer': 'secondEngineerId',
  'Chief Officer': 'chiefOfficerId',
  'ETO': 'etoId',
};

const ASSIGNMENT_INCLUDE_BASIC = {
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
  techSup: { select: { id: true, name: true, email: true, profileImage: true } },
  marineSup: { select: { id: true, name: true, email: true, profileImage: true } },
  hseSup: { select: { id: true, name: true, email: true, profileImage: true } },
  dpa: { select: { id: true, name: true, email: true, profileImage: true } },
  staff: { select: { id: true, name: true, email: true, profileImage: true } },
  master: { select: { id: true, name: true, email: true, profileImage: true } },
  chiefEngineer: { select: { id: true, name: true, email: true, profileImage: true } },
  secondEngineer: { select: { id: true, name: true, email: true, profileImage: true } },
  chiefOfficer: { select: { id: true, name: true, email: true, profileImage: true } },
  eto: { select: { id: true, name: true, email: true, profileImage: true } },
  fleetManager: { select: { id: true, name: true, email: true, profileImage: true } },
};

const ASSIGNMENT_INCLUDE_WITH_COMPANY = {
  ...ASSIGNMENT_INCLUDE_BASIC,
  company: true,
};

export function enrichAssignmentResponse(assignment: any) {
  if (!assignment) return assignment;
  if (assignment.fleet) {
    assignment.fleet.fleetManager = assignment.fleetManager || assignment.fleet.fleetManager || null;
  }
  if (assignment.master) {
    assignment.master.rank = 'Master';
    assignment.master.vesselStaffRank = 'Master';
  }
  if (assignment.chiefEngineer) {
    assignment.chiefEngineer.rank = 'Chief Engineer';
    assignment.chiefEngineer.vesselStaffRank = 'Chief Engineer';
  }
  if (assignment.secondEngineer) {
    assignment.secondEngineer.rank = '2nd Engineer';
    assignment.secondEngineer.vesselStaffRank = '2nd Engineer';
  }
  if (assignment.chiefOfficer) {
    assignment.chiefOfficer.rank = 'Chief Officer';
    assignment.chiefOfficer.vesselStaffRank = 'Chief Officer';
  }
  if (assignment.eto) {
    assignment.eto.rank = 'ETO';
    assignment.eto.vesselStaffRank = 'ETO';
  }
  return assignment;
}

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
          masterId: createDto.masterId,
          chiefEngineerId: createDto.chiefEngineerId,
          secondEngineerId: createDto.secondEngineerId,
          chiefOfficerId: createDto.chiefOfficerId,
          etoId: createDto.etoId,
          dpaId: createDto.dpaId,
          fleetManagerId: createDto.fleetManagerId,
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
          include: ASSIGNMENT_INCLUDE_BASIC,
        });

        const enriched = enrichAssignmentResponse(newAssignment);

        return response(
          HttpStatus.CREATED,
          vesselAssignmentCreatedSuccessfully,
          enriched,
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
    fleetSortOrder: 'asc' | 'desc' = 'asc',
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
            orderBy: [
              { fleet: { name: fleetSortOrder } },
              { vessel: { vesselName: sortOrder } },
            ],
            include: ASSIGNMENT_INCLUDE_WITH_COMPANY,
          }),
          tx.vesselAssignment.count({ where }),
        ]);

        const enrichedAssignments = assignments.map(a => enrichAssignmentResponse(a));

        return response(HttpStatus.OK, vesselAssignmentFoundSuccessfully, {
          assignments: enrichedAssignments,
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
          include: ASSIGNMENT_INCLUDE_WITH_COMPANY,
        });

        if (!assignment) {
          throw new HttpException(vesselAssignmentNotFound, HttpStatus.NOT_FOUND);
        }

        const enriched = enrichAssignmentResponse(assignment);

        return response(
          HttpStatus.OK,
          vesselAssignmentFoundSuccessfully,
          enriched,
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
          { roleName: 'Master', field: 'masterId' },
          { roleName: 'Chief Engineer', field: 'chiefEngineerId' },
          { roleName: '2nd Engineer', field: 'secondEngineerId' },
          { roleName: 'Chief Officer', field: 'chiefOfficerId' },
          { roleName: 'ETO', field: 'etoId' },
          { roleName: 'Fleet Manager', field: 'fleetManagerId' },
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
          include: ASSIGNMENT_INCLUDE_BASIC,
        });

        const enriched = enrichAssignmentResponse(updatedAssignment);

        return response(
          HttpStatus.OK,
          vesselAssignmentUpdatedSuccessfully,
          enriched,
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
        let fleetId = dto.fleetId;
        let vesselIds = dto.vesselIds || [];
        if (dto.vesselId && !vesselIds.includes(dto.vesselId)) {
          vesselIds = [...vesselIds, dto.vesselId];
        }

        let uniqueFleetIds = new Set<string>();
        if (vesselIds.length > 0) {
          const vessels = await tx.vessel.findMany({
            where: {
              id: { in: vesselIds },
              companyId,
              isDeleted: false,
            },
          });
          if (vessels.length === 0) {
            throw new HttpException('Vessel not found', HttpStatus.NOT_FOUND);
          }
          for (const vessel of vessels) {
            if (!vessel.fleetId) {
              throw new HttpException('Vessel is not assigned to any fleet', HttpStatus.BAD_REQUEST);
            }
            uniqueFleetIds.add(vessel.fleetId);
          }
          if (!fleetId && uniqueFleetIds.size === 1) {
            fleetId = Array.from(uniqueFleetIds)[0];
          }
        }

        if (!fleetId && uniqueFleetIds.size === 0) {
          throw new HttpException('fleetId or vesselId is required', HttpStatus.BAD_REQUEST);
        }

        const targetFleetIds = fleetId ? [fleetId] : Array.from(uniqueFleetIds);
        for (const fId of targetFleetIds) {
          const fleet = await tx.fleet.findFirst({
            where: {
              id: fId,
              companyId,
              isDeleted: false,
            },
          });
          if (!fleet) {
            throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
          }
        }

        const effectiveDate = dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date();
        let affectedCount = 0;

        if (dto.roleToReassign === 'Fleet Manager') {
          for (const fId of targetFleetIds) {
            // Update the fleet manager on the fleet record itself for compatibility/schema integrity
            await tx.fleet.update({
              where: { id: fId },
              data: { fleetManagerId: dto.withUserId || null },
            });

            // Log history and update vesselAssignment for all vessels in the fleet
            const vessels = await tx.vessel.findMany({
              where: {
                fleetId: fId,
                companyId,
                isDeleted: false,
              },
            });

            if (vessels.length > 0) {
              const historyRecords = [];
              for (const vessel of vessels) {
                let assignment = await tx.vesselAssignment.findFirst({
                  where: {
                    vesselId: vessel.id,
                    companyId,
                    isDeleted: false,
                  },
                });

                const oldManagerId = assignment?.fleetManagerId || null;

                if (oldManagerId !== dto.withUserId) {
                  if (assignment) {
                    await tx.vesselAssignment.update({
                      where: { id: assignment.id },
                      data: {
                        fleetManagerId: dto.withUserId || null,
                        effectiveFrom: effectiveDate,
                        reasonForChange: dto.reasonForChange || null,
                        notes: dto.notes || null,
                      },
                    });
                  } else {
                    assignment = await tx.vesselAssignment.create({
                      data: {
                        vesselId: vessel.id,
                        companyId,
                        fleetId: fId,
                        fleetManagerId: dto.withUserId || null,
                        status: 'ACTIVE',
                        responsibility: 'INCOMPLETE',
                        effectiveFrom: effectiveDate,
                        reasonForChange: dto.reasonForChange || null,
                        notes: dto.notes || null,
                      },
                    });
                  }

                  historyRecords.push({
                    assignmentId: assignment.id,
                    vesselId: vessel.id,
                    companyId,
                    roleName: 'Fleet Manager',
                    oldUserId: oldManagerId,
                    newUserId: dto.withUserId || null,
                    changedById: user.id,
                    effectiveFrom: effectiveDate,
                    reasonForChange: dto.reasonForChange || null,
                    notes: dto.notes || null,
                  });
                  affectedCount++;
                }
              }

              if (historyRecords.length > 0) {
                await tx.vesselAssignmentHistory.createMany({
                  data: historyRecords,
                });
              }
            }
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
          
          const whereClause: any = {
            companyId,
            isDeleted: false,
            OR: [
              { [roleField]: dto.replaceUserId },
              { [roleField]: null },
            ],
          };

          if (vesselIds.length > 0) {
            whereClause.vesselId = { in: vesselIds };
          } else {
            whereClause.vessel = {
              fleetId: fleetId,
              isDeleted: false,
            };
          }

          const assignments = await tx.vesselAssignment.findMany({
            where: whereClause,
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

              // Also update the vessel record if the role is stored on the vessel model directly
              if (dto.roleToReassign === 'Technical Superintendent') {
                await tx.vessel.update({
                  where: { id: assignment.vesselId },
                  data: { assignedToId: dto.withUserId || null },
                });
              } else if (dto.roleToReassign === 'Chief Engineer') {
                await tx.vessel.update({
                  where: { id: assignment.vesselId },
                  data: { chiefEngineerId: dto.withUserId || null },
                });
              } else if (dto.roleToReassign === 'Master') {
                await tx.vessel.update({
                  where: { id: assignment.vesselId },
                  data: { masterId: dto.withUserId || null },
                });
              }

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
