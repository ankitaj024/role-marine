import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateDefectDto } from './dto/create-defect.dto';
import { NotificationService } from '../notification/notification.service';
import { CreateDefectCsvRowDto } from './dto/create-defect-csv.dto';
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
  companyNotFoundWithId,
  vesselNotFoundWithId,
  userNotFoundWithId,
  userNotFoundWithIdAssign,
  fleetNotFound,
  pleaseProvideValidCompanyId,
  onlySuperintendentCanBeAssigned,
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import { DefectStatus, DefectSeverity, Prisma, EquipmentCategory, WorkflowStatus } from '@prisma/client';
import { fileURLToPath } from 'url';
import * as XLSX from 'xlsx';
import { Readable } from 'stream';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RlsUserContext } from '../common/interfaces/rls-user-context.interface';

@Injectable()
export class DefectService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
  ) { }

  // Generate unique defect number — accepts tx so it runs inside withRLS
  private async generateDefectNumber(tx: any, vesselId: string, vesselName: string): Promise<string> {
    const year = new Date().getFullYear();

    const vessel = await tx.vessel.findUnique({
      where: { id: vesselId },
      select: { vesselCode: true }
    });

    let vslCode = vessel?.vesselCode;

    if (!vslCode) {
      vslCode = vesselName.replace(/[^a-zA-Z0-9]/g, '').substring(0, 4).toUpperCase();
      if (vslCode.length < 4) {
        vslCode = vslCode.padEnd(4, 'X');
      }
    }

    const prefix = `DEF-${vslCode}-${year}`;
    const vslIdSuffix = vesselId.slice(-4).toUpperCase();

    const lastDefect = await tx.defect.findFirst({
      where: {
        defectNumber: {
          startsWith: prefix,
        },
      },
      orderBy: {
        defectNumber: 'desc',
      },
      select: { defectNumber: true },
    });

    let sequence = 1;
    if (lastDefect && lastDefect.defectNumber) {
      const parts = lastDefect.defectNumber.split('-');
      // Parts: [DEF, VSLCODE, YEAR, SEQUENCE, SUFFIX]
      if (parts.length >= 4) {
        const lastSeq = parseInt(parts[3], 10);
        if (!isNaN(lastSeq)) {
          sequence = lastSeq + 1;
        }
      }
    }

    const sequenceString = sequence.toString().padStart(4, '0');
    return `${prefix}-${sequenceString}-${vslIdSuffix}`;
  }

  // ----------------------------------------------
  // CREATE DEFECT
  // ----------------------------------------------
  async create(user: RlsUserContext, createDefectDto: CreateDefectDto) {
    try {
      if (!createDefectDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      const { newDefect, assignedToId } = await this.prisma.withRLS(user, async (tx) => {
        const company = await tx.company.findUnique({
          where: { id: createDefectDto.companyId },
        });
        if (!company) {
          throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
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
          throw new HttpException(vesselNotFoundWithId, HttpStatus.NOT_FOUND);
        }

        const createdByUser = await tx.user.findUnique({
          where: { id: createDefectDto.createdById },
        });
        if (!createdByUser) {
          throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
        }

        // Check assignedTo user exists if provided
        if (createDefectDto.assignedToId) {
          const assignedToUser = await this.prisma.user.findUnique({
            where: { id: createDefectDto.assignedToId },
          });
          if (!assignedToUser) {
            throw new HttpException(userNotFoundWithIdAssign, HttpStatus.NOT_FOUND);
          }
        }

        if (createDefectDto.fleetId) {
          const fleet = await tx.fleet.findUnique({
            where: { id: createDefectDto.fleetId },
          });
          if (!fleet) {
            throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
          }
        }

        const defectNumber = await this.generateDefectNumber(tx, vessel.id, vessel.vesselName);

        const newDefect = await tx.defect.create({
          data: {
            ...createDefectDto,
            defectNumber,
            reportedAt: new Date(createDefectDto.reportedAt),
          },
        });

        await tx.defectStatusHistory.create({
          data: {
            defectId: newDefect.id,
            status: newDefect.status,
            changedBy: createDefectDto.createdById,
            companyId: newDefect.companyId,
          },
        });

        return { newDefect, assignedToId: createDefectDto.assignedToId };
      });

      // Notifications OUTSIDE withRLS — writes for other users
      if (assignedToId) {
        await this.notificationService.create({
          userId: assignedToId,
          title: 'Defect Assigned',
          message: `You have been assigned to defect ${newDefect.defectNumber}: ${newDefect.title}`,
          type: 'DEFECT_ASSIGNED',
          metadata: { defectId: newDefect.id, defectNumber: newDefect.defectNumber },
        });
      }

      return response(HttpStatus.CREATED, defectCreatedSuccessfully, newDefect);
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }


  // ----------------------------------------------
  // CSV IMPORT
  // ----------------------------------------------
  async createFromCsv(user: RlsUserContext, file: any, companyId: string) {
    try {
      if (!file) {
        return errorResponse(400, 'Please provide a file');
      }

      const rows = await this.parseCSV(file.buffer);
      const success = [];
      const failed = [];

      for (const row of rows) {
        try {
          const dto = this.mapRowToDto(row);
          dto.companyId = companyId;

          // Resolve IDs before validation
          if (dto.vesselId) {
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dto.vesselId);
            if (!isUuid) {
              const vessel = await this.prisma.vessel.findFirst({
                where: {
                  vesselName: {
                    equals: dto.vesselId,
                    mode: 'insensitive',
                  },
                  companyId,
                  isDeleted: false,
                },
                select: { id: true },
              });
              if (vessel) {
                dto.vesselId = vessel.id;
              } else {
                throw new HttpException(`Vessel not found with name: ${dto.vesselId}`, HttpStatus.BAD_REQUEST);
              }
            }
          }

          if (dto.fleetId) {
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dto.fleetId);
            if (!isUuid) {
              const fleet = await this.prisma.fleet.findFirst({
                where: {
                  name: {
                    equals: dto.fleetId,
                    mode: 'insensitive',
                  },
                  companyId,
                  isDeleted: false,
                },
                select: { id: true },
              });
              if (fleet) {
                dto.fleetId = fleet.id;
              } else {
                throw new HttpException(`Fleet not found with name: ${dto.fleetId}`, HttpStatus.BAD_REQUEST);
              }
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

          const defect = await this.prisma.withRLS(user, async (tx) => {
            // Validate company
            const company = await tx.company.findUnique({ where: { id: companyId } });
            if (!company) {
              throw new HttpException(companyNotFoundWithId, HttpStatus.BAD_REQUEST);
            }

            // Validate vessel
            const vessel = await tx.vessel.findUnique({
              where: { id: dto.vesselId },
              select: { id: true, vesselName: true },
            });
            if (!vessel) {
              throw new HttpException(`Vessel not found with ID or name: ${row['Vessel Name'] || row['Vessel Name '] || dto.vesselId}`, HttpStatus.BAD_REQUEST);
            }

            if (dto.fleetId) {
              const fleet = await tx.fleet.findFirst({
                where: { id: dto.fleetId, companyId },
              });
              if (!fleet) {
                throw new HttpException(`Fleet not found with ID or name: ${row['Fleet Name'] || dto.fleetId}`, HttpStatus.BAD_REQUEST);
              }
            }

            // Auto-populate vesselName if missing
            const finalVesselName = dto.vesselName || vessel.vesselName;

            const existingDefect = await tx.defect.findFirst({
              where: {
                title: dto.title,
                reportedAt: dto.reportedAt ? new Date(dto.reportedAt) : undefined,
              },
            });

            if (existingDefect) {
              throw new HttpException(
                `Defect with title "${dto.title}" on this date already exists for this vessel`,
                HttpStatus.BAD_REQUEST,
              );
            }

            const defectNumber = await this.generateDefectNumber(tx, dto.vesselId, vessel.vesselName);

            return tx.defect.create({
              data: {
                ...dto,
                vesselName: finalVesselName,
                defectNumber,
                reportedAt: dto.reportedAt ? new Date(dto.reportedAt) : new Date(),
                defectActualDate: dto.defectActualDate ? new Date(dto.defectActualDate) : null,
                targetCloseDate: dto.targetCloseDate ? new Date(dto.targetCloseDate) : null,
                actualCloseDate: dto.actualCloseDate ? new Date(dto.actualCloseDate) : null,
              },
            });
          });

          success.push(defect);
        } catch (err) {
          failed.push({ row, reason: err.message });
        }
      }

      return response(201, 'Defects imported successfully', {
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

  // Mapping for Realistic CSV Headers -> DTO Properties
  private readonly CSV_HEADER_MAPPING = {
    'Defect Title': 'title',
    'Title': 'title',
    'Equipment Category': 'equipmentCategory',
    'Equipment Subcategory': 'equipmentSubcatagory',
    'Equipment Name': 'equipmentName',
    'Severity': 'severity',
    'Reported By': 'reportedByName',
    'Rank': 'rank',
    'Status': 'status',
    'Defect Status': 'status',
    'Workflow Status': 'workflowStatus',
    'Client Name': 'clientName',
    'Superintendent Name': 'superintendentName',
    'Master Name': 'masterName',
    'Chief Engineer Name': 'chiefEngineerName',
    'Department': 'department',
    'Fleet Name': 'fleetId',
    'Vessel Name': 'vesselId',
    'Vessel Name ': 'vesselId',
    'Defect Category': 'defectCategory',
    'Shore Asst. Required': 'shoreAssistRequired',
    'Shore Assist Required': 'shoreAssistRequired',
    'Spares Available': 'sparesAvailableOnboard',
    'Impact on Ops': 'impactOnOperation',
    'Impact on Operation': 'impactOnOperation',
    'PMS Status': 'plannedMaintenance',
    'VRN No': 'vrnNumber',
    'VRN Number': 'vrnNumber',
    'Reported Date': 'reportedAt',
    'Reported At': 'reportedAt',
    'Actual Date': 'defectActualDate',
    'Target Close Date': 'targetCloseDate',
    'Closed Date': 'actualCloseDate',
    'Actual Close Date': 'actualCloseDate',
    'Description': 'descriptionOfDefect',
    'Description of Defect': 'descriptionOfDefect',
    'Scope Repair': 'scopeOfRepair',
    'Scope of Repair': 'scopeOfRepair',
    'Immediate Action': 'immediateActionTaken',
    'Root Cause': 'rootCauseAnalysis',
    'Prevent Action': 'actionToPreventRecurrence',
    'Action to Prevent Recurrence': 'actionToPreventRecurrence',
    'Shore Remarks': 'shoreRemarks',
    'Assigned To ID': 'assignedToId',
    'Created By ID': 'createdById',
    'Vessel Report': 'vesselReport',
    'Superintendent Report': 'superintendentReport',
    'Equipment Tags': 'equipmentTags' // Special handling
  };

  mapRowToDto(row: any): CreateDefectCsvRowDto {
    const dtoObj: any = {};

    for (const [csvHeader, dtoKey] of Object.entries(this.CSV_HEADER_MAPPING)) {
      let value = row[csvHeader];

      if (value === undefined) {
        value = row[dtoKey];
      }

      if (value !== undefined) {
        dtoObj[dtoKey] = value;
      }
    }

    if (!dtoObj.status) {
      dtoObj.status = 'OPEN';
    }

    const enumFields = [
      'equipmentCategory', 'severity', 'rank', 'status', 'workflowStatus',
      'department', 'defectCategory', 'shoreAssistRequired',
      'sparesAvailableOnboard', 'impactOnOperation', 'plannedMaintenance'
    ];
    enumFields.forEach(field => {
      if (typeof dtoObj[field] === 'string') {
        dtoObj[field] = dtoObj[field].toUpperCase().replace(/\s+/g, '_');
      }
    });

    const individualTags = [];
    const desktopTagHeaders = [
      'Engine (Main, Aux, Emerg)', 'Steering (Gear, Rudders)', 'Propellers (Fixed, CPP, Thrusters)',
      'Navigation / Bridge', 'LSA, FFA & Deck equipment', 'Electrical / Automation',
      'Auxiliary system (Air, cooling, fuel)', 'Ballast / Bilge / Bunker / Cargo',
      'Air Conditioning / Ventilation / Galley', 'Accommodation / Domestic',
      'Safety and Security (Bridge/Deck)', 'Hull Structure'
    ];
    desktopTagHeaders.forEach(header => {
      if (row[header] && (row[header] === 'Y' || row[header] === 'y' || row[header] === true)) {
        individualTags.push(header);
      }
    });

    // Handle Arrays (equipmentTags)
    if (dtoObj.equipmentTags) {
      if (typeof dtoObj.equipmentTags === 'string') {
        dtoObj.equipmentTags = dtoObj.equipmentTags.split(/[;,]/).map((t: string) => t.trim()).filter(Boolean);
      } else if (!Array.isArray(dtoObj.equipmentTags)) {
        delete dtoObj.equipmentTags;
      }
    }

    // Merge individual tags from Desktop template if any exist
    if (individualTags.length > 0) {
      if (!dtoObj.equipmentTags) dtoObj.equipmentTags = [];
      dtoObj.equipmentTags = [...new Set([...dtoObj.equipmentTags, ...individualTags])];
    }

    Object.keys(dtoObj).forEach((key) => {
      if (dtoObj[key] === '' || dtoObj[key] === null || dtoObj[key] === undefined) {
        delete dtoObj[key];
      }
    });

    return plainToInstance(CreateDefectCsvRowDto, dtoObj);
  }

  // ----------------------------------------------
  // GET ALL DEFECTS
  // ----------------------------------------------
  async findAll(
    user: RlsUserContext,
    companyId: string,
    vesselId?: string,
    page: number = 1,
    limit: number = 10,
    search: string = '',
    status?: DefectStatus,
    severity?: DefectSeverity,
    role?: string,
    userId?: string,
    workflowStatus?: WorkflowStatus,
    fromDate?: string,
    toDate?: string,
  ) {
    try {
      return await this.prisma.withRLS(user, async (tx) => {
        const company = await tx.company.findUnique({
          where: { id: companyId },
        });
        if (!company) {
          throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
        }

        const where = await this.buildWhereClause(tx, companyId, vesselId, search, status, severity, role, userId, workflowStatus, fromDate, toDate);

        const [defects, total] = await Promise.all([
          tx.defect.findMany({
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
              fleet: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
            orderBy: {
              createdAt: 'desc',
            },
          }),
          tx.defect.count({ where }),
        ]);

        const mappedDefects = defects.map(d => ({
          ...d,
          reportedByName: d.superintendentName || d.reportedByName,
        }));

        return response(HttpStatus.OK, defectfoundSuccessfully, { defects: mappedDefects, total, page, limit });
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ----------------------------------------------
  // GET FILTER METADATA
  // ----------------------------------------------
  async getFilterMetadata(user: RlsUserContext, companyId: string, role?: string) {
    try {
      return await this.prisma.withRLS(user, async (tx) => {
        const vessels = await tx.vessel.findMany({
          where: { companyId, isDeleted: false },
          select: { id: true, vesselName: true },
          orderBy: { vesselName: 'asc' },
        });

        const fleets = await tx.fleet.findMany({
          where: { companyId, isDeleted: false },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        });

        const statuses = Object.values(DefectStatus);
        const severities = Object.values(DefectSeverity);
        const categories = Object.values(EquipmentCategory);
        const workflowStatuses = Object.values(WorkflowStatus);

        return response(HttpStatus.OK, 'Filter metadata retrieved successfully', {
          vessels: vessels.map(v => ({ id: v.id, name: v.vesselName })),
          fleets: fleets.map(f => ({ id: f.id, name: f.name })),
          statuses,
          severities,
          categories,
          workflowStatuses,
        });
      });
    } catch (error) {
      return errorResponse(
        HttpStatus.INTERNAL_SERVER_ERROR,
        internalServerError,
      );
    }
  }

  // Helper to build where clause
  private async buildWhereClause(
    tx: any,
    companyId: string,
    vesselId?: string,
    search: string = '',
    status?: DefectStatus,
    severity?: DefectSeverity,
    role?: any,
    userId?: string,
    workflowStatus?: WorkflowStatus,
    fromDate?: string,
    toDate?: string,
  ): Promise<any> {
    const rawRole = typeof role === 'string' ? role : role?.name;
    const roleName = rawRole?.toLowerCase()?.trim();

    const where: any = {};

    if (search && search.trim() !== '' && search !== 'search') {
      where.OR = [
        { defectNumber: { contains: search, mode: 'insensitive' } },
        { title: { contains: search, mode: 'insensitive' } },
        { equipmentSubcatagory: { contains: search, mode: 'insensitive' } },
        { descriptionOfDefect: { contains: search, mode: 'insensitive' } },
        { vesselName: { contains: search, mode: 'insensitive' } },
        { reportedByName: { contains: search, mode: 'insensitive' } },
        { clientName: { contains: search, mode: 'insensitive' } },
        { superintendentName: { contains: search, mode: 'insensitive' } },
        { masterName: { contains: search, mode: 'insensitive' } },
        { chiefEngineerName: { contains: search, mode: 'insensitive' } },
        { vesselOSVDPType: { contains: search, mode: 'insensitive' } },
      ];
    }

    const adminRoles = ['super-admin', 'super admin', 'system administrator', 'system adminstrator'];
    if (!roleName || !adminRoles.includes(roleName)) {
      where.isDeleted = false;
    }

    where.companyId = companyId;

    // Role-based filtering logic
    if (userId && roleName) {
      if (roleName === 'fleet manager') {
        const usr = await tx.user.findUnique({
          where: { id: userId },
          select: { fleetId: true },
        });
        if (usr?.fleetId) {
          where.fleetId = usr.fleetId;
        }
      } else if (roleName === 'superintendent' || roleName === 'vessel staff') {
        const usr = await tx.user.findUnique({
          where: { id: userId },
          select: { vesselIds: true },
        });
        if (usr?.vesselIds && usr.vesselIds.length > 0) {
          where.vesselId = { in: usr.vesselIds };
        }
      }
    }

    if (vesselId && vesselId !== 'vesselId') {
      // If a specific vesselId is requested, we ensure it's within the allowed vessels for the user
      if (where.vesselId && typeof where.vesselId === 'object' && where.vesselId.in) {
        if (where.vesselId.in.includes(vesselId)) {
          where.vesselId = vesselId;
        } else {
          // If the requested vesselId is not in the allowed list, return nothing
          where.vesselId = '00000000-0000-0000-0000-000000000000'; // Invalid UUID instead of 'none' to avoid type errors
        }
      } else {
        where.vesselId = vesselId;
      }
    }

    if (status) {
      where.status = status;
    }

    if (severity) {
      where.severity = severity;
    }

    if (workflowStatus) {
      where.workflowStatus = workflowStatus;
    }

    if ((fromDate && fromDate !== 'fromDate') || (toDate && toDate !== 'toDate')) {
      where.reportedAt = {};
      if (fromDate && fromDate !== 'fromDate') {
        const from = new Date(fromDate);
        if (!isNaN(from.getTime())) {
          where.reportedAt.gte = from;
        }
      }
      if (toDate && toDate !== 'toDate') {
        const to = new Date(toDate);
        if (!isNaN(to.getTime())) {
          to.setHours(23, 59, 59, 999);
          where.reportedAt.lte = to;
        }
      }
      // If no valid dates were added, remove the reportedAt filter
      if (Object.keys(where.reportedAt).length === 0) {
        delete where.reportedAt;
      }
    }

    return where;
  }

  // ----------------------------------------------
  // EXPORT DEFECTS (Excel)
  // ----------------------------------------------
  async export(
    user: RlsUserContext,
    companyId: string,
    vesselId?: string,
    search: string = '',
    status?: DefectStatus,
    severity?: DefectSeverity,
    role?: string,
    userId?: string,
  ): Promise<Buffer> {
    const defects = await this.prisma.withRLS(user, async (tx) => {
      const company = await tx.company.findUnique({ where: { id: companyId } });
      if (!company) {
        throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      const where = await this.buildWhereClause(tx, companyId, vesselId, search, status, severity, role, userId);

      return tx.defect.findMany({
        where,
        include: {
          vessel: { select: { vesselName: true, imoNumber: true } },
          fleet: { select: { name: true } },
          createdBy: { select: { name: true } },
          assignedTo: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
    }) as any[];

    const fmt = (d: Date | null) =>
      d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

    const headers = [
      'Defect Number',
      'Vessel Name',
      'Equipment Name',
      'Title',
      'Description',
      'Immediate Action',
      'Supdt. Closeout Remarks',
      'Severity',
      'Defect Status',
      'Workflow Status',
      'Department',
      'Assigned To',
      'Reported By',
      'Defect Category',
      'VRN Number',
      'Reported On',
      'Target Close Date',
      'Actual Close Date',
      'Vessel OSV DP Type',
      'Aging'
    ];

    const rows = defects.map(d => [
      d.defectNumber || '',
      d.vesselName || d.vessel?.vesselName || '',
      d.equipmentName || '',
      d.title || '',
      d.descriptionOfDefect || '',
      d.immediateActionTaken || '',
      d.shoreRemarks || '',
      d.severity || '',
      d.status || '',
      d.workflowStatus || '',
      d.department || '',
      d.assignedTo?.name || '',
      d.superintendentName || d.reportedByName || '',
      d.defectCategory || '',
      d.vrnNumber || '',
      fmt(d.reportedAt),
      fmt(d.targetCloseDate),
      fmt(d.actualCloseDate),
      d.vesselOSVDPType || '',
      d.reportedAt ? Math.floor(((d.actualCloseDate ? new Date(d.actualCloseDate).getTime() : new Date().getTime()) - new Date(d.reportedAt).getTime()) / (1000 * 3600 * 24)) : ''
    ]);

    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Defects');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  // ----------------------------------------------
  // GET DEFECT BY ID
  // ----------------------------------------------
  async findOne(user: RlsUserContext, id: string, role?: string, companyId?: string) {
    try {
      return await this.prisma.withRLS(user, async (tx) => {
        const where: Prisma.defectWhereInput = { id };

        if (companyId) {
          where.companyId = companyId;
        }

        if (role !== 'SUPER-ADMIN') {
          where.isDeleted = false;
        }

        const defect = await tx.defect.findFirst({
          where,
          include: {
            company: { select: { id: true, name: true } },
            vessel: { select: { id: true, vesselName: true, imoNumber: true } },
            createdBy: { select: { id: true, name: true, email: true } },
            assignedTo: { select: { id: true, name: true, email: true } },
            fleet: { select: { id: true, name: true } },
            comments: {
              include: {
                author: { select: { id: true, name: true, email: true } },
              },
              orderBy: { createdAt: 'desc' },
            },
            attachments: {
              include: {
                user: { select: { id: true, name: true, email: true } },
              },
              orderBy: { uploadedAt: 'desc' },
            },
            history: {
              include: {
                user: { select: { id: true, name: true, email: true } },
              },
              orderBy: { changedAt: 'desc' },
            },
          },
        });

        if (!defect) {
          throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
        }

        if (defect) {
          defect.reportedByName = defect.superintendentName || defect.reportedByName;
        }

        return response(HttpStatus.OK, defectfoundSuccessfully, defect);
      });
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
    user: RlsUserContext,
    id: string,
    companyId: string,
    updateDefectDto: UpdateDefectDto,
    changedByUserId?: string,
    role?: string,
  ) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      if (!updateDefectDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      const { updatedDefect, prevAssignedToId, newAssignedToId, statusChanged } = await this.prisma.withRLS(user, async (tx) => {
        const where: any = { id };
        if (companyId) {
          where.companyId = companyId;
        }
        if (role !== 'SUPER-ADMIN') {
          where.isDeleted = false;
        }

        const defect = await tx.defect.findFirst({ where });

        if (!defect) {
          throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
        }

        const updateData: any = { ...updateDefectDto };

        if (!updateDefectDto.vesselName) {
          updateData.vesselName = defect.vesselName;
        }

        // Check assignedTo user exists if being updated
        if (updateDefectDto.assignedToId) {
          const assignedToUser = await this.prisma.user.findUnique({
            where: { id: updateDefectDto.assignedToId },
          });
          if (!assignedToUser) {
            throw new HttpException(userNotFoundWithIdAssign, HttpStatus.NOT_FOUND);
          }
        }

        if (updateDefectDto.fleetId) {
          const fleet = await tx.fleet.findUnique({
            where: { id: updateDefectDto.fleetId },
          });
          if (!fleet) {
            throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
          }
        }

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

        delete updateData.defectNumber;
        delete updateData.workflowStatus;

        const updatedDefect = await tx.defect.update({
          where: { id },
          data: updateData,
          include: {
            company: { select: { id: true, name: true } },
            vessel: { select: { id: true, vesselName: true, imoNumber: true } },
            createdBy: { select: { id: true, name: true, email: true } },
            assignedTo: { select: { id: true, name: true, email: true } },
          },
        });

        const statusChanged = !!(updateDefectDto.status && updateDefectDto.status !== defect.status);

        if (statusChanged) {
          await tx.defectStatusHistory.create({
            data: {
              defectId: updatedDefect.id,
              status: updatedDefect.status,
              changedBy: changedByUserId || updatedDefect.createdById,
              companyId: updatedDefect.companyId || null,
            },
          });
        }

        return {
          updatedDefect,
          prevAssignedToId: defect.assignedToId,
          newAssignedToId: updateDefectDto.assignedToId,
          statusChanged,
        };
      });

      // Notifications OUTSIDE withRLS
      if (newAssignedToId && newAssignedToId !== prevAssignedToId) {
        if (newAssignedToId !== changedByUserId) {
          await this.notificationService.create({
            userId: newAssignedToId,
            title: 'Defect Assigned',
            message: `You have been assigned to defect ${updatedDefect.defectNumber}: ${updatedDefect.title}`,
            type: 'DEFECT_ASSIGNED',
            metadata: { defectId: updatedDefect.id, defectNumber: updatedDefect.defectNumber },
          });
        }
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
  // ADVANCE DEFECT STATUS (role-based, single API)
  // ----------------------------------------------
  async advanceDefectStatus(
    user: RlsUserContext,
    id: string,
    companyId: string,
    roleName: string,
    changedByUserId: string,
    message?: string,
  ) {
    try {
      const { updatedDefect, notificationTitle, notificationMessage, metadata } = await this.prisma.withRLS(user, async (tx) => {
        const where: any = { id, isDeleted: false };
        if (companyId) where.companyId = companyId;

        const defect = await tx.defect.findFirst({ where });
        if (!defect) {
          throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
        }

        const role = roleName?.toLowerCase();
        let newStatus: DefectStatus | null = null;
        let newWorkflowStatus: WorkflowStatus | null = null;
        let notificationTitle = '';
        let notificationMessage = '';

        if (role === 'vessel staff') {
          newStatus = DefectStatus.REPAIR_COMPLETED;
          newWorkflowStatus = WorkflowStatus.UNDER_SUPDT_REVIEW;
          notificationTitle = 'Defect Repair Completed';
          notificationMessage = `Defect ${defect.defectNumber} repair completed. Awaiting superintendent review.`;
        } else if (role === 'superintendent') {
          if (defect.severity === 'HIGH' || defect.severity === 'CRITICAL') {
            newWorkflowStatus = WorkflowStatus.UNDER_FM_REVIEW;
            notificationTitle = 'Defect Under FM Review';
            notificationMessage = `Defect ${defect.defectNumber} escalated to Fleet Manager review.`;
          } else {
            newStatus = DefectStatus.CLOSED;
            newWorkflowStatus = WorkflowStatus.SUPDT_REVIEWED;
            notificationTitle = 'Defect Closed';
            notificationMessage = `Defect ${defect.defectNumber} reviewed and closed by superintendent.`;
          }
        } else if (role === 'fleet manager') {
          newStatus = DefectStatus.CLOSED;
          newWorkflowStatus = WorkflowStatus.FM_APPROVED;
          notificationTitle = 'Defect FM Approved & Closed';
          notificationMessage = `Defect ${defect.defectNumber} approved and closed by fleet manager.`;
        } else {
          throw new HttpException(
            'Your role is not authorized to advance defect status',
            HttpStatus.FORBIDDEN,
          );
        }

        const updateData: any = {};
        if (newStatus) updateData.status = newStatus;
        if (newWorkflowStatus) updateData.workflowStatus = newWorkflowStatus;

        if (message) {
          if (role === 'vessel staff') {
            updateData.vesselReport = message;
            updateData.vesselReportDate = new Date();
          } else if (role === 'superintendent') {
            updateData.superintendentReport = message;
            updateData.superintendentReportDate = new Date();
          } else if (role === 'fleet manager') {
            updateData.fleetManagerReport = message;
            updateData.fleetManagerReportDate = new Date();
          }
        }

        const updatedDefect = await tx.defect.update({
          where: { id },
          data: updateData,
          include: {
            createdBy: { select: { id: true, name: true, email: true } },
            assignedTo: { select: { id: true, name: true, email: true } },
            vessel: { select: { id: true, vesselName: true } },
          },
        });

        if (newStatus) {
          await tx.defectStatusHistory.create({
            data: { defectId: id, status: newStatus, changedBy: changedByUserId, companyId },
          });
        }

        if (newWorkflowStatus) {
          await tx.defectStatusHistory.create({
            data: { defectId: id, workflowStatus: newWorkflowStatus, changedBy: changedByUserId, companyId },
          });
        }

        const metadata = {
          defectId: updatedDefect.id,
          defectNumber: updatedDefect.defectNumber,
          newStatus,
          newWorkflowStatus,
          message,
        };

        return { updatedDefect, notificationTitle, notificationMessage, metadata };
      });

      // Notifications OUTSIDE withRLS
      if (updatedDefect.createdById && updatedDefect.createdById !== changedByUserId) {
        await this.notificationService.create({
          userId: updatedDefect.createdById,
          title: notificationTitle,
          message: notificationMessage,
          type: 'DEFECT_STATUS_CHANGE',
          metadata,
        });
      }

      if (updatedDefect.assignedToId && updatedDefect.assignedToId !== changedByUserId) {
        await this.notificationService.create({
          userId: updatedDefect.assignedToId,
          title: notificationTitle,
          message: notificationMessage,
          type: 'DEFECT_STATUS_CHANGE',
          metadata,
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
  async delete(user: RlsUserContext, id: string, role?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const defect = await tx.defect.findUnique({ where: { id } });
        if (!defect) {
          throw new HttpException(defectNotFound, HttpStatus.BAD_REQUEST);
        }

        let deletedDefect;
        if (role === 'SUPER-ADMIN') {
          deletedDefect = await tx.defect.delete({ where: { id } });
        } else {
          deletedDefect = await tx.defect.update({
            where: { id },
            data: { isDeleted: true },
          });
        }

        return response(HttpStatus.OK, defectDeletedSuccessfully, deletedDefect);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
