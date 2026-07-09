import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateFleetDto } from './dto/create-fleet.dto';
import { UpdateFleetDto } from './dto/update-fleet.dto';
import { PrismaService } from '../prisma/prisma.service';
import { response, errorResponse } from '../utils/common';
import {
  fleetAlreadyExists,
  fleetCreatedSuccessfully,
  fleetDeletedSuccessfully,
  fleetFoundSuccessfully,
  fleetHasRelations,
  fleetNotFound,
  fleetUpdatedSuccessfully,
  internalServerError,
  pleaseProvideValidId,
} from '../utils/constant';
import { RlsUserContext } from '../common/interfaces/rls-user-context.interface';

@Injectable()
export class FleetsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: RlsUserContext, createFleetDto: CreateFleetDto) {
    try {
      return await this.prisma.withRLS(user, async (tx) => {
        createFleetDto.name = createFleetDto.name.trim();

        const existing = await tx.fleet.findFirst({
          where: {
            name: { equals: createFleetDto.name, mode: 'insensitive' },
            companyId: createFleetDto.companyId,
            isDeleted: false,
          },
        });

        if (existing) {
          throw new HttpException(fleetAlreadyExists, HttpStatus.BAD_REQUEST);
        }

        if (createFleetDto.fleetManagerId) {
          const manager = await tx.user.findUnique({
            where: { id: createFleetDto.fleetManagerId },
          });
          if (!manager) {
            throw new HttpException(
              'Fleet manager user not found',
              HttpStatus.NOT_FOUND,
            );
          }
        }

        const fleet = await tx.fleet.create({
          data: createFleetDto,
        });

        if (createFleetDto.fleetManagerId) {
          await tx.user.update({
            where: { id: createFleetDto.fleetManagerId },
            data: { fleetId: fleet.id },
          });

          // Sync vessel assignment table
          const vessels = await tx.vessel.findMany({
            where: { fleetId: fleet.id, isDeleted: false },
          });

          for (const vessel of vessels) {
            const existingAssignment = await tx.vesselAssignment.findFirst({
              where: { vesselId: vessel.id, isDeleted: false },
            });

            if (existingAssignment) {
              await tx.vesselAssignment.update({
                where: { id: existingAssignment.id },
                data: { fleetManagerId: createFleetDto.fleetManagerId },
              });
            } else {
              await tx.vesselAssignment.create({
                data: {
                  vesselId: vessel.id,
                  companyId: fleet.companyId,
                  fleetId: fleet.id,
                  fleetManagerId: createFleetDto.fleetManagerId,
                  status: 'ACTIVE',
                  responsibility: 'INCOMPLETE',
                },
              });
            }
          }
        }

        return response(HttpStatus.CREATED, fleetCreatedSuccessfully, fleet);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async findAll(
    user: RlsUserContext,
    companyId: string,
    search = '',
    page = 1,
    limit = 10,
    sortOrder: 'asc' | 'desc' = 'asc',
  ) {
    try {
      return await this.prisma.withRLS(user, async (tx) => {
        const where: any = {
          isDeleted: false,
          name: { contains: search, mode: 'insensitive' },
          companyId,
        };

        const [fleets, total] = await Promise.all([
          tx.fleet.findMany({
            where,
            take: limit,
            skip: (page - 1) * limit,
            orderBy: { name: sortOrder },
          }),
          tx.fleet.count({ where }),
        ]);

        const fleetsWithManagers = await Promise.all(
          fleets.map(async (fleet) => {
            const assignment = await tx.vesselAssignment.findFirst({
              where: { fleetId: fleet.id, isDeleted: false, status: 'ACTIVE', fleetManagerId: { not: null } },
              include: { fleetManager: { select: { id: true, name: true, email: true, profileImage: true } } },
            });
            return {
              ...fleet,
              fleetManager: assignment?.fleetManager || null,
            };
          })
        );

        return response(HttpStatus.OK, fleetFoundSuccessfully, {
          fleets: fleetsWithManagers,
          total,
          page,
          limit,
        });
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async findOne(user: RlsUserContext, id: string, companyId?: string) {
    try {
      if (!id)
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

      return await this.prisma.withRLS(user, async (tx) => {
        const where: any = { id, companyId };

        const fleet = await tx.fleet.findFirst({
          where,
        });

        if (!fleet || fleet.isDeleted) {
          throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
        }

        const assignment = await tx.vesselAssignment.findFirst({
          where: { fleetId: fleet.id, isDeleted: false, status: 'ACTIVE', fleetManagerId: { not: null } },
          include: { fleetManager: { select: { id: true, name: true, email: true, profileImage: true } } },
        });

        const enrichedFleet = {
          ...fleet,
          fleetManager: assignment?.fleetManager || null,
        };

        return response(HttpStatus.OK, fleetFoundSuccessfully, enrichedFleet);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async update(
    user: RlsUserContext,
    id: string,
    updateFleetDto: UpdateFleetDto,
  ) {
    try {
      if (!id)
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

      return await this.prisma.withRLS(user, async (tx) => {
        const existing = await tx.fleet.findUnique({ where: { id } });
        if (!existing || existing.isDeleted) {
          throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
        }

        if (updateFleetDto.name) {
          const duplicate = await tx.fleet.findFirst({
            where: {
              name: { equals: updateFleetDto.name, mode: 'insensitive' },
              companyId: existing.companyId,
              id: { not: id },
              isDeleted: false,
            },
          });
          if (duplicate) {
            throw new HttpException(fleetAlreadyExists, HttpStatus.BAD_REQUEST);
          }
        }

        if (updateFleetDto.fleetManagerId) {
          const manager = await tx.user.findUnique({
            where: { id: updateFleetDto.fleetManagerId },
          });
          if (!manager) {
            throw new HttpException(
              'Fleet manager user not found',
              HttpStatus.NOT_FOUND,
            );
          }
        }

        const fleet = await tx.fleet.update({
          where: { id },
          data: updateFleetDto,
        });

        if (updateFleetDto.fleetManagerId !== undefined) {
          const newManagerId = updateFleetDto.fleetManagerId;

          // 1. Remove this fleet from any previous manager's user record
          // and set fleetManagerId to null on all vesselAssignments previously managed by other users for this fleet
          if (existing.fleetManagerId && existing.fleetManagerId !== newManagerId) {
            await tx.user.updateMany({
              where: { id: existing.fleetManagerId, fleetId: id },
              data: { fleetId: null },
            });
            await tx.vesselAssignment.updateMany({
              where: { fleetId: id, fleetManagerId: existing.fleetManagerId },
              data: { fleetManagerId: null },
            });
          }

          if (newManagerId) {
            // 2. Unassign the new manager from any fleets they were previously managing
            await tx.fleet.updateMany({
              where: { fleetManagerId: newManagerId, id: { not: id } },
              data: { fleetManagerId: null },
            });
            await tx.vesselAssignment.updateMany({
              where: { fleetManagerId: newManagerId, NOT: { fleetId: id } },
              data: { fleetManagerId: null },
            });

            // 3. Set user's fleetId to this fleet
            await tx.user.update({
              where: { id: newManagerId },
              data: { fleetId: id },
            });

            // 4. Update all vessel assignments in this fleet to point to the new manager
            await tx.vesselAssignment.updateMany({
              where: { fleetId: id, isDeleted: false },
              data: { fleetManagerId: newManagerId },
            });
          }
        }

        return response(HttpStatus.OK, fleetUpdatedSuccessfully, fleet);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async remove(user: RlsUserContext, id: string) {
    try {
      if (!id)
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

      return await this.prisma.withRLS(user, async (tx) => {
        const existing = await tx.fleet.findUnique({ where: { id } });
        if (!existing || existing.isDeleted) {
          throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
        }

        // Check for related vessels or defects
        const [vesselCount, defectCount] = await Promise.all([
          tx.vessel.count({ where: { fleetId: id, isDeleted: false } }),
          tx.defect.count({ where: { fleetId: id, isDeleted: false } }),
        ]);

        if (vesselCount > 0 || defectCount > 0) {
          throw new HttpException(fleetHasRelations, HttpStatus.BAD_REQUEST);
        }

        await tx.fleet.update({
          where: { id },
          data: { isDeleted: true },
        });

        return response(HttpStatus.OK, fleetDeletedSuccessfully, null);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
