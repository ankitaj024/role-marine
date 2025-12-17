import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateDefectDto } from './dto/create-defect.dto';
import { UpdateDefectDto } from './dto/update-defect.dto';
import {
  internalServerError,
  pleaseProvideRequireFields,
  pleaseProvideValidId,
  defectCreatedSuccessfully,
  defectDeletedSuccessfully,
  defectfoundSuccessfully,
  defectNotFound,
  defectUpdatedSuccessfully,
  companyNotFound,
  vesselNotFound,
  userNotFound,
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import { DefectStatus, DefectSeverity, Prisma } from '@prisma/client';
import { fileURLToPath } from 'url';

@Injectable()
export class DefectService {
  constructor(private readonly prisma: PrismaService) {}

  // Generate unique defect number
  private async generateDefectNumber(): Promise<string> {
    const prefix = 'DEF';
    const timestamp = Date.now().toString(36).toUpperCase();
    const randomSuffix = Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase();
    const defectNumber = `${prefix}-${timestamp}-${randomSuffix}`;

    // Check if defect number already exists (very unlikely but safe)
    const existing = await this.prisma.defect.findUnique({
      where: { defectNumber },
    });

    if (existing) {
      // Retry with new random suffix
      return this.generateDefectNumber();
    }

    return defectNumber;
  }

  // ----------------------------------------------
  // CREATE DEFECT
  // ----------------------------------------------
  async create(createDefectDto: CreateDefectDto) {
    try {
      if (!createDefectDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      // Check company exists
      const company = await this.prisma.company.findUnique({
        where: { id: createDefectDto.companyId },
      });
      if (!company) {
        throw new HttpException(companyNotFound, HttpStatus.NOT_FOUND);
      }

      // Check vessel exists and get vessel name
      const vessel = await this.prisma.vessel.findFirst({
        where: {
          id: createDefectDto.vesselId,
          companyId: createDefectDto.companyId,
        },
        select: { id: true, vesselName: true },
      });
      if (!vessel) {
        throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
      }

      // Check createdBy user exists
      const createdByUser = await this.prisma.user.findUnique({
        where: { id: createDefectDto.createdById },
      });
      if (!createdByUser) {
        throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
      }

      // Check assignedTo user exists if provided
      if (createDefectDto.assignedToId) {
        const assignedToUser = await this.prisma.user.findUnique({
          where: { id: createDefectDto.assignedToId },
        });
        if (!assignedToUser) {
          throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
        }
      }

      // Generate unique defect number
      const defectNumber = await this.generateDefectNumber();

      // Use provided vesselName or get from vessel
      const vesselName =
        createDefectDto.vesselName || vessel.vesselName || null;

      // Prepare data with minimal transformations
      const defectData = {
        ...createDefectDto,
        defectNumber,
        vesselName,
        reportedAt: new Date(createDefectDto.reportedAt),
        defectActualDate: createDefectDto.defectActualDate
          ? new Date(createDefectDto.defectActualDate)
          : null,
        targetCloseDate: createDefectDto.targetCloseDate
          ? new Date(createDefectDto.targetCloseDate)
          : null,
        actualCloseDate: createDefectDto.actualCloseDate
          ? new Date(createDefectDto.actualCloseDate)
          : null,
      };

      const newDefect = await this.prisma.defect.create({
        data: defectData,
      });

      // Create initial status history
      await this.prisma.defectStatusHistory.create({
        data: {
          defectId: newDefect.id,
          status: newDefect.status,
          changedBy: createDefectDto.createdById,
        },
      });

      return response(HttpStatus.CREATED, defectCreatedSuccessfully, newDefect);
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // GET ALL DEFECTS
  // ----------------------------------------------
  async findAll(
    companyId: string,
    vesselId?: string,
    page: number = 1,
    limit: number = 10,
    search: string = '',
    status?: DefectStatus,
    severity?: DefectSeverity,
    role?: string,
  ) {
    try {
      if (!companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      // Check company exists
      const company = await this.prisma.company.findUnique({
        where: { id: companyId },
      });
      if (!company) {
        throw new HttpException(companyNotFound, HttpStatus.NOT_FOUND);
      }

      const where: any = {
        companyId,
        OR: [
          { defectNumber: { contains: search, mode: 'insensitive' } },
          { title: { contains: search, mode: 'insensitive' } },
          { equipmentSubcatagory: { contains: search, mode: 'insensitive' } },
          { equipmentTag: { contains: search, mode: 'insensitive' } },
          { equipmentPriority: { contains: search, mode: 'insensitive' } },
          { descriptionOfDefect: { contains: search, mode: 'insensitive' } },
          { vesselName: { contains: search, mode: 'insensitive' } },
          { reportedByName: { contains: search, mode: 'insensitive' } },
          { clientName: { contains: search, mode: 'insensitive' } },
          { superintendentName: { contains: search, mode: 'insensitive' } },
          { masterName: { contains: search, mode: 'insensitive' } },
          { chiefEngineerName: { contains: search, mode: 'insensitive' } },
        ],
      };

      if (role !== 'SUPER-ADMIN') {
        where.isDeleted = false;
      }

      if (vesselId) {
        where.vesselId = vesselId;
      }

      if (status) {
        where.status = status;
      }

      if (severity) {
        where.severity = severity;
      }

      const defects = await this.prisma.defect.findMany({
        skip: (page - 1) * limit,
        take: limit,
        where,
        include: {
          company: {
            select: {
              id: true,
              name: true,
            },
          },
          vessel: {
            select: {
              id: true,
              vesselName: true,
              imoNumber: true,
            },
          },
          createdBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          assignedTo: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          attachments: {
            select: {
              id: true,
              fileUrl: true,
              uploadedAt: true,
            },
          },
          comments: {
            select: {
              id: true,
              comment: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      return response(HttpStatus.OK, defectfoundSuccessfully, defects);
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // GET DEFECT BY ID
  // ----------------------------------------------
  async findOne(id: string, companyId: string, role?: string) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const where: Prisma.defectWhereInput = {
        id,
        companyId,
      };

      // Non-super-admins should not see deleted records
      if (role !== 'SUPER-ADMIN') {
        where.isDeleted = false;
      }

      const defect = await this.prisma.defect.findFirst({
        where,
        include: {
          company: {
            select: {
              id: true,
              name: true,
            },
          },
          vessel: {
            select: {
              id: true,
              vesselName: true,
              imoNumber: true,
            },
          },
          createdBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          assignedTo: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          comments: {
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
          },
          attachments: {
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
          },
          history: {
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
              changedAt: 'desc',
            },
          },
        },
      });

      if (!defect) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      return response(HttpStatus.OK, defectfoundSuccessfully, defect);
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // UPDATE DEFECT
  // ----------------------------------------------
  async update(
    id: string,
    companyId: string,
    updateDefectDto: UpdateDefectDto,
    changedByUserId?: string,
    role?: string,
  ) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      if (!updateDefectDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }
      let defect;
      if (role === 'SUPER-ADMIN') {
        defect = await this.prisma.defect.findFirst({
          where: { id, companyId },
        });
      } else {
        defect = await this.prisma.defect.findFirst({
          where: { id, companyId, isDeleted: false },
        });
      }

      if (!defect) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      const updateData: any = { ...updateDefectDto };

      // Check vessel exists if vesselId is being updated and update vesselName
      if (updateDefectDto.vesselId) {
        const vessel = await this.prisma.vessel.findFirst({
          where: { id: updateDefectDto.vesselId, companyId },
        });
        if (!vessel) {
          throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
        }
        // Auto-update vesselName if vesselId changes and vesselName not explicitly provided
        if (!updateDefectDto.vesselName) {
          updateData.vesselName = vessel.vesselName;
        }
      }

      // Check assignedTo user exists if being updated
      if (updateDefectDto.assignedToId) {
        const assignedToUser = await this.prisma.user.findUnique({
          where: { id: updateDefectDto.assignedToId },
        });
        if (!assignedToUser) {
          throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
        }
      }

      // Handle string fields
      if (updateDefectDto.title) {
        updateData.title = updateDefectDto.title.trim();
      }
      if (updateDefectDto.vesselName) {
        updateData.vesselName = updateDefectDto.vesselName.trim();
      }
      if (updateDefectDto.descriptionOfDefect !== undefined) {
        updateData.descriptionOfDefect =
          updateDefectDto.descriptionOfDefect?.trim() || null;
      }
      if (updateDefectDto.scopeOfRepair !== undefined) {
        updateData.scopeOfRepair =
          updateDefectDto.scopeOfRepair?.trim() || null;
      }
      if (updateDefectDto.immediateActionTaken !== undefined) {
        updateData.immediateActionTaken =
          updateDefectDto.immediateActionTaken?.trim() || null;
      }
      if (updateDefectDto.rootCauseAnalysis !== undefined) {
        updateData.rootCauseAnalysis =
          updateDefectDto.rootCauseAnalysis?.trim() || null;
      }
      if (updateDefectDto.actionToPreventRecurrence !== undefined) {
        updateData.actionToPreventRecurrence =
          updateDefectDto.actionToPreventRecurrence?.trim() || null;
      }
      if (updateDefectDto.shoreRemarks !== undefined) {
        updateData.shoreRemarks = updateDefectDto.shoreRemarks?.trim() || null;
      }
      if (updateDefectDto.vrnNumber !== undefined) {
        updateData.vrnNumber = updateDefectDto.vrnNumber?.trim() || null;
      }

      // Handle date fields
      if (updateDefectDto.reportedAt) {
        updateData.reportedAt = new Date(updateDefectDto.reportedAt);
      }
      if (updateDefectDto.defectActualDate !== undefined) {
        updateData.defectActualDate = updateDefectDto.defectActualDate
          ? new Date(updateDefectDto.defectActualDate)
          : null;
      }
      if (updateDefectDto.targetCloseDate !== undefined) {
        updateData.targetCloseDate = updateDefectDto.targetCloseDate
          ? new Date(updateDefectDto.targetCloseDate)
          : null;
      }
      if (updateDefectDto.actualCloseDate !== undefined) {
        updateData.actualCloseDate = updateDefectDto.actualCloseDate
          ? new Date(updateDefectDto.actualCloseDate)
          : null;
      }

      // Remove fields that shouldn't be changed
      delete updateData.companyId;
      delete updateData.defectNumber; // Defect number should never change

      // Track status change for history
      const statusChanged =
        updateDefectDto.status && updateDefectDto.status !== defect.status;

      const updatedDefect = await this.prisma.defect.update({
        where: { id },
        data: updateData,
        include: {
          company: {
            select: {
              id: true,
              name: true,
            },
          },
          vessel: {
            select: {
              id: true,
              vesselName: true,
              imoNumber: true,
            },
          },
          createdBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          assignedTo: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      // Create status history entry if status changed
      if (statusChanged && updateDefectDto.status) {
        await this.prisma.defectStatusHistory.create({
          data: {
            defectId: id,
            status: updateDefectDto.status,
            changedBy: changedByUserId || defect.createdById,
          },
        });
      }

      return response(HttpStatus.OK, defectUpdatedSuccessfully, updatedDefect);
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // DELETE DEFECT
  // ----------------------------------------------
  async delete(id: string, companyId: string, role?: string) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const defect = await this.prisma.defect.findFirst({
        where: { id, companyId },
      });
      if (!defect) {
        throw new HttpException(defectNotFound, HttpStatus.BAD_REQUEST);
      }
      let deletedDefect;
      if (role !== 'SUPER-ADMIN') {
        deletedDefect = await this.prisma.defect.delete({ where: { id } });
      } else {
        deletedDefect = await this.prisma.defect.update({
          where: { id },
          data: { isDeleted: true },
        });
      }

      return response(HttpStatus.OK, defectDeletedSuccessfully, deletedDefect);
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
