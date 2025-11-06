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
  vesselUpdatedSuccessfully
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import { VesselStatus } from '@prisma/client';

@Injectable()
export class VesselService {
  constructor(private readonly prisma: PrismaService) {}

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
