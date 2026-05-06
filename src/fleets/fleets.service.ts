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
    constructor(private readonly prisma: PrismaService) { }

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
                        throw new HttpException('Fleet manager user not found', HttpStatus.NOT_FOUND);
                    }
                }

                const fleet = await tx.fleet.create({
                    data: createFleetDto,
                });

                return response(HttpStatus.CREATED, fleetCreatedSuccessfully, fleet);
            });
        } catch (error) {
            return errorResponse(
                error.status || HttpStatus.INTERNAL_SERVER_ERROR,
                error.message || internalServerError,
            );
        }
    }

    async findAll(user: RlsUserContext, companyId: string, search: string = '', page: number = 1, limit: number = 10) {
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
                        orderBy: { createdAt: 'desc' },
                    }),
                    tx.fleet.count({ where }),
                ]);

                return response(HttpStatus.OK, fleetFoundSuccessfully, { fleets, total, page, limit });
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
            if (!id) throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

            return await this.prisma.withRLS(user, async (tx) => {
                const where: any = { id, companyId };

                const fleet = await tx.fleet.findFirst({ where });

                if (!fleet || fleet.isDeleted) {
                    throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
                }

                return response(HttpStatus.OK, fleetFoundSuccessfully, fleet);
            });
        } catch (error) {
            return errorResponse(
                error.status || HttpStatus.INTERNAL_SERVER_ERROR,
                error.message || internalServerError,
            );
        }
    }

    async update(user: RlsUserContext, id: string, updateFleetDto: UpdateFleetDto) {
        try {
            if (!id) throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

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
                        throw new HttpException('Fleet manager user not found', HttpStatus.NOT_FOUND);
                    }
                }

                const fleet = await tx.fleet.update({
                    where: { id },
                    data: updateFleetDto,
                });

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
            if (!id) throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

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
