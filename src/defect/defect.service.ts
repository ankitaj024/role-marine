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
  userNotFound
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import { DefectStatus, DefectSeverity } from '@prisma/client';

@Injectable()
export class DefectService {
  constructor(private readonly prisma: PrismaService) { }

  // ----------------------------------------------
  // CREATE DEFECT
  // ----------------------------------------------
  async create(createDefectDto: CreateDefectDto) {
    try {
      if (!createDefectDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }

      // Check company exists
      const company = await this.prisma.company.findUnique({ where: { id: createDefectDto.companyId } });
      if (!company) {
        throw new HttpException(companyNotFound, HttpStatus.NOT_FOUND);
      }

      // Check vessel exists
      const vessel = await this.prisma.vessel.findFirst({ 
        where: { id: createDefectDto.vesselId, companyId: createDefectDto.companyId } 
      });
      if (!vessel) {
        throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
      }

      // Check createdBy user exists
      const createdByUser = await this.prisma.user.findUnique({ where: { id: createDefectDto.createdById } });
      if (!createdByUser) {
        throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
      }

      // Check assignedTo user exists if provided
      if (createDefectDto.assignedToId) {
        const assignedToUser = await this.prisma.user.findUnique({ where: { id: createDefectDto.assignedToId } });
        if (!assignedToUser) {
          throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
        }
      }

      const sanitizedDto = {
        ...createDefectDto,
        equipmentName: createDefectDto.equipmentName.trim(),
        description: createDefectDto.description?.trim(),
        rootCause: createDefectDto.rootCause?.trim(),
        correctiveAction: createDefectDto.correctiveAction?.trim(),
        severity: createDefectDto.severity || DefectSeverity.MEDIUM,
        status: createDefectDto.status || DefectStatus.OPEN,
        targetCloseDate: createDefectDto.targetCloseDate ? new Date(createDefectDto.targetCloseDate) : null,
        actualCloseDate: createDefectDto.actualCloseDate ? new Date(createDefectDto.actualCloseDate) : null,
        sparesAvailable: createDefectDto.sparesAvailable ?? false,
        shoreAssist: createDefectDto.shoreAssist ?? false,
      };

      const newDefect = await this.prisma.defect.create({
        data: sanitizedDto,
        include: {
          company: true,
          vessel: true,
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
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // GET ALL DEFECTS
  // ----------------------------------------------
  async findAll(companyId: string, vesselId?: string, page: number = 1, limit: number = 10, search: string = '', status?: DefectStatus, severity?: DefectSeverity) {
    try {
      if (!companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      // Check company exists
      const company = await this.prisma.company.findUnique({ where: { id: companyId } });
      if (!company) {
        throw new HttpException(companyNotFound, HttpStatus.NOT_FOUND);
      }

      const where: any = {
        companyId,
        OR: [
          { equipmentName: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ],
      };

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
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      return response(HttpStatus.OK, defectfoundSuccessfully, defects);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // GET DEFECT BY ID
  // ----------------------------------------------
  async findOne(id: string, companyId: string) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const defect = await this.prisma.defect.findFirst({
        where: { id, companyId },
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
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // UPDATE DEFECT
  // ----------------------------------------------
  async update(id: string, companyId: string, updateDefectDto: UpdateDefectDto) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      if (!updateDefectDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }

      const defect = await this.prisma.defect.findFirst({ where: { id, companyId } });
      if (!defect) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      // Check vessel exists if vesselId is being updated
      if (updateDefectDto.vesselId) {
        const vessel = await this.prisma.vessel.findFirst({
          where: { id: updateDefectDto.vesselId, companyId },
        });
        if (!vessel) {
          throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
        }
      }

      // Check assignedTo user exists if being updated
      if (updateDefectDto.assignedToId) {
        const assignedToUser = await this.prisma.user.findUnique({ where: { id: updateDefectDto.assignedToId } });
        if (!assignedToUser) {
          throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
        }
      }

      const updateData: any = { ...updateDefectDto };

      // Handle string fields
      if (updateDefectDto.equipmentName) {
        updateData.equipmentName = updateDefectDto.equipmentName.trim();
      }
      if (updateDefectDto.description) {
        updateData.description = updateDefectDto.description.trim();
      }
      if (updateDefectDto.rootCause) {
        updateData.rootCause = updateDefectDto.rootCause.trim();
      }
      if (updateDefectDto.correctiveAction) {
        updateData.correctiveAction = updateDefectDto.correctiveAction.trim();
      }

      // Handle date fields
      if (updateDefectDto.targetCloseDate) {
        updateData.targetCloseDate = new Date(updateDefectDto.targetCloseDate);
      }
      if (updateDefectDto.actualCloseDate) {
        updateData.actualCloseDate = new Date(updateDefectDto.actualCloseDate);
      }

      // Remove companyId from update data as it shouldn't be changed
      delete updateData.companyId;

      // Track status change for history
      const statusChanged = updateDefectDto.status && updateDefectDto.status !== defect.status;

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
        // Note: changedBy should come from the authenticated user, but for now using createdById
        await this.prisma.defectStatusHistory.create({
          data: {
            defectId: id,
            status: updateDefectDto.status,
            changedBy: defect.createdById,
          },
        });
      }

      return response(HttpStatus.OK, defectUpdatedSuccessfully, updatedDefect);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // DELETE DEFECT
  // ----------------------------------------------
  async delete(id: string, companyId: string) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const defect = await this.prisma.defect.findFirst({ where: { id, companyId } });
      if (!defect) {
        throw new HttpException(defectNotFound, HttpStatus.BAD_REQUEST);
      }

      const deletedDefect = await this.prisma.defect.delete({ where: { id } });

      return response(HttpStatus.OK, defectDeletedSuccessfully, deletedDefect);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }
}

