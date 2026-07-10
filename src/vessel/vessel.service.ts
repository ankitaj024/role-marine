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
  companyNotFound,
  companyNotFoundWithId,
  userNotFoundWithId,
  fleetNotFound,
  vesselStatsRetrievedSuccessfully,
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import {
  VesselStatus,
  DefectStatus,
  DefectSeverity,
  Prisma,
} from '@prisma/client';
import * as XLSX from 'xlsx';
import { Readable } from 'stream';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { VesselStatsDto } from './dto/vessel-stats.dto';
import { RlsUserContext } from '../common/interfaces/rls-user-context.interface';
import { ROLES, isSuperintendentOrDpa } from '../utils/roles.constant';

@Injectable()
export class VesselService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: RlsUserContext, createVesselDto: CreateVesselDto) {
    try {
      if (!createVesselDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const company = await tx.company.findUnique({
          where: { id: createVesselDto.companyId },
        });
        if (!company) {
          throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
        }

        // Remove legacy assignedToId validation

        if (createVesselDto.masterId) {
          const master = await tx.user.findUnique({
            where: { id: createVesselDto.masterId },
          });
          if (!master) {
            throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
          }
        }

        if (createVesselDto.chiefEngineerId) {
          const chiefEngineer = await tx.user.findUnique({
            where: { id: createVesselDto.chiefEngineerId },
          });
          if (!chiefEngineer) {
            throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
          }
        }

        if (createVesselDto.fleetId) {
          const fleet = await tx.fleet.findUnique({
            where: { id: createVesselDto.fleetId },
          });
          if (!fleet) {
            throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
          }
        }

        const existingVessel = await tx.vessel.findFirst({
          where: { imoNumber: createVesselDto.imoNumber },
        });
        if (existingVessel) {
          throw new HttpException(vesselAlreadyExists, HttpStatus.BAD_REQUEST);
        }

        let finalVesselCode = createVesselDto.vesselCode;
        if (!finalVesselCode) {
          finalVesselCode = createVesselDto.vesselName
            .replace(/[^a-zA-Z0-9]/g, '')
            .substring(0, 4)
            .toUpperCase();
          if (finalVesselCode.length < 4) {
            finalVesselCode = finalVesselCode.padEnd(4, 'X');
          }
        } else {
          finalVesselCode = finalVesselCode.toUpperCase();
        }

        const { assignedToId, ...createData } = createVesselDto;
        const newVessel = await tx.vessel.create({
          data: {
            ...createData,
            vesselCode: finalVesselCode,
            status: VesselStatus.ACTIVE,
          },
        });

        let fleetManagerId = null;
        if (newVessel.fleetId) {
          const currentAssignment = await tx.vesselAssignment.findFirst({
            where: {
              fleetId: newVessel.fleetId,
              isDeleted: false,
              status: 'ACTIVE',
              fleetManagerId: { not: null },
            },
            select: { fleetManagerId: true },
          });
          fleetManagerId = currentAssignment?.fleetManagerId || null;
        }

        await tx.vesselAssignment.create({
          data: {
            vesselId: newVessel.id,
            type: newVessel.vesselType,
            companyId: newVessel.companyId,
            fleetId: newVessel.fleetId,
            fleetManagerId,
            techSupId: createVesselDto.assignedToId || null,
            masterId: createVesselDto.masterId || null,
            chiefEngineerId: createVesselDto.chiefEngineerId || null,
            status: 'ACTIVE',
            responsibility: 'INCOMPLETE',
          },
        });

        return response(
          HttpStatus.CREATED,
          vesselCreatedSuccessfully,
          newVessel,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async createFromCsv(user: RlsUserContext, file: any, companyId: string) {
    try {
      if (!file) {
        return errorResponse(400, pleaseProvideRequireFields);
      }

      const rows = await this.parseCSV(file.buffer);
      const success = [];
      const failed = [];

      for (const row of rows) {
        try {
          const dto = this.mapRowToDto(row);
          dto.companyId = companyId;

          // Resolve fleet name → fleetId
          const fleetName = row['Fleet'];
          if (fleetName) {
            const fleet = await this.prisma.fleet.findFirst({
              where: {
                name: { equals: String(fleetName), mode: 'insensitive' },
                companyId,
              },
            });
            if (fleet) {
              dto.fleetId = fleet.id;
            } else {
              throw new Error(`Fleet '${fleetName}' not found`);
            }
          }
          const errors = await validate(dto);
          if (errors.length > 0) {
            const msg = errors
              .map((e) => Object.values(e.constraints || {}).join(', '))
              .join('; ');
            failed.push({ row, reason: msg });
            continue;
          }

          const vessel = await this.prisma.withRLS(user, async (tx) => {
            const company = await tx.company.findUnique({
              where: { id: companyId },
            });
            if (!company) {
              throw new HttpException(
                companyNotFoundWithId,
                HttpStatus.BAD_REQUEST,
              );
            }

            const exists = await tx.vessel.findFirst({
              where: { imoNumber: dto.imoNumber },
            });
            if (exists) {
              throw new HttpException(
                vesselAlreadyExists,
                HttpStatus.BAD_REQUEST,
              );
            }

            // Safe Serialization to plain object to avoid Class instance Spread issues with Prisma
            const plainDto = JSON.parse(JSON.stringify(dto));
            const { status, isAssigned, ...dataPayload } = plainDto;

            let vesselStatus: VesselStatus = VesselStatus.ACTIVE;
            if (status && status.toUpperCase() === 'INACTIVE') {
              vesselStatus = VesselStatus.INACTIVE;
            }

            const isAssignedBool =
              typeof dto.isAssigned === 'string'
                ? (dto.isAssigned as string).toLowerCase() === 'true'
                : Boolean(dto.isAssigned);

            const newVessel = await tx.vessel.create({
              data: {
                ...dataPayload,
                status: vesselStatus,
                isAssigned: isAssignedBool,
              } as any,
            });

            let fleetManagerId = null;
            if (newVessel.fleetId) {
              const currentAssignment = await tx.vesselAssignment.findFirst({
                where: {
                  fleetId: newVessel.fleetId,
                  isDeleted: false,
                  status: 'ACTIVE',
                  fleetManagerId: { not: null },
                },
                select: { fleetManagerId: true },
              });
              fleetManagerId = currentAssignment?.fleetManagerId || null;
            }

            await tx.vesselAssignment.create({
              data: {
                vesselId: newVessel.id,
                type: newVessel.vesselType,
                companyId: newVessel.companyId,
                fleetId: newVessel.fleetId,
                fleetManagerId,
                techSupId: dto.assignedToId || null,
                masterId: dto.masterId || null,
                chiefEngineerId: dto.chiefEngineerId || null,
                status: 'ACTIVE',
                responsibility: 'INCOMPLETE',
              },
            });

            return newVessel;
          });

          success.push(vessel);
        } catch (err) {
          failed.push({ row, reason: err.message });
        }
      }

      return response(201, vesselCreatedSuccessfully, {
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
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: null });
    return jsonData;
  }

  // Mapping for CSV Headers -> DTO Properties (aligned to Template for Vessel Data Entry)
  private readonly CSV_HEADER_MAPPING = {
    'Vessel Name': 'vesselName',
    'Vessel Code (4-5 letters)': 'vesselCode',
    'IMO Number': 'imoNumber',
    'Vessel Type': 'vesselType',
    'Vessel Category': 'vesselCatagory',
    Flag: 'vesselFlag',
    'Local Mobile Number': 'localMobileNumber',
    'Satellite Phone Number': 'satellitePhoneNumber',
    'Report Start Date': 'reportStatDate',
    'Year of Build': 'yearOfBuild',
    'Classification Society': 'vesselClassificationSociety',
    'Gross Register Tonnage (Tons)': 'grossRegisterTonnage',
    'Net Register Tonnage (Tons)': 'netRegisterTonnage',
    'Deadweight (Tons)': 'deadWeight',
    'Length Overall (meters)': 'lengthOverall',
    'Length BP (meters)': 'lengthBetweenPerpendiculars',
    'Depth Moulded (meters)': 'depthMoulded',
    'Breadth Moulded (meters)': 'breadthMoulded',
    'Summer Draft (meters)': 'summerDraft',
    Status: 'status',
  };

  private normalizeSubCategory(value: string): string {
    const map: Record<string, string> = {
      'NON DP': 'NON_DP',
      'DP-1': 'DP_1',
      'DP-2': 'DP_2',
      'DP-3': 'DP_3',
      'SELF PROPELLED': 'SELF_PROPELLED',
      'NON SELF PROPELLED': 'NON_SELF_PROPELLED',
      'SELF PROPELLED WITH DP': 'SELF_PROPELLED',
      OTHER: 'OTHER',
      ACCOMMODATION: 'OTHER',
    };
    const key = value.toUpperCase().trim();
    return map[key] ?? key.replace(/-/g, '_').replace(/\s+/g, '_');
  }

  mapRowToDto(row: any): CreateVesselDto {
    const dtoObj: any = {};

    // Iterate over the mapping to extract values from the row using space-tolerant matching
    for (const [csvHeader, dtoKey] of Object.entries(this.CSV_HEADER_MAPPING)) {
      // Find key in row that matches csvHeader regardless of leading/trailing spaces
      const rowKey = Object.keys(row).find(
        (k) => k.trim().toLowerCase() === csvHeader.trim().toLowerCase(),
      );
      let value = rowKey ? row[rowKey] : undefined;

      if (value === undefined) {
        value = row[dtoKey];
      }

      if (value !== undefined) {
        // Trim string values to safeguard against spreadsheet space typos
        dtoObj[dtoKey] = typeof value === 'string' ? value.trim() : value;
      }
    }

    if (dtoObj.imoNumber) dtoObj.imoNumber = Number(dtoObj.imoNumber);
    if (dtoObj.yearOfBuild) dtoObj.yearOfBuild = Number(dtoObj.yearOfBuild);
    if (dtoObj.grossRegisterTonnage)
      dtoObj.grossRegisterTonnage = Number(dtoObj.grossRegisterTonnage);
    if (dtoObj.netRegisterTonnage)
      dtoObj.netRegisterTonnage = Number(dtoObj.netRegisterTonnage);
    if (dtoObj.deadWeight) dtoObj.deadWeight = Number(dtoObj.deadWeight);
    if (dtoObj.lengthOverall)
      dtoObj.lengthOverall = Number(dtoObj.lengthOverall);
    if (dtoObj.lengthBetweenPerpendiculars)
      dtoObj.lengthBetweenPerpendiculars = Number(
        dtoObj.lengthBetweenPerpendiculars,
      );
    if (dtoObj.depthMoulded) dtoObj.depthMoulded = Number(dtoObj.depthMoulded);
    if (dtoObj.breadthMoulded)
      dtoObj.breadthMoulded = Number(dtoObj.breadthMoulded);
    if (dtoObj.summerDraft) dtoObj.summerDraft = Number(dtoObj.summerDraft);

    // Handle sub-category from the two template columns (OSV DP Category / JUB Sub-type)
    // These take priority over the legacy 'Vessel Subcategory' column
    const osvDpCategory = row['OSV DP Category'];
    const jubSubType = row['JUB Sub-type'];
    const jubType = row['JUB Type'];
    const subCatRaw = osvDpCategory || jubSubType || jubType;
    if (subCatRaw) {
      dtoObj.vesselSubCatagory = this.normalizeSubCategory(subCatRaw);
    }

    // Fix Date validation failure for Excel-serialized dates (numbers)
    if (dtoObj.reportStatDate && typeof dtoObj.reportStatDate === 'number') {
      try {
        const date = new Date((dtoObj.reportStatDate - 25569) * 86400 * 1000);
        dtoObj.reportStatDate = date.toISOString();
      } catch (e) {
        dtoObj.reportStatDate = String(dtoObj.reportStatDate);
      }
    } else if (dtoObj.reportStatDate) {
      dtoObj.reportStatDate = String(dtoObj.reportStatDate);
    }

    // Convert isAssigned to boolean if it's a string
    if (dtoObj.isAssigned !== undefined) {
      if (typeof dtoObj.isAssigned === 'string') {
        dtoObj.isAssigned = dtoObj.isAssigned.toLowerCase() === 'true';
      } else {
        dtoObj.isAssigned = Boolean(dtoObj.isAssigned);
      }
    }

    if (!dtoObj.status) dtoObj.status = 'ACTIVE';

    Object.keys(dtoObj).forEach((key) => {
      if (
        dtoObj[key] === '' ||
        dtoObj[key] === null ||
        dtoObj[key] === undefined
      ) {
        delete dtoObj[key];
      }
    });

    return plainToInstance(CreateVesselDto, dtoObj);
  }

  // ----------------------------------------------
  // EXPORT VESSELS (Excel)
  // ----------------------------------------------
  async exportToExcel(
    user: RlsUserContext,
    companyId: string,
  ): Promise<Buffer> {
    const vessels = await this.prisma.withRLS(user, async (tx) => {
      const company = await tx.company.findUnique({ where: { id: companyId } });
      if (!company) {
        throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      return tx.vessel.findMany({
        where: { companyId, isDeleted: false },
        include: { fleet: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
    });

    const headers = [
      'Vessel Name',
      'Vessel Code',
      'IMO Number',
      'Vessel Type',
      'Vessel Category',
      'Vessel Subcategory',
      'Flag',
      'Year of Build',
      'Classification Society',
      'Gross Register Tonnage',
      'Net Register Tonnage',
      'Deadweight',
      'Length Overall (m)',
      'Length BP (m)',
      'Depth Moulded (m)',
      'Breadth Moulded (m)',
      'Summer Draft (m)',
      'Local Mobile Number',
      'Satellite Phone Number',
      'Fleet',
      'Status',
      'Created At',
    ];

    const rows = vessels.map((v) => [
      v.vesselName,
      v.vesselCode || '',
      v.imoNumber ? v.imoNumber.toString() : '',
      v.vesselType || '',
      v.vesselCatagory || '',
      v.vesselSubCatagory || '',
      v.vesselFlag || '',
      v.yearOfBuild || '',
      v.vesselClassificationSociety || '',
      v.grossRegisterTonnage || '',
      v.netRegisterTonnage || '',
      v.deadWeight || '',
      v.lengthOverall || '',
      v.lengthBetweenPerpendiculars || '',
      v.depthMoulded || '',
      v.breadthMoulded || '',
      v.summerDraft || '',
      v.localMobileNumber || '',
      v.satellitePhoneNumber || '',
      v.fleet?.name || '',
      v.status,
      new Date(v.createdAt).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    ]);

    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Vessels');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  async findAll(
    user: RlsUserContext,
    companyId: string,
    page = 1,
    limit = 10,
    search = '',
    fleetId?: string,
    sortByName: 'asc' | 'desc' = 'asc',
  ) {
    try {
      return await this.prisma.withRLS(user, async (tx) => {
        const company = await tx.company.findUnique({
          where: { id: companyId },
        });
        if (!company) {
          throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
        }

        const where: any = {
          OR: [{ vesselName: { contains: search, mode: 'insensitive' } }],
          companyId,
        };

        if (fleetId) {
          where.fleetId = fleetId;
        }

        const [vessels, total] = await Promise.all([
          tx.vessel.findMany({
            skip: (page - 1) * limit,
            take: limit,
            where,
            orderBy: { vesselName: sortByName },
            include: {
              assignments: {
                where: { isDeleted: false, status: 'ACTIVE' },
                include: {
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
                },
              },
            },
          }),
          tx.vessel.count({ where }),
        ]);

        const mappedVessels = vessels.map((v: any) => {
          const activeAssignment = v.assignments?.[0] || null;
          const { assignments, ...rest } = v;
          return {
            ...rest,
            fleet: activeAssignment?.fleet || null,
            assignedTo: activeAssignment?.techSup || null,
            techSup: activeAssignment?.techSup || null,
            marineSup: activeAssignment?.marineSup || null,
            hseSup: activeAssignment?.hseSup || null,
            dpa: activeAssignment?.dpa || null,
            staff: activeAssignment?.staff || null,
            master: activeAssignment?.master || null,
            chiefEngineer: activeAssignment?.chiefEngineer || null,
            secondEngineer: activeAssignment?.secondEngineer || null,
            chiefOfficer: activeAssignment?.chiefOfficer || null,
            eto: activeAssignment?.eto || null,
            fleetManager: activeAssignment?.fleetManager || null,
          };
        });

        return response(HttpStatus.OK, vesselfoundSuccessfully, {
          vessels: mappedVessels,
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

  async findAssignedToUser(
    user: RlsUserContext,
    userId: string,
    companyId: string,
    page = 1,
    limit = 10,
    search = '',
    sortByName: 'asc' | 'desc' = 'asc',
  ) {
    try {
      if (!userId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const company = await tx.company.findUnique({
          where: { id: companyId },
        });
        if (!company) {
          throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
        }

        const assignedUser = await tx.user.findUnique({
          where: { id: userId },
          include: { role: true },
        });
        if (!assignedUser) {
          throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
        }

        const roleName = assignedUser.role?.name;
        const where: any = {
          companyId,
          isDeleted: false,
          status: 'ACTIVE',
          vessel: {
            isDeleted: false,
            vesselName: { contains: search, mode: 'insensitive' },
          },
        };

        if (roleName === ROLES.FLEET_MANAGER) {
          where.fleetManagerId = userId;
        } else if (
          isSuperintendentOrDpa(roleName) ||
          roleName === ROLES.VESSEL_STAFF
        ) {
          where.OR = [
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
          ];
        }

        const [assignments, total] = await Promise.all([
          tx.vesselAssignment.findMany({
            skip: (page - 1) * limit,
            take: limit,
            where,
            orderBy: {
              vessel: {
                vesselName: sortByName,
              },
            },
            include: {
              vessel: {
                include: {
                  fleet: true,
                },
              },
              fleet: true,
              techSup: {
                select: {
                  id: true,
                  name: true,
                  role: { select: { id: true, name: true } },
                },
              },
              master: {
                select: {
                  id: true,
                  name: true,
                  role: { select: { id: true, name: true } },
                },
              },
              chiefEngineer: {
                select: {
                  id: true,
                  name: true,
                  role: { select: { id: true, name: true } },
                },
              },
              secondEngineer: {
                select: {
                  id: true,
                  name: true,
                  role: { select: { id: true, name: true } },
                },
              },
              chiefOfficer: {
                select: {
                  id: true,
                  name: true,
                  role: { select: { id: true, name: true } },
                },
              },
              eto: {
                select: {
                  id: true,
                  name: true,
                  role: { select: { id: true, name: true } },
                },
              },
            },
          }),
          tx.vesselAssignment.count({ where }),
        ]);

        const mappedVessels = assignments.map((a: any) => {
          const v = a.vessel;
          return {
            ...v,
            fleet: a.fleet || v?.fleet || null,
            assignedTo: a.techSup || null,
            master: a.master || null,
            chiefEngineer: a.chiefEngineer || null,
            secondEngineer: a.secondEngineer || null,
            chiefOfficer: a.chiefOfficer || null,
            eto: a.eto || null,
            assignmentId: a.id,
            responsibility: a.responsibility,
            effectiveFrom: a.effectiveFrom,
            notes: a.notes,
          };
        });

        return response(HttpStatus.OK, vesselfoundSuccessfully, {
          vessels: mappedVessels,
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

  async findOne(user: RlsUserContext, id: string, companyId?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const where: any = { id };
        if (companyId) {
          where.companyId = companyId;
        }

        const vessel = await tx.vessel.findFirst({
          where,
          include: {
            assignments: {
              where: { isDeleted: false, status: 'ACTIVE' },
              include: {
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
              },
            },
          },
        });
        if (!vessel) {
          throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
        }

        const activeAssignment = (vessel as any).assignments?.[0] || null;
        const { assignments, ...rest } = vessel as any;
        const mappedVessel = {
          ...rest,
          fleet: activeAssignment?.fleet || null,
          assignedTo: activeAssignment?.techSup || null,
          techSup: activeAssignment?.techSup || null,
          marineSup: activeAssignment?.marineSup || null,
          hseSup: activeAssignment?.hseSup || null,
          dpa: activeAssignment?.dpa || null,
          staff: activeAssignment?.staff || null,
          master: activeAssignment?.master || null,
          chiefEngineer: activeAssignment?.chiefEngineer || null,
          secondEngineer: activeAssignment?.secondEngineer || null,
          chiefOfficer: activeAssignment?.chiefOfficer || null,
          eto: activeAssignment?.eto || null,
          fleetManager: activeAssignment?.fleetManager || null,
        };

        return response(HttpStatus.OK, vesselfoundSuccessfully, mappedVessel);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async getVesselStats(user: RlsUserContext, companyId: string, role?: any, userId?: string, vesselId?: string) {
    try {
      const { defects } = await this.prisma.withRLS(user, async (tx) => {
        const rawRole = typeof role === 'string' ? role : role?.name;
        const roleName = rawRole?.toLowerCase()?.trim();

        let vesselWhereClause: any = { companyId, isDeleted: false };

        if (roleName === ROLES.FLEET_MANAGER) {
          const assignments = await tx.vesselAssignment.findMany({
            where: {
              fleetManagerId: userId,
              isDeleted: false,
              status: 'ACTIVE',
            },
            select: { vesselId: true },
          });
          const vesselIds = assignments.map((a) => a.vesselId);
          vesselWhereClause.id = { in: vesselIds };
        } else if (isSuperintendentOrDpa(roleName) || roleName === ROLES.VESSEL_STAFF) {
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
          const userVesselIds = assignments.map((a) => a.vesselId);
          if (userVesselIds.length > 0) {
            vesselWhereClause.id = { in: userVesselIds };
          }
        } else {
          // Other roles: vessel ID is required
          if (!vesselId) {
            throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
          }
          vesselWhereClause.id = vesselId;
        }

        // If vesselId is explicitly passed, narrow down further
        if (vesselId && !vesselWhereClause.id) {
          vesselWhereClause.id = vesselId;
        } else if (vesselId && vesselWhereClause.id?.in) {
          // Ensure the passed vesselId is within allowed list
          if (!vesselWhereClause.id.in.includes(vesselId)) {
            throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
          }
          vesselWhereClause.id = vesselId;
        }

        const vessels = await tx.vessel.findMany({
          where: vesselWhereClause,
          select: { id: true },
        });

        if (vessels.length === 0) {
          throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
        }

        const vesselIds = vessels.map((v) => v.id);

        const defects = await tx.defect.findMany({
          where: {
            vesselId: { in: vesselIds },
            companyId,
            isDeleted: false,
          },
          select: {
            status: true,
            severity: true,
            createdAt: true,
            targetCloseDate: true,
            actualCloseDate: true,
            rootCauseAnalysis: true,
          },
        });

        return { defects };
      });

      const totalDefects = defects.length;
      const closedDefects = defects.filter(
        (d) => d.status === DefectStatus.CLOSED,
      ).length;
      const openDefects = totalDefects - closedDefects;
      const openDefectsPercentage =
        totalDefects > 0
          ? ((openDefects / totalDefects) * 100).toFixed(2) + '%'
          : '0%';

      const criticalDefects = defects.filter(
        (d) => d.severity === DefectSeverity.CRITICAL,
      ).length;

      const now = new Date();
      const overdueDefects = defects.filter(
        (d) =>
          d.status !== DefectStatus.CLOSED &&
          d.targetCloseDate &&
          new Date(d.targetCloseDate) < now,
      ).length;

      const closedDefectsList = defects.filter(
        (d) =>
          d.status === DefectStatus.CLOSED && d.actualCloseDate && d.createdAt,
      );
      const totalCloseTime = closedDefectsList.reduce((sum, d) => {
        const closed = new Date(d.actualCloseDate).getTime();
        const created = new Date(d.createdAt).getTime();
        return sum + (closed - created);
      }, 0);
      const avgCloseTimeMs =
        closedDefectsList.length > 0
          ? totalCloseTime / closedDefectsList.length
          : 0;
      const avgCloseTimeDays = (avgCloseTimeMs / (1000 * 60 * 60 * 24)).toFixed(
        1,
      );

      const rcaActive = defects.filter(
        (d) =>
          d.rootCauseAnalysis &&
          d.rootCauseAnalysis.trim().length > 0 &&
          d.status !== DefectStatus.CLOSED,
      ).length;

      const resolutionRate =
        totalDefects > 0
          ? ((closedDefects / totalDefects) * 100).toFixed(2) + '%'
          : '0%';

      const stats: VesselStatsDto = {
        totalDefects: totalDefects.toLocaleString(),
        openDefects: openDefects.toLocaleString(),
        closedDefects: closedDefects.toLocaleString(),
        openDefectsPercentage,
        criticalDefects: criticalDefects.toLocaleString(),
        overdueDefects: overdueDefects.toLocaleString(),
        avgCloseTime: avgCloseTimeDays,
        rcaActive: rcaActive.toLocaleString(),
        resolutionRate,
      };

      return response(
        HttpStatus.OK,
        vesselStatsRetrievedSuccessfully,
        stats,
      );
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
    companyId: string,
    updateVesselDto: UpdateVesselDto,
  ) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      if (!updateVesselDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const where: any = { id };
        if (companyId) {
          where.companyId = companyId;
        }

        const vessel = await tx.vessel.findFirst({ where });
        if (!vessel) {
          throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
        }

        // Remove legacy assignedToId validation

        if (updateVesselDto.masterId) {
          const master = await tx.user.findUnique({
            where: { id: updateVesselDto.masterId },
          });
          if (!master) {
            throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
          }
        }

        if (updateVesselDto.chiefEngineerId) {
          const chiefEngineer = await tx.user.findUnique({
            where: { id: updateVesselDto.chiefEngineerId },
          });
          if (!chiefEngineer) {
            throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
          }
        }

        if (updateVesselDto.fleetId) {
          const fleet = await tx.fleet.findUnique({
            where: { id: updateVesselDto.fleetId },
          });
          if (!fleet) {
            throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
          }
        }

        const { companyId: _companyId, assignedToId, masterId, chiefEngineerId, ...rest } = updateVesselDto;
        const vesselUpdateData: any = { ...rest };

        if (updateVesselDto.vesselCode) {
          vesselUpdateData.vesselCode =
            updateVesselDto.vesselCode.toUpperCase();
        }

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

        const updatedVessel = await tx.vessel.update({
          where: { id },
          data: vesselUpdateData,
        });

        const assignmentUpdateData: any = {};
        if (updateVesselDto.fleetId !== undefined) {
          assignmentUpdateData.fleetId = updateVesselDto.fleetId;
          
          let fleetManagerId = null;
          if (updateVesselDto.fleetId) {
            const currentAssignment = await tx.vesselAssignment.findFirst({
              where: {
                fleetId: updateVesselDto.fleetId,
                isDeleted: false,
                status: 'ACTIVE',
                fleetManagerId: { not: null },
              },
              select: { fleetManagerId: true },
            });
            fleetManagerId = currentAssignment?.fleetManagerId || null;
          }
          assignmentUpdateData.fleetManagerId = fleetManagerId;
        }

        if (updateVesselDto.assignedToId !== undefined) {
          assignmentUpdateData.techSupId = updateVesselDto.assignedToId;
        }
        if (updateVesselDto.masterId !== undefined) {
          assignmentUpdateData.masterId = updateVesselDto.masterId;
        }
        if (updateVesselDto.chiefEngineerId !== undefined) {
          assignmentUpdateData.chiefEngineerId = updateVesselDto.chiefEngineerId;
        }

        if (Object.keys(assignmentUpdateData).length > 0) {
          const existingAssignment = await tx.vesselAssignment.findFirst({
            where: { vesselId: id, isDeleted: false },
          });

          if (existingAssignment) {
            const finalTechSup = assignmentUpdateData.techSupId !== undefined ? assignmentUpdateData.techSupId : existingAssignment.techSupId;
            const finalMarineSup = existingAssignment.marineSupId;
            const finalHseSup = existingAssignment.hseSupId;
            const finalDpa = existingAssignment.dpaId;
            const isComplete = !!(finalTechSup && finalMarineSup && finalHseSup && finalDpa);
            assignmentUpdateData.responsibility = isComplete ? 'COMPLETED' : 'INCOMPLETE';

            await tx.vesselAssignment.update({
              where: { id: existingAssignment.id },
              data: assignmentUpdateData,
            });
          } else {
            await tx.vesselAssignment.create({
              data: {
                vesselId: id,
                companyId: vessel.companyId,
                status: 'ACTIVE',
                responsibility: 'INCOMPLETE',
                ...assignmentUpdateData,
              },
            });
          }
        }

        return response(
          HttpStatus.OK,
          vesselUpdatedSuccessfully,
          updatedVessel,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async delete(user: RlsUserContext, id: string, role?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const vessel = await tx.vessel.findUnique({ where: { id } });
        if (!vessel) {
          throw new HttpException(vesselNotFound, HttpStatus.BAD_REQUEST);
        }

        let deletedVessel;
        if (role === ROLES.SUPER_ADMIN) {
          deletedVessel = await tx.vessel.delete({ where: { id } });
        } else {
          deletedVessel = await tx.vessel.update({
            where: { id },
            data: { isDeleted: true },
          });
        }

        return response(
          HttpStatus.OK,
          vesselDeletedSuccessfully,
          deletedVessel,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
