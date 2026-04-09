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
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import { VesselStatus, DefectStatus, DefectSeverity, Prisma } from '@prisma/client';
import * as XLSX from 'xlsx';
import { Readable } from 'stream';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { VesselStatsDto } from './dto/vessel-stats.dto';

@Injectable()
export class VesselService {
  constructor(private readonly prisma: PrismaService) { }

  async create(createVesselDto: CreateVesselDto) {
    try {
      if (!createVesselDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }
      // Check company exists
      const company = await this.prisma.company.findUnique({
        where: { id: createVesselDto.companyId },
      });
      if (!company) {
        throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
      }
      if (createVesselDto.assignedToId) {
        const user = await this.prisma.user.findUnique({
          where: { id: createVesselDto.assignedToId },
        });
        if (!user) {
          throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
        }
      }

      if (createVesselDto.masterId) {
        const master = await this.prisma.user.findUnique({
          where: { id: createVesselDto.masterId },
        });
        if (!master) {
          throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
        }
      }

      if (createVesselDto.chiefEngineerId) {
        const chiefEngineer = await this.prisma.user.findUnique({
          where: { id: createVesselDto.chiefEngineerId },
        });
        if (!chiefEngineer) {
          throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
        }
      }

      if (createVesselDto.fleetId) {
        const fleet = await this.prisma.fleet.findUnique({
          where: { id: createVesselDto.fleetId },
        });
        if (!fleet) {
          throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
        }
      }
      // Check if vessel exists by IMO
      const existingVessel = await this.prisma.vessel.findFirst({
        where: { imoNumber: createVesselDto.imoNumber },
      });
      if (existingVessel) {
        throw new HttpException(vesselAlreadyExists, HttpStatus.BAD_REQUEST);
      }

      // Handle vesselCode
      let finalVesselCode = createVesselDto.vesselCode;
      if (!finalVesselCode) {
        // Generate from name: First 4 alphanumeric chars, uppercase
        finalVesselCode = createVesselDto.vesselName.replace(/[^a-zA-Z0-9]/g, '').substring(0, 4).toUpperCase();
        if (finalVesselCode.length < 4) {
          finalVesselCode = finalVesselCode.padEnd(4, 'X');
        }
      } else {
        finalVesselCode = finalVesselCode.toUpperCase();
      }

      const newVessel = await this.prisma.vessel.create({
        data: {
          ...createVesselDto,
          vesselCode: finalVesselCode,
          status: VesselStatus.ACTIVE,
        },
      });

      return response(HttpStatus.CREATED, vesselCreatedSuccessfully, newVessel);
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }


  async createFromCsv(file: any, companyId: string) {
    try {
      if (!file) {
        return errorResponse(400, pleaseProvideRequireFields);
      }

      // Validate company exists
      const company = await this.prisma.company.findUnique({
        where: { id: companyId },
      });

      if (!company) {
        return errorResponse(400, companyNotFoundWithId);
      }

      const rows = await this.parseCSV(file.buffer);
      const success = [];
      const failed = [];

      for (const row of rows) {
        try {
          // Map row → DTO (without companyId)
          const dto = this.mapRowToDto(row);
          dto.companyId = companyId;

          // Resolve fleet name → fleetId
          const fleetName = row['Fleet'];
          if (fleetName) {
            const fleet = await this.prisma.fleet.findFirst({
              where: { name: { equals: String(fleetName), mode: 'insensitive' }, companyId },
            });
            if (fleet) {
              dto.fleetId = fleet.id;
            } else {
              throw new Error(`Fleet '${fleetName}' not found`);
            }
          }
          // Validate DTO
          const errors = await validate(dto);
          if (errors.length > 0) {
            const msg = errors
              .map((e) => Object.values(e.constraints || {}).join(', '))
              .join('; ');

            failed.push({ row, reason: msg });
            continue;
          }

          // Check IMO uniqueness
          const exists = await this.prisma.vessel.findFirst({
            where: { imoNumber: dto.imoNumber },
          });
          if (exists) {
            failed.push({ row, reason: vesselAlreadyExists });
            continue;
          }

          // Safe Serialization to plain object to avoid Class instance Spread issues with Prisma
          const plainDto = JSON.parse(JSON.stringify(dto));
          const { status, isAssigned, ...dataPayload } = plainDto;

          // Enum
          let vesselStatus: VesselStatus = VesselStatus.ACTIVE;
          if (status && String(status).toUpperCase() === 'INACTIVE') {
            vesselStatus = VesselStatus.INACTIVE;
          }

          // Convert isAssigned to boolean (it's already handled in mapRowToDto now, but keeping a failsafe)
          const isAssignedBool = typeof dto.isAssigned === 'string'
            ? (dto.isAssigned as string).toLowerCase() === 'true'
            : Boolean(dto.isAssigned);

          // Create vessel (companyId comes from query)
          const vessel = await this.prisma.vessel.create({
            data: {
              ...dataPayload,
              status: vesselStatus,
              isAssigned: isAssignedBool,
            } as any,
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
    // Use defval: null to get null for empty cells if needed, or just let it be undefined.
    // The previous implementation utilized stream piping which handles things row by row.
    // sheet_to_json is suitable for small to medium files (which is likely the case here).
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
    'Flag': 'vesselFlag',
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
    'Status': 'status',
  };

  private normalizeSubCategory(value: string): string {
    const map: Record<string, string> = {
      'NON DP': 'NON_DP',
      'DP-1': 'DP_1',
      'DP-2': 'DP_2',
      'DP-3': 'DP_3',
      'SELF PROPELLED': 'SLEF_PROPELLED',
      'NON SELF PROPELLED': 'NON_SELF_PROPELLED',
      'SELF PROPELLED WITH DP': 'SLEF_PROPELLED',
      'OTHER': 'OTHER',
      'ACCOMMODATION': 'OTHER',
    };
    const key = value.toUpperCase().trim();
    return map[key] ?? key.replace(/-/g, '_').replace(/\s+/g, '_');
  }

  mapRowToDto(row: any): CreateVesselDto {
    const dtoObj: any = {};

    // Iterate over the mapping to extract values from the row using space-tolerant matching
    for (const [csvHeader, dtoKey] of Object.entries(this.CSV_HEADER_MAPPING)) {
      // Find key in row that matches csvHeader regardless of leading/trailing spaces
      const rowKey = Object.keys(row).find(k => k.trim().toLowerCase() === csvHeader.trim().toLowerCase());
      let value = rowKey ? row[rowKey] : undefined;

      // If not found, fall back to the DTO key (legacy support)
      if (value === undefined) {
        value = row[dtoKey];
      }

      if (value !== undefined) {
        // Trim string values to safeguard against spreadsheet space typos
        dtoObj[dtoKey] = typeof value === 'string' ? value.trim() : value;
      }
    }

    // Manual type conversion for specific fields if they are strings
    if (dtoObj.imoNumber) dtoObj.imoNumber = Number(dtoObj.imoNumber);
    if (dtoObj.yearOfBuild) dtoObj.yearOfBuild = Number(dtoObj.yearOfBuild);
    if (dtoObj.grossRegisterTonnage) dtoObj.grossRegisterTonnage = Number(dtoObj.grossRegisterTonnage);
    if (dtoObj.netRegisterTonnage) dtoObj.netRegisterTonnage = Number(dtoObj.netRegisterTonnage);
    if (dtoObj.deadWeight) dtoObj.deadWeight = Number(dtoObj.deadWeight);
    if (dtoObj.lengthOverall) dtoObj.lengthOverall = Number(dtoObj.lengthOverall);
    if (dtoObj.lengthBetweenPerpendiculars) dtoObj.lengthBetweenPerpendiculars = Number(dtoObj.lengthBetweenPerpendiculars);
    if (dtoObj.depthMoulded) dtoObj.depthMoulded = Number(dtoObj.depthMoulded);
    if (dtoObj.breadthMoulded) dtoObj.breadthMoulded = Number(dtoObj.breadthMoulded);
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

    // Status default
    if (!dtoObj.status) dtoObj.status = 'ACTIVE';

    // Clean up empty strings and nulls so @IsOptional() fields are skipped correctly
    Object.keys(dtoObj).forEach((key) => {
      if (dtoObj[key] === '' || dtoObj[key] === null || dtoObj[key] === undefined) {
        delete dtoObj[key];
      }
    });

    // Transform plain object into CreateVesselDto instance for validation
    return plainToInstance(CreateVesselDto, dtoObj);
  }

  // ----------------------------------------------
  // EXPORT VESSELS (Excel)
  // ----------------------------------------------
  async exportToExcel(companyId: string): Promise<Buffer> {
    const company = await this.prisma.company.findUnique({ where: { id: companyId } });
    if (!company) {
      throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
    }

    const vessels = await this.prisma.vessel.findMany({
      where: { companyId, isDeleted: false },
      include: { fleet: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });

    const headers = [
      'Vessel Name', 'Vessel Code', 'IMO Number', 'Vessel Type',
      'Vessel Category', 'Vessel Subcategory', 'Flag',
      'Year of Build', 'Classification Society',
      'Gross Register Tonnage', 'Net Register Tonnage', 'Deadweight',
      'Length Overall (m)', 'Length BP (m)', 'Depth Moulded (m)',
      'Breadth Moulded (m)', 'Summer Draft (m)',
      'Local Mobile Number', 'Satellite Phone Number',
      'Fleet', 'Status', 'Created At',
    ];

    const rows = vessels.map(v => [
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
      new Date(v.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    ]);

    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Vessels');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  async findAll(companyId: string, page = 1, limit = 10, search = '', fleetId?: string, sortByName: 'asc' | 'desc' = 'asc') {
    try {
      // Check company exists
      const company = await this.prisma.company.findUnique({
        where: { id: companyId },
      });
      if (!company) {
        throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      const where: any = {
        OR: [
          { vesselName: { contains: search, mode: 'insensitive' } },
        ],
        companyId,
      };

      if (fleetId) {
        where.fleetId = fleetId;
      }

      const [vessels, total] = await Promise.all([
        this.prisma.vessel.findMany({
          skip: (page - 1) * limit,
          take: limit,
          where,
          orderBy: { vesselName: sortByName },
          include: {
            fleet: true,
            assignedTo: {
              select: {
                id: true,
                name: true,
                role: true,
              },
            },
          },
        }),
        this.prisma.vessel.count({ where }),
      ]);

      return response(HttpStatus.OK, vesselfoundSuccessfully, {
        vessels,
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

  async findAssignedToUser(userId: string, companyId: string, page = 1, limit = 10, search = '', sortByName: 'asc' | 'desc' = 'asc') {
    try {
      if (!userId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      // Check company exists
      const company = await this.prisma.company.findUnique({
        where: { id: companyId },
      });
      if (!company) {
        throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      // Check user exists
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
      });
      if (!user) {
        throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      const where: any = {
        assignedToId: userId,
        OR: [
          { vesselName: { contains: search, mode: 'insensitive' } },
        ],
      };

      where.companyId = companyId;

      const [vessels, total] = await Promise.all([
        this.prisma.vessel.findMany({
          skip: (page - 1) * limit,
          take: limit,
          where,
          orderBy: { vesselName: sortByName },
          include: {
            fleet: true,
            assignedTo: {
              select: {
                id: true,
                name: true,
                role: true,
              },
            },
          },
        }),
        this.prisma.vessel.count({ where }),
      ]);

      return response(HttpStatus.OK, vesselfoundSuccessfully, {
        vessels,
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
      const vessel = await this.prisma.vessel.findFirst({
        where,
        include: {
          fleet: true,
          assignedTo: {
            select: {
              id: true,
              name: true,
              role: true
            },
          },
        }
      });
      if (!vessel) {
        throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
      }
      return response(HttpStatus.OK, vesselfoundSuccessfully, vessel);
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async getVesselStats(companyId: string, id?: string, userId?: string, role?: any) {
    try {
      const rawRole = typeof role === 'string' ? role : role?.name;
      const roleName = rawRole?.toLowerCase()?.trim();
      const adminRoles = ['super-admin', 'super admin', 'system administrator', 'system adminstrator'];

      const isSubAdmin = !roleName || !adminRoles.includes(roleName);

      let allowedVesselIds: string[] = [];
      if (userId && isSubAdmin) {
        const user = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { fleetId: true, vesselIds: true },
        });

        if (user) {
          if (roleName === 'fleet manager') {
            const vessels = await this.prisma.vessel.findMany({
              where: { fleetId: user.fleetId, companyId, isDeleted: false },
              select: { id: true },
            });
            allowedVesselIds = vessels.map(v => v.id);
          } else if (roleName === 'superintendent' || roleName === 'vessel staff') {
            allowedVesselIds = user.vesselIds || [];
          }
        }
      }

      // Final where clause for vessels
      const vesselWhere: Prisma.vesselWhereInput = {
        companyId,
        isDeleted: false,
      };

      if (isSubAdmin && userId) {
        vesselWhere.id = { in: allowedVesselIds };
      }

      if (id) {
        // If a specific ID is provided, it must be within allowedVesselIds if sub-admin
        if (isSubAdmin && userId && !allowedVesselIds.includes(id)) {
          throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
        }
        vesselWhere.id = id;
      }

      // Check if any vessels exist for this filter
      const vessels = await this.prisma.vessel.findMany({
        where: vesselWhere,
        select: { id: true },
      });

      const currentVesselIds = vessels.map(v => v.id);
      if (currentVesselIds.length === 0) {
        if (id) throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
        // If aggregated, return empty stats
        return response(HttpStatus.OK, 'No vessels found for the given filters', {
          totalDefects: "0",
          openDefects: "0",
          closedDefects: "0",
          openDefectsPercentage: '0%',
          criticalDefects: "0",
          overdueDefects: "0",
          avgCloseTime: '0.0',
          rcaActive: "0",
          resolutionRate: '0%',
        });
      }

      const defects = await this.prisma.defect.findMany({
        where: {
          vesselId: { in: currentVesselIds },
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

      const totalDefects = defects.length;
      const closedDefects = defects.filter((d) => d.status === DefectStatus.CLOSED).length;
      const openDefects = totalDefects - closedDefects;
      const openDefectsPercentage = totalDefects > 0
        ? ((openDefects / totalDefects) * 100).toFixed(2) + '%'
        : '0%';

      const criticalDefects = defects.filter((d) => d.severity === DefectSeverity.CRITICAL).length;

      const now = new Date();
      const overdueDefects = defects.filter((d) =>
        d.status !== DefectStatus.CLOSED &&
        d.targetCloseDate &&
        new Date(d.targetCloseDate) < now
      ).length;

      const closedDefectsList = defects.filter((d) => d.status === DefectStatus.CLOSED && d.actualCloseDate && d.createdAt);
      const totalCloseTime = closedDefectsList.reduce((sum, d) => {
        const closed = new Date(d.actualCloseDate).getTime();
        const created = new Date(d.createdAt).getTime();
        return sum + (closed - created);
      }, 0);
      const avgCloseTimeMs = closedDefectsList.length > 0 ? totalCloseTime / closedDefectsList.length : 0;
      const avgCloseTimeDays = (avgCloseTimeMs / (1000 * 60 * 60 * 24)).toFixed(1);

      const rcaActive = defects.filter((d) =>
        d.rootCauseAnalysis &&
        d.rootCauseAnalysis.trim().length > 0 &&
        d.status !== DefectStatus.CLOSED
      ).length;

      const resolutionRate = totalDefects > 0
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

      return response(HttpStatus.OK, 'Vessel stats retrieved successfully', stats);
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async update(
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

      const where: any = { id };
      if (companyId) {
        where.companyId = companyId;
      }

      const vessel = await this.prisma.vessel.findFirst({
        where,
      });
      if (!vessel) {
        throw new HttpException(vesselNotFound, HttpStatus.NOT_FOUND);
      }
      if (updateVesselDto.assignedToId) {
        const user = await this.prisma.user.findUnique({
          where: { id: updateVesselDto.assignedToId },
        });
        if (!user) {
          throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
        }
      }

      if (updateVesselDto.masterId) {
        const master = await this.prisma.user.findUnique({
          where: { id: updateVesselDto.masterId },
        });
        if (!master) {
          throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
        }
      }

      if (updateVesselDto.chiefEngineerId) {
        const chiefEngineer = await this.prisma.user.findUnique({
          where: { id: updateVesselDto.chiefEngineerId },
        });
        if (!chiefEngineer) {
          throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
        }
      }

      if (updateVesselDto.fleetId) {
        const fleet = await this.prisma.fleet.findUnique({
          where: { id: updateVesselDto.fleetId },
        });
        if (!fleet) {
          throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
        }
      }
      const { companyId: _companyId, ...rest } = updateVesselDto;
      let vesselUpdateData: any = { ...rest };

      if (updateVesselDto.vesselCode) {
        vesselUpdateData.vesselCode = updateVesselDto.vesselCode.toUpperCase();
      }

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
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async delete(id: string, role?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      const vessel = await this.prisma.vessel.findUnique({
        where: { id },
      });
      if (!vessel) {
        throw new HttpException(vesselNotFound, HttpStatus.BAD_REQUEST);
      }
      let deletedVessel;
      if (role === 'SUPER-ADMIN') {
        deletedVessel = await this.prisma.vessel.delete({ where: { id } });
      }
      else {
        deletedVessel = await this.prisma.vessel.update({
          where: { id },
          data: { isDeleted: true },
        });
      }

      return response(HttpStatus.OK, vesselDeletedSuccessfully, deletedVessel);
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
