import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RlsUserContext } from '../common/interfaces/rls-user-context.interface';
import { CreateInspectionDto } from './dto/create-inspection.dto';
import { UpdateInspectionDto } from './dto/update-inspection.dto';
import { SaveChecklistAnswerDto } from './dto/save-answer.dto';
import { CloseInspectionDto } from './dto/close-inspection.dto';
import { InspectionStatus, InspectionType, ChecklistAnswerValue } from '@prisma/client';
import { ROLES, isSuperintendentOrDpa } from '../utils/roles.constant';
import { response, errorResponse } from '../utils/common';
import { generateInspectionPDF } from './pdf-generator';

@Injectable()
export class InspectionsService {
  constructor(private readonly prisma: PrismaService) {}

  // Helper: Retrieve the vessel IDs a user is authorized to view
  private async getAuthorizedVesselIds(
    tx: any,
    userId: string,
    companyId: string,
    roleName: string,
  ): Promise<string[]> {
    if (roleName === ROLES.SUPER_ADMIN || roleName === ROLES.SYSTEM_ADMINISTRATOR) {
      const vessels = await tx.vessel.findMany({
        where: { companyId, isDeleted: false },
        select: { id: true },
      });
      return vessels.map((v) => v.id);
    }

    if (roleName === ROLES.FLEET_MANAGER) {
      const managedFleets = await tx.fleet.findMany({
        where: {
          OR: [
            { fleetManagerId: userId },
            { companyId }, // Fallback to check company's fleet if needed, but fleetManagerId is the source of truth
          ],
          isDeleted: false,
        },
        select: { id: true },
      });
      const fleetIds = managedFleets.map((f) => f.id);

      const assignments = await tx.vesselAssignment.findMany({
        where: {
          fleetId: { in: fleetIds },
          isDeleted: false,
          status: 'ACTIVE',
        },
        select: { vesselId: true },
      });
      return assignments.map((a) => a.vesselId);
    }

    if (isSuperintendentOrDpa(roleName) || roleName === ROLES.VESSEL_STAFF) {
      const assignments = await tx.vesselAssignment.findMany({
        where: {
          OR: [
            { techSupId: userId },
            { marineSupId: userId },
            { hseSupId: userId },
            { dpaId: userId },
            { vesselStaffId: userId },
            { masterId: userId },
            { chiefEngineerId: userId },
            { secondEngineerId: userId },
            { chiefOfficerId: userId },
            { etoId: userId },
          ],
          isDeleted: false,
          status: 'ACTIVE',
        },
        select: { vesselId: true },
      });
      return assignments.map((a) => a.vesselId);
    }

    // Default: no access
    return [];
  }

  // Generate unique atomic inspection number
  private async generateInspectionNumber(
    tx: any,
    vesselId: string,
    companyId: string,
    isExternal: boolean,
  ): Promise<string> {
    const year = new Date().getFullYear();
    const vessel = await tx.vessel.findFirst({
      where: { id: vesselId, companyId, isDeleted: false },
      select: { vesselCode: true, vesselName: true },
    });

    if (!vessel) {
      throw new HttpException('Vessel not found', HttpStatus.NOT_FOUND);
    }

    let vslCode = vessel.vesselCode;
    if (!vslCode) {
      vslCode = vessel.vesselName
        .replace(/[^a-zA-Z0-9]/g, '')
        .substring(0, 4)
        .toUpperCase()
        .padEnd(4, 'X');
    }

    const prefix = isExternal ? `EXT-INS-${vslCode}-${year}` : `INS-${vslCode}-${year}`;
    const vslIdSuffix = vesselId.slice(-4).toUpperCase();

    const lastInspection = await tx.inspection.findFirst({
      where: {
        companyId,
        number: { startsWith: prefix },
      },
      orderBy: { number: 'desc' },
      select: { number: true },
    });

    let sequence = 1;
    if (lastInspection && lastInspection.number) {
      const parts = lastInspection.number.split('-');
      // Parts for External: [EXT, INS, VSLCODE, YEAR, SEQUENCE, SUFFIX]
      // Parts for Internal: [INS, VSLCODE, YEAR, SEQUENCE, SUFFIX]
      if (isExternal && parts.length >= 5) {
        const lastSeq = parseInt(parts[4], 10);
        if (!isNaN(lastSeq)) {
          sequence = lastSeq + 1;
        }
      } else if (!isExternal && parts.length >= 4) {
        const lastSeq = parseInt(parts[3], 10);
        if (!isNaN(lastSeq)) {
          sequence = lastSeq + 1;
        }
      }
    }

    const sequenceString = sequence.toString().padStart(4, '0');
    return `${prefix}-${sequenceString}-${vslIdSuffix}`;
  }

  // Create new inspection
  async create(user: RlsUserContext, dto: CreateInspectionDto) {
    try {
      const result = await this.prisma.withRLS(user, async (tx) => {
        const companyId = dto.companyId || user.companyId;
        const inspectorId = dto.inspectorId || user.id;

        // Check if vessel exists
        const vessel = await tx.vessel.findFirst({
          where: { id: dto.vesselId, companyId, isDeleted: false },
        });
        if (!vessel) {
          throw new HttpException('Vessel not found or does not belong to your company', HttpStatus.NOT_FOUND);
        }

        // Generate number
        const number = await this.generateInspectionNumber(tx, dto.vesselId, companyId, !!dto.isExternal);

        // Create the inspection
        const newInspection = await tx.inspection.create({
          data: {
            companyId,
            number,
            vesselId: dto.vesselId,
            templateId: dto.templateId || null,
            type: dto.type,
            status: InspectionStatus.DRAFT,
            port: dto.port,
            inspectionDate: new Date(dto.inspectionDate),
            inspectorId,
            inspectorName: dto.inspectorName || null,
            inspectorCompany: dto.inspectorCompany || null,
            startTime: dto.startTime || null,
            endTime: dto.endTime || null,
            attendees: dto.attendees || [],
            isExternal: !!dto.isExternal,
            externalRef: dto.externalRef || null,
            createdById: user.id,
          },
        });

        return tx.inspection.findFirst({
          where: { id: newInspection.id },
          include: {
            vessel: { select: { id: true, vesselName: true, vesselType: true } },
            inspector: { select: { id: true, name: true, email: true } },
            createdBy: { select: { id: true, name: true, email: true } },
            closedBy: { select: { id: true, name: true, email: true } },
            template: { select: { id: true, name: true, version: true } },
          },
        });
      });

      return response(HttpStatus.CREATED, 'Inspection created successfully', result);
    } catch (err) {
      return errorResponse(
        err.status || HttpStatus.INTERNAL_SERVER_ERROR,
        err.message || 'Failed to create inspection',
      );
    }
  }

  // Update inspection
  async update(user: RlsUserContext, id: string, dto: UpdateInspectionDto) {
    try {
      const result = await this.prisma.withRLS(user, async (tx) => {
        const inspection = await tx.inspection.findFirst({
          where: { id, companyId: user.companyId, isDeleted: false },
        });

        if (!inspection) {
          throw new HttpException('Inspection not found', HttpStatus.NOT_FOUND);
        }

        if (inspection.status === InspectionStatus.CLOSED) {
          throw new HttpException('Cannot edit a closed inspection', HttpStatus.BAD_REQUEST);
        }

        const updateData: any = {};
        if (dto.type) updateData.type = dto.type;
        if (dto.port) updateData.port = dto.port;
        if (dto.inspectionDate) updateData.inspectionDate = new Date(dto.inspectionDate);
        if (dto.inspectorName !== undefined) updateData.inspectorName = dto.inspectorName;
        if (dto.inspectorCompany !== undefined) updateData.inspectorCompany = dto.inspectorCompany;
        if (dto.startTime !== undefined) updateData.startTime = dto.startTime;
        if (dto.endTime !== undefined) updateData.endTime = dto.endTime;
        if (dto.attendees !== undefined) updateData.attendees = dto.attendees;
        if (dto.isExternal !== undefined) updateData.isExternal = dto.isExternal;
        if (dto.externalRef !== undefined) updateData.externalRef = dto.externalRef;
        if (dto.summary !== undefined) updateData.summary = dto.summary;

        return tx.inspection.update({
          where: { id },
          data: updateData,
          include: {
            vessel: { select: { id: true, vesselName: true, vesselType: true } },
            inspector: { select: { id: true, name: true, email: true } },
            createdBy: { select: { id: true, name: true, email: true } },
            closedBy: { select: { id: true, name: true, email: true } },
            template: { select: { id: true, name: true, version: true } },
          },
        });
      });

      return response(HttpStatus.OK, 'Inspection updated successfully', result);
    } catch (err) {
      return errorResponse(
        err.status || HttpStatus.INTERNAL_SERVER_ERROR,
        err.message || 'Failed to update inspection',
      );
    }
  }

  // Find all inspections with pagination, filtering & role constraints
  async findAll(
    user: RlsUserContext,
    companyId: string,
    page: number,
    limit: number,
    vesselId?: string,
    status?: InspectionStatus,
    type?: InspectionType,
    isExternal?: boolean,
    search = '',
    fromDate?: string,
    toDate?: string,
  ) {
    try {
      const result = await this.prisma.withRLS(user, async (tx) => {
        const roleName = user.role?.name || '';
        const authorizedVesselIds = await this.getAuthorizedVesselIds(tx, user.id, companyId, roleName);

        const where: any = {
          companyId,
          isDeleted: false,
          vesselId: { in: authorizedVesselIds },
        };

        if (vesselId) {
          if (!authorizedVesselIds.includes(vesselId)) {
            throw new HttpException('Unauthorized to view this vessel inspections', HttpStatus.FORBIDDEN);
          }
          where.vesselId = vesselId;
        }

        if (status) where.status = status;
        if (type) where.type = type;
        if (isExternal !== undefined) where.isExternal = isExternal;
        if (fromDate) where.inspectionDate = { ...where.inspectionDate, gte: new Date(fromDate) };
        if (toDate) where.inspectionDate = { ...where.inspectionDate, lte: new Date(toDate) };

        if (search) {
          where.OR = [
            { number: { contains: search, mode: 'insensitive' } },
            { port: { contains: search, mode: 'insensitive' } },
            { vessel: { vesselName: { contains: search, mode: 'insensitive' } } },
          ];
        }

        const [inspections, total] = await Promise.all([
          tx.inspection.findMany({
            where,
            skip: (page - 1) * limit,
            take: limit,
            orderBy: { inspectionDate: 'desc' },
            include: {
              vessel: { select: { id: true, vesselName: true, vesselType: true } },
              inspector: { select: { id: true, name: true, email: true } },
              createdBy: { select: { id: true, name: true, email: true } },
              closedBy: { select: { id: true, name: true, email: true } },
              template: { select: { id: true, name: true, version: true } },
              _count: { select: { answers: true, defects: true } },
            },
          }),
          tx.inspection.count({ where }),
        ]);

        return { inspections, total };
      });

      return response(HttpStatus.OK, 'Inspections retrieved successfully', {
        inspections: result.inspections,
        meta: {
          total: result.total,
          page,
          limit,
          totalPages: Math.ceil(result.total / limit),
        },
      });
    } catch (err) {
      return errorResponse(
        err.status || HttpStatus.INTERNAL_SERVER_ERROR,
        err.message || 'Failed to retrieve inspections',
      );
    }
  }

  // Find a single inspection by ID (including templates, sections, questions)
  async findOne(user: RlsUserContext, id: string) {
    try {
      const result = await this.prisma.withRLS(user, async (tx) => {
        const roleName = user.role?.name || '';
        const authorizedVesselIds = await this.getAuthorizedVesselIds(tx, user.id, user.companyId, roleName);

        const inspection = await tx.inspection.findFirst({
          where: { id, companyId: user.companyId, isDeleted: false },
          include: {
            vessel: true,
            inspector: { select: { id: true, name: true, email: true } },
            createdBy: { select: { id: true, name: true, email: true } },
            closedBy: { select: { id: true, name: true, email: true } },
            defects: true,
            answers: {
              include: {
                question: { select: { code: true, text: true } },
                answeredByUser: { select: { id: true, name: true, email: true } },
              },
            },
            template: {
              include: {
                sections: {
                  where: { isDeleted: false },
                  orderBy: { sortOrder: 'asc' },
                  include: {
                    questions: {
                      where: { isDeleted: false, isActive: true },
                      orderBy: { sortOrder: 'asc' },
                    },
                  },
                },
              },
            },
          },
        });

        if (!inspection) {
          throw new HttpException('Inspection not found', HttpStatus.NOT_FOUND);
        }

        if (!authorizedVesselIds.includes(inspection.vesselId)) {
          throw new HttpException('Access denied to this inspection', HttpStatus.FORBIDDEN);
        }

        return inspection;
      });

      return response(HttpStatus.OK, 'Inspection retrieved successfully', result);
    } catch (err) {
      return errorResponse(
        err.status || HttpStatus.INTERNAL_SERVER_ERROR,
        err.message || 'Failed to retrieve inspection',
      );
    }
  }

  // Save/Upsert a checklist answer
  async saveAnswer(user: RlsUserContext, inspectionId: string, dto: SaveChecklistAnswerDto) {
    try {
      const result = await this.prisma.withRLS(user, async (tx) => {
        const inspection = await tx.inspection.findFirst({
          where: { id: inspectionId, companyId: user.companyId, isDeleted: false },
        });

        if (!inspection) {
          throw new HttpException('Inspection not found', HttpStatus.NOT_FOUND);
        }

        if (inspection.status === InspectionStatus.CLOSED) {
          throw new HttpException('Cannot update answers for a closed inspection', HttpStatus.BAD_REQUEST);
        }

        if (inspection.status === InspectionStatus.DRAFT) {
          await tx.inspection.update({
            where: { id: inspectionId },
            data: { status: InspectionStatus.IN_PROGRESS },
          });
        }

        // Upsert checklistAnswer
        return tx.checklistAnswer.upsert({
          where: {
            inspectionId_questionId: {
              inspectionId,
              questionId: dto.questionId,
            },
          },
          update: {
            answer: dto.answer || null,
            note: dto.note || null,
            defectRef: dto.defectRef || null,
            imageUrl: dto.imageUrl || null,
            answeredAt: new Date(),
            answeredBy: user.id,
          },
          create: {
            inspectionId,
            questionId: dto.questionId,
            answer: dto.answer || null,
            note: dto.note || null,
            defectRef: dto.defectRef || null,
            imageUrl: dto.imageUrl || null,
            answeredAt: new Date(),
            answeredBy: user.id,
          },
        });
      });

      return response(HttpStatus.OK, 'Checklist answer saved successfully', result);
    } catch (err) {
      return errorResponse(
        err.status || HttpStatus.INTERNAL_SERVER_ERROR,
        err.message || 'Failed to save checklist answer',
      );
    }
  }

  // Retrieve all checklist answers for an inspection
  async getAnswers(user: RlsUserContext, inspectionId: string) {
    try {
      const result = await this.prisma.withRLS(user, async (tx) => {
        const inspection = await tx.inspection.findFirst({
          where: { id: inspectionId, companyId: user.companyId, isDeleted: false },
        });

        if (!inspection) {
          throw new HttpException('Inspection not found', HttpStatus.NOT_FOUND);
        }

        return tx.checklistAnswer.findMany({
          where: { inspectionId },
          include: {
            question: { select: { code: true, text: true } },
            answeredByUser: { select: { id: true, name: true, email: true } },
          },
        });
      });

      return response(HttpStatus.OK, 'Checklist answers retrieved successfully', result);
    } catch (err) {
      return errorResponse(
        err.status || HttpStatus.INTERNAL_SERVER_ERROR,
        err.message || 'Failed to retrieve checklist answers',
      );
    }
  }

  // Get stats for an inspection checklist
  async getStats(user: RlsUserContext, inspectionId: string) {
    try {
      const result = await this.prisma.withRLS(user, async (tx) => {
        const inspection = await tx.inspection.findFirst({
          where: { id: inspectionId, companyId: user.companyId, isDeleted: false },
        });

        if (!inspection) {
          throw new HttpException('Inspection not found', HttpStatus.NOT_FOUND);
        }

        const answers = await tx.checklistAnswer.findMany({
          where: { inspectionId },
          select: { answer: true },
        });

        let totalQuestions = answers.length;
        if (inspection.templateId) {
          const templateQuestions = await tx.templateQuestion.count({
            where: {
              templateId: inspection.templateId,
              isDeleted: false,
              isActive: true,
            },
          });
          totalQuestions = templateQuestions;
        }

        const ok = answers.filter((a) => a.answer === ChecklistAnswerValue.OK).length;
        const notOk = answers.filter((a) => a.answer === ChecklistAnswerValue.NOT_OK).length;
        const obs = answers.filter((a) => a.answer === ChecklistAnswerValue.OBSERVATION).length;
        const na = answers.filter((a) => a.answer === ChecklistAnswerValue.NA).length;
        const unanswered = totalQuestions - ok - notOk - obs - na;

        return {
          total: totalQuestions,
          ok,
          notOk,
          obs,
          na,
          unanswered: unanswered > 0 ? unanswered : 0,
          pctOk: totalQuestions > 0 ? Math.round(((ok + na) / totalQuestions) * 100) : 0,
        };
      });

      return response(HttpStatus.OK, 'Inspection stats calculated successfully', result);
    } catch (err) {
      return errorResponse(
        err.status || HttpStatus.INTERNAL_SERVER_ERROR,
        err.message || 'Failed to calculate inspection stats',
      );
    }
  }

  // Get overview stats for a company's inspections (with optional filters)
  async getOverviewStats(
    user: RlsUserContext,
    companyId: string,
    vesselId?: string,
    fromDate?: string,
    toDate?: string,
  ) {
    try {
      const result = await this.prisma.withRLS(user, async (tx) => {
        const roleName = user.role?.name || '';
        const authorizedVesselIds = await this.getAuthorizedVesselIds(tx, user.id, companyId, roleName);

        const where: any = {
          companyId,
          isDeleted: false,
          vesselId: { in: authorizedVesselIds },
        };

        if (vesselId) {
          if (!authorizedVesselIds.includes(vesselId)) {
            throw new HttpException('Unauthorized to view this vessel inspections', HttpStatus.FORBIDDEN);
          }
          where.vesselId = vesselId;
        }

        if (fromDate) where.inspectionDate = { ...where.inspectionDate, gte: new Date(fromDate) };
        if (toDate) where.inspectionDate = { ...where.inspectionDate, lte: new Date(toDate) };

        const inspections = await tx.inspection.findMany({
          where,
          include: {
            answers: {
              select: {
                answer: true,
              },
            },
          },
        });

        const total = inspections.length;
        const open = inspections.filter((i) => i.status === InspectionStatus.DRAFT).length;
        const inProgress = inspections.filter((i) => i.status === InspectionStatus.IN_PROGRESS).length;
        const submitted = inspections.filter((i) => i.status === InspectionStatus.CLOSED && !i.isExternal).length;
        const closed = inspections.filter((i) => i.status === InspectionStatus.CLOSED && i.isExternal).length;
        const external = inspections.filter((i) => i.isExternal).length;

        let satisfactory = 0;
        let poor = 0;

        inspections.forEach((inspection) => {
          const answers = inspection.answers || [];
          const totalAnswers = answers.length;
          if (totalAnswers > 0) {
            const ok = answers.filter((a) => a.answer === ChecklistAnswerValue.OK).length;
            const na = answers.filter((a) => a.answer === ChecklistAnswerValue.NA).length;
            const pctOk = Math.round(((ok + na) / totalAnswers) * 100);
            if (pctOk >= 70) {
              satisfactory++;
            } else {
              poor++;
            }
          }
        });

        const totalRated = satisfactory + poor;
        const satisfactoryRate = totalRated > 0 ? Math.round((satisfactory / totalRated) * 100) : 0;

        return {
          total,
          open,
          inProgress,
          submitted,
          closed,
          external,
          satisfactoryRate,
          satisfactoryCount: satisfactory,
          poorCount: poor,
        };
      });

      return response(HttpStatus.OK, 'Inspection overview stats calculated successfully', result);
    } catch (err) {
      return errorResponse(
        err.status || HttpStatus.INTERNAL_SERVER_ERROR,
        err.message || 'Failed to calculate inspection overview stats',
      );
    }
  }

  // Close inspection (validating no open defects/findings exist)
  async close(user: RlsUserContext, id: string, dto?: CloseInspectionDto) {
    try {
      const result = await this.prisma.withRLS(user, async (tx) => {
        const roleName = user.role?.name || '';
        const isAuthorizedToClose =
          isSuperintendentOrDpa(roleName) ||
          roleName === ROLES.FLEET_MANAGER ||
          roleName === ROLES.SUPER_ADMIN ||
          roleName === ROLES.SYSTEM_ADMINISTRATOR;

        if (!isAuthorizedToClose) {
          throw new HttpException('Only Superintendents or Fleet Managers can close inspections', HttpStatus.FORBIDDEN);
        }

        const inspection = await tx.inspection.findFirst({
          where: { id, companyId: user.companyId, isDeleted: false },
        });

        if (!inspection) {
          throw new HttpException('Inspection not found', HttpStatus.NOT_FOUND);
        }

        // Count any open defects linked to this inspection
        const openDefectsCount = await tx.defect.count({
          where: {
            inspectionId: id,
            status: { notIn: ['CLOSED', 'CANCELLED'] },
            isDeleted: false,
          },
        });

        if (openDefectsCount > 0) {
          throw new HttpException(
            `Cannot close inspection: ${openDefectsCount} defect(s) are still open`,
            HttpStatus.BAD_REQUEST,
          );
        }

        return tx.inspection.update({
          where: { id },
          data: {
            status: InspectionStatus.CLOSED,
            closedAt: new Date(),
            closedById: user.id,
            summary: dto?.summary !== undefined ? dto.summary : undefined,
            condition: dto?.condition !== undefined ? dto.condition : undefined,
          },
          include: {
            vessel: { select: { id: true, vesselName: true, vesselType: true } },
            inspector: { select: { id: true, name: true, email: true } },
            createdBy: { select: { id: true, name: true, email: true } },
            closedBy: { select: { id: true, name: true, email: true } },
            template: { select: { id: true, name: true, version: true } },
          },
        });
      });

      return response(HttpStatus.OK, 'Inspection closed successfully', result);
    } catch (err) {
      return errorResponse(
        err.status || HttpStatus.INTERNAL_SERVER_ERROR,
        err.message || 'Failed to close inspection',
      );
    }
  }

  // Soft delete inspection
  async remove(user: RlsUserContext, id: string) {
    try {
      const result = await this.prisma.withRLS(user, async (tx) => {
        const roleName = user.role?.name || '';
        const isAuthorizedToDelete =
          roleName === ROLES.FLEET_MANAGER ||
          roleName === ROLES.SUPER_ADMIN ||
          roleName === ROLES.SYSTEM_ADMINISTRATOR;

        if (!isAuthorizedToDelete) {
          throw new HttpException('Only Fleet Managers or Administrators can delete inspections', HttpStatus.FORBIDDEN);
        }

        const inspection = await tx.inspection.findFirst({
          where: { id, companyId: user.companyId, isDeleted: false },
        });

        if (!inspection) {
          throw new HttpException('Inspection not found', HttpStatus.NOT_FOUND);
        }

        if (inspection.status === InspectionStatus.CLOSED) {
          throw new HttpException('Closed inspections cannot be deleted', HttpStatus.BAD_REQUEST);
        }

        return tx.inspection.update({
          where: { id },
          data: { isDeleted: true },
        });
      });

      return response(HttpStatus.OK, 'Inspection deleted successfully', { id });
    } catch (err) {
      return errorResponse(
        err.status || HttpStatus.INTERNAL_SERVER_ERROR,
        err.message || 'Failed to delete inspection',
      );
    }
  }

  async downloadReport(user: RlsUserContext, id: string) {
    try {
      const result = await this.prisma.withRLS(user, async (tx) => {
        const roleName = user.role?.name || '';
        const authorizedVesselIds = await this.getAuthorizedVesselIds(tx, user.id, user.companyId, roleName);

        const inspection = await tx.inspection.findFirst({
          where: { id, companyId: user.companyId, isDeleted: false },
          include: {
            vessel: true,
            inspector: { select: { id: true, name: true, email: true } },
            createdBy: { select: { id: true, name: true, email: true } },
            closedBy: { select: { id: true, name: true, email: true } },
            company: true,
            defects: {
              where: { isDeleted: false },
              include: {
                assignedTo: { select: { id: true, name: true } },
              },
            },
            answers: {
              include: {
                question: {
                  include: {
                    section: true,
                  },
                },
              },
            },
            template: true,
          },
        });

        if (!inspection) {
          throw new HttpException('Inspection not found', HttpStatus.NOT_FOUND);
        }

        if (!authorizedVesselIds.includes(inspection.vesselId)) {
          throw new HttpException('Access denied to this inspection', HttpStatus.FORBIDDEN);
        }

        // Calculate stats
        const totalFindings = inspection.defects.length;
        const openDefects = inspection.defects.filter((d: any) => d.status === 'OPEN').length;
        const closedDefects = inspection.defects.filter((d: any) => d.status === 'CLOSED').length;
        const criticalOpen = inspection.defects.filter(
          (d: any) => d.status === 'OPEN' && (d.severity === 'HIGH' || d.severity === 'CRITICAL'),
        ).length;
        
        const now = new Date();
        const overdue = inspection.defects.filter(
          (d: any) => d.status === 'OPEN' && d.targetCloseDate && new Date(d.targetCloseDate) < now,
        ).length;

        // Map findings details
        const findings = inspection.defects.map((d: any) => {
          // Find if there's a checklist answer with this defect
          const linkedAnswer = inspection.answers.find((a: any) => a.defectRef === d.defectNumber);
          const sectionTitle = linkedAnswer?.question?.section?.title || 'General';

          return {
            number: d.defectNumber,
            severity: d.severity,
            section: sectionTitle,
            title: d.title,
            status: d.status,
            category: d.defectCategory || d.equipmentCategory || 'HSE',
            targetDate: d.targetCloseDate,
            assignedTo: d.assignedTo?.name || 'Unassigned',
            description: d.descriptionOfDefect || d.title,
          };
        });

        const templateName = inspection.template?.name || 'N/A';

        const dbUser = await tx.user.findFirst({
          where: { id: user.id },
          select: { name: true },
        });
        const generatedBy = dbUser?.name || 'System User';

        // Map checklist answers
        const mappedAnswers = inspection.answers.map((a: any) => ({
          code: a.question.code,
          text: a.question.text,
          answer: a.answer || 'Unanswered',
          note: a.note || undefined,
        }));

        const pdfInput = {
          number: inspection.number,
          vesselName: inspection.vessel.vesselName,
          vesselType: inspection.vessel.vesselType || undefined,
          inspectionType: inspection.type,
          inspectionDate: inspection.inspectionDate,
          port: inspection.port,
          generatedBy,
          generatedAt: new Date(),
          inspectorName: inspection.inspectorName || inspection.inspector?.name || undefined,
          inspectorCompany: inspection.inspectorCompany || undefined,
          companyName: inspection.company.name,
          status: inspection.status,
          templateName,
          summary: inspection.summary || undefined,
          condition: inspection.condition || undefined,
          stats: {
            totalFindings,
            openDefects,
            closedDefects,
            criticalOpen,
            overdue,
          },
          findings,
          isExternal: inspection.isExternal,
          answers: mappedAnswers,
        };

        const buffer = await generateInspectionPDF(pdfInput);
        return {
          buffer,
          filename: `Inspection-Report-${inspection.number}.pdf`,
        };
      });

      return result;
    } catch (err) {
      throw new HttpException(
        err.message || 'Failed to generate inspection report PDF',
        err.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
