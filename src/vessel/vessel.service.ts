import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateVesselDto } from './dto/create-vessel.dto';
import { UpdateVesselDto } from './dto/update-vessel.dto';
import {
  internalServerError,
  pleaseProvideRequireFields,
  pleaseProvideValidId,
  vesselAlreadyExists,
  vesselCreatedSuccessfully,
  vesselDeletedSuccessfully,
  vesselfoundSuccessfully,
  vesselNotFound,
  vesselUpdatedSuccessfully,
  companyNotFound
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import { VesselStatus } from '@prisma/client';
import * as csv from 'csv-parser';
import { Readable } from 'stream';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

@Injectable()
export class VesselService {
  constructor(private readonly prisma: PrismaService) { }

  async create(createVesselDto: CreateVesselDto) {
    try {
      if (!createVesselDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }
      // Check company exists
      const company = await this.prisma.company.findUnique({ where: { id: createVesselDto.companyId } });
      if (!company) {
        throw new HttpException('Company not found', HttpStatus.NOT_FOUND);
      }
      // Check if vessel exists by IMO
      const existingVessel = await this.prisma.vessel.findFirst({ where: { imoNumber: createVesselDto.imoNumber } });
      if (existingVessel) {
        throw new HttpException(vesselAlreadyExists, HttpStatus.BAD_REQUEST);
      }
      const sanitizedDto = {
        ...createVesselDto,
        localMobileNumber: createVesselDto.localMobileNumber ? String(createVesselDto.localMobileNumber) : undefined,
        satellitePhoneNumber: createVesselDto.satellitePhoneNumber ? String(createVesselDto.satellitePhoneNumber) : undefined,
        reportStatDate: new Date(createVesselDto.reportStatDate),
      };
      const newVessel = await this.prisma.vessel.create({
        data: {
          ...sanitizedDto,
          status: (createVesselDto.status as any) || 'ACTIVE',
        },
      });
      return response(HttpStatus.CREATED, vesselCreatedSuccessfully, newVessel);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  async createFromCsv(file: any) {
    try {
      if (!file) {
        return errorResponse(400, pleaseProvideRequireFields);
      }
      const rows = await this.parseCSV(file.buffer);
      const success = [];
      const failed = [];
      for (const row of rows) {
        try {
          // Convert row to CreateVesselDto instance for class-validator
          const dto = this.mapRowToDto(row);
          // Validate DTO instance using class-validator decorators
          const errors = await validate(dto);
          if (errors.length > 0) {
            failed.push({ row, error: errors.map(e => Object.values(e.constraints || {}).join(', ')).join('; ') });
            continue;
          }
          // Check if company exists
          const company = await this.prisma.company.findUnique({ where: { id: dto.companyId } });
          if (!company) {
            failed.push({ row, error: companyNotFound });
            continue;
          }
          // Check IMO uniqueness
          const exists = await this.prisma.vessel.findFirst({ where: { imoNumber: dto.imoNumber } });
          if (exists) {
            failed.push({ row, error: vesselAlreadyExists });
            continue;
          }
          // Ensure valid ISO string date
          if (dto.reportStatDate) {
            try {
              const dateObj = new Date(dto.reportStatDate);
              dto.reportStatDate = dateObj.toISOString();
            } catch {
              dto.reportStatDate = undefined;
            }
          }
          // Prepare data for Prisma, mapping companyId as a relation and status as enum
          const { companyId, status, ...dataPayload } = dto;
          let vesselStatus: VesselStatus = VesselStatus.ACTIVE;
          if (typeof status === 'string' && status.toUpperCase() === 'INACTIVE') {
            vesselStatus = VesselStatus.INACTIVE;
          }
          const vessel = await this.prisma.vessel.create({
            data: {
              ...dataPayload,
              status: vesselStatus,
              company: { connect: { id: companyId } },
            },
          });
          success.push(vessel);
        } catch (err) {
          failed.push({ row, error: err.message });
        }
      }
      return response(201, vesselCreatedSuccessfully + ' (CSV bulk)', {
        successCount: success.length,
        failedCount: failed.length,
        success,
        failed,
      });
    } catch (error) {
      return errorResponse(500, internalServerError);
    }
  }

  async parseCSV(buffer: Buffer): Promise<any[]> {
    return new Promise((resolve, reject) => {
      const rows = [];
      const stream = Readable.from(buffer.toString());
      stream
        .pipe(csv())
        .on('data', (data) => rows.push(data))
        .on('end', () => resolve(rows))
        .on('error', reject);
    });
  }

  mapRowToDto(row: any): CreateVesselDto {
    // Use class-validator and property transformation as in DTO/production code
    const dtoObj = {
      companyId: row.companyId,
      vesselName: row.vesselName,
      imoNumber: row.imoNumber,
      vesselType: row.vesselType,
      vesselCatagory: row.vesselCatagory,
      vesselFlag: row.vesselFlag,
      localMobileNumber: row.localMobileNumber ? String(row.localMobileNumber) : undefined,
      satellitePhoneNumber: row.satellitePhoneNumber ? String(row.satellitePhoneNumber) : undefined,
      reportStatDate: row.reportStatDate,
      yearOfBuild: row.yearOfBuild ? Number(row.yearOfBuild) : undefined,
      vesselClassificationSociety: row.vesselClassificationSociety,
      grossRegisterTonnage: row.grossRegisterTonnage ? Number(row.grossRegisterTonnage) : undefined,
      netRegisterTonnage: row.netRegisterTonnage ? Number(row.netRegisterTonnage) : undefined,
      deadWeight: row.deadWeight ? Number(row.deadWeight) : undefined,
      lengthOverall: row.lengthOverall ? Number(row.lengthOverall) : undefined,
      breadthMoulded: row.breadthMoulded ? Number(row.breadthMoulded) : undefined,
      summerDraft: row.summerDraft ? Number(row.summerDraft) : undefined,
      status: row.status || 'ACTIVE',
    };
    // Transform plain object into CreateVesselDto instance for validation
    const instance = plainToInstance(CreateVesselDto, dtoObj);
    return instance;
  }

  async findAll(companyId: string, page = 1, limit = 10, search = "") {
    try {
      if (!companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      // Check company exists
      const company = await this.prisma.company.findUnique({ where: { id: companyId } });
      if (!company) {
        throw new HttpException('Company not found', HttpStatus.NOT_FOUND);
      }
      const vessels = await this.prisma.vessel.findMany({
        skip: (page - 1) * limit,
        take: limit,
        where: {
          companyId,
          OR: [
            { vesselName: { contains: search, mode: "insensitive" } },
            { imoNumber: { contains: search, mode: "insensitive" } },
          ],
        },
        orderBy: { createdAt: 'desc' },
      });
      return response(HttpStatus.OK, vesselfoundSuccessfully, vessels);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  async findOne(id: string, companyId: string) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      const vessel = await this.prisma.vessel.findFirst({ where: { id, companyId } });
      if (!vessel) {
        throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
      }
      return response(HttpStatus.OK, vesselfoundSuccessfully, vessel);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  async update(id: string, companyId: string, updateVesselDto: UpdateVesselDto) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      if (!updateVesselDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }
      const vessel = await this.prisma.vessel.findFirst({ where: { id, companyId } });
      if (!vessel) {
        throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
      }
      const { companyId: _companyId, ...rest } = updateVesselDto;
      let vesselUpdateData: any = { ...rest };
      // Only assign status if valid and casted enum
      if (typeof updateVesselDto.status === 'string') {
        if (updateVesselDto.status.toUpperCase() === 'ACTIVE') {
          vesselUpdateData.status = VesselStatus.ACTIVE;
        } else if (updateVesselDto.status.toUpperCase() === 'INACTIVE') {
          vesselUpdateData.status = VesselStatus.INACTIVE;
        } else {
          delete vesselUpdateData.status;
        }
      } else {
        delete vesselUpdateData.status;
      }
      const updatedVessel = await this.prisma.vessel.update({
        where: { id },
        data: vesselUpdateData,
      });
      return response(HttpStatus.OK, vesselUpdatedSuccessfully, updatedVessel);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  async delete(id: string, companyId: string) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      const vessel = await this.prisma.vessel.findFirst({ where: { id, companyId } });
      if (!vessel) {
        throw new HttpException(vesselNotFound, HttpStatus.BAD_REQUEST);
      }
      const deletedVessel = await this.prisma.vessel.delete({ where: { id } });
      return response(HttpStatus.OK, vesselDeletedSuccessfully, deletedVessel);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }
}
