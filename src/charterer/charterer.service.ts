import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateChartererDto } from './dto/create-charterer.dto';
import { UpdateChartererDto } from './dto/update-charterer.dto';
import {
  internalServerError,
  pleaseProvideRequireFields,
  pleaseProvideValidId,
  chartererAlreadyExists,
  chartererCreatedSuccessfully,
  chartererDeletedSuccessfully,
  chartererfoundSuccessfully,
  chartererNotFound,
  chartererUpdatedSuccessfully,
  companyNotFoundWithId,
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';

@Injectable()
export class ChartererService {
  constructor(private readonly prisma: PrismaService) { }

  async create(createChartererDto: CreateChartererDto) {
    try {
      if (!createChartererDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      // Check company exists
      const company = await this.prisma.company.findUnique({
        where: { id: createChartererDto.companyId },
      });
      if (!company) {
        throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      // Trim name
      createChartererDto.name = createChartererDto.name.trim();

      // Check if charterer already exists for this company
      const existingCharterer = await this.prisma.charterer.findFirst({
        where: {
          companyId: createChartererDto.companyId,
          name: {
            equals: createChartererDto.name,
            mode: 'insensitive',
          },
        },
      });

      if (existingCharterer) {
        throw new HttpException(
          chartererAlreadyExists,
          HttpStatus.BAD_REQUEST,
        );
      }

      const newCharterer = await this.prisma.charterer.create({
        data: createChartererDto,
      });

      return response(
        HttpStatus.CREATED,
        chartererCreatedSuccessfully,
        newCharterer,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async findAll(companyId: string, page: number, limit: number, search: string) {
    try {
      // Check if company exists
      const company = await this.prisma.company.findUnique({
        where: { id: companyId },
      });
      if (!company) {
        throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      const where: any = {
        name: {
          contains: search,
          mode: 'insensitive',
        },
      };

      where.companyId = companyId;

      const [charterers, total] = await Promise.all([
        this.prisma.charterer.findMany({
          skip: (page - 1) * limit,
          take: limit,
          where,
          include: {
            company: {
              select: {
                name: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        }),
        this.prisma.charterer.count({ where }),
      ]);

      return response(HttpStatus.OK, chartererfoundSuccessfully, {
        charterers: charterers,
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async findOne(id: string, companyId?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const where: any = { id, companyId };

      const charterer = await this.prisma.charterer.findFirst({
        where,
        include: {
          company: {
            select: {
              name: true,
            },
          },
        },
      });

      if (!charterer) {
        throw new HttpException(chartererNotFound, HttpStatus.NOT_FOUND);
      }

      return response(
        HttpStatus.OK,
        chartererfoundSuccessfully,
        charterer,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async update(id: string, companyId: string, updateChartererDto: UpdateChartererDto) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      if (!updateChartererDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      const where: any = { id };
      if (companyId) {
        where.companyId = companyId;
      }

      const charterer = await this.prisma.charterer.findFirst({
        where,
      });

      if (!charterer) {
        throw new HttpException(chartererNotFound, HttpStatus.NOT_FOUND);
      }

      // If updating companyId, check if new company exists
      if (updateChartererDto.companyId) {
        const company = await this.prisma.company.findUnique({
          where: { id: updateChartererDto.companyId },
        });
        if (!company) {
          throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
        }
      }

      // If updating name, check for duplicates
      if (updateChartererDto.name) {
        updateChartererDto.name = updateChartererDto.name.trim();
        const targetCompanyId = updateChartererDto.companyId || companyId;
        const existingCharterer = await this.prisma.charterer.findFirst({
          where: {
            companyId: targetCompanyId,
            name: {
              equals: updateChartererDto.name,
              mode: 'insensitive',
            },
            NOT: {
              id: id,
            },
          },
        });

        if (existingCharterer) {
          throw new HttpException(
            chartererAlreadyExists,
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      const updateData: any = {};
      if (updateChartererDto.name) updateData.name = updateChartererDto.name;
      if (updateChartererDto.companyId)
        updateData.companyId = updateChartererDto.companyId;

      const updatedCharterer = await this.prisma.charterer.update({
        where: { id },
        data: updateData,
        include: {
          company: {
            select: {
              name: true,
            },
          },
        },
      });

      return response(
        HttpStatus.OK,
        chartererUpdatedSuccessfully,
        updatedCharterer,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async delete(id: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const charterer = await this.prisma.charterer.findUnique({
        where: { id },
      });

      if (!charterer) {
        throw new HttpException(chartererNotFound, HttpStatus.BAD_REQUEST);
      }

      const deletedCharterer = await this.prisma.charterer.delete({
        where: { id },
      });

      return response(
        HttpStatus.OK,
        chartererDeletedSuccessfully,
        deletedCharterer,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}

