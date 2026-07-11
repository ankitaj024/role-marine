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
  fleet: true,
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
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const roleField = dto.roleToReassign === 'Fleet Manager'
          ? 'fleetManagerId'
          : ROLE_TO_FIELD_MAP[dto.roleToReassign] || dto.roleToReassign;

        let assignments: any[] = [];

        // Step 1: If vesselIds provided, find those assignments directly
        if (dto.vesselIds?.length > 0) {
          assignments = await tx.vesselAssignment.findMany({
            where: {
              companyId,
              isDeleted: false,
              status: 'ACTIVE',
              vesselId: { in: dto.vesselIds },
            },
          });
        } else if (dto.vesselId) {
          assignments = await tx.vesselAssignment.findMany({
            where: {
              companyId,
              isDeleted: false,
              status: 'ACTIVE',
              vesselId: dto.vesselId,
            },
          });
        } else {
          // No vessel filter — find by replaceUserId
          const whereClause: any = {
            companyId,
            isDeleted: false,
            status: 'ACTIVE',
            [roleField]: dto.replaceUserId,
          };
          assignments = await tx.vesselAssignment.findMany({
            where: whereClause,
          });
        }

        // Step 2: If no existing assignments with replaceUserId, find unassigned ones
        if (assignments.length === 0) {
          const unassignedWhere: any = {
            companyId,
            isDeleted: false,
            status: 'ACTIVE',
            [roleField]: null,
          };

          if (dto.vesselIds?.length > 0) {
            unassignedWhere.vesselId = { in: dto.vesselIds };
          } else if (dto.vesselId) {
            unassignedWhere.vesselId = dto.vesselId;
          }

          assignments = await tx.vesselAssignment.findMany({
            where: unassignedWhere,
          });
        }

        // Step 3: If still none and fleetId provided, create new assignments for vessels in that fleet
        if (assignments.length === 0 && dto.fleetId) {
          const existingAssignments = await tx.vesselAssignment.findMany({
            where: { fleetId: dto.fleetId, companyId, isDeleted: false },
            select: { vesselId: true },
          });
          const vesselIds = existingAssignments.map(a => a.vesselId);

          // Also find vessels that have no assignment yet
          const allVesselsInFleet = await tx.vessel.findMany({
            where: { companyId, isDeleted: false },
            select: { id: true },
          });
          const newVesselIds = allVesselsInFleet
            .map(v => v.id)
            .filter(id => !vesselIds.includes(id));

          const allVesselIds = [...vesselIds, ...newVesselIds];

          const effectiveDate = dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date();
          const historyRecords = [];

          for (const vesselId of allVesselIds) {
            const existing = await tx.vesselAssignment.findFirst({
              where: { vesselId, companyId, isDeleted: false },
            });

            let assignment;
            if (existing) {
              assignment = await tx.vesselAssignment.update({
                where: { id: existing.id },
                data: {
                  [roleField]: dto.withUserId || null,
                  fleetId: dto.fleetId,
                  effectiveFrom: effectiveDate,
                  reasonForChange: dto.reasonForChange || null,
                  notes: dto.notes || null,
                },
              });
            } else {
              assignment = await tx.vesselAssignment.create({
                data: {
                  vesselId,
                  companyId,
                  fleetId: dto.fleetId,
                  [roleField]: dto.withUserId || null,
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
              vesselId,
              companyId,
              roleName: dto.roleToReassign,
              oldUserId: null,
              newUserId: dto.withUserId || null,
              changedById: user.id,
              effectiveFrom: effectiveDate,
              reasonForChange: dto.reasonForChange || null,
              notes: dto.notes || null,
            });
          }

          if (historyRecords.length > 0) {
            await tx.vesselAssignmentHistory.createMany({ data: historyRecords });
          }

          return response(
            HttpStatus.OK,
            `Successfully assigned ${dto.roleToReassign} for ${historyRecords.length} vessels.`,
            { success: true, affectedVesselCount: historyRecords.length },
          );
        }

        if (assignments.length === 0) {
          return response(HttpStatus.OK, 'No assignments found to reassign', {
            success: true,
            affectedVesselCount: 0,
          });
        }

        const effectiveDate = dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date();
        const historyRecords = [];

        for (const assignment of assignments) {
          const oldUserId = assignment[roleField] || null;

          const updateData: any = {
            [roleField]: dto.withUserId || null,
            effectiveFrom: effectiveDate,
            reasonForChange: dto.reasonForChange || null,
            notes: dto.notes || null,
          };

          if (dto.fleetId) {
            updateData.fleetId = dto.fleetId;
          }

          await tx.vesselAssignment.update({
            where: { id: assignment.id },
            data: updateData,
          });

          historyRecords.push({
            assignmentId: assignment.id,
            vesselId: assignment.vesselId,
            companyId,
            roleName: dto.roleToReassign,
            oldUserId,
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

        return response(
          HttpStatus.OK,
          `Successfully reassigned ${dto.roleToReassign} for ${historyRecords.length} vessels.`,
          {
            success: true,
            affectedVesselCount: historyRecords.length,
          },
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
