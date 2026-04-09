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

@Injectable()
export class DefectService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
  ) { }

  // Generate unique defect number
  private async generateDefectNumber(vesselId: string, vesselName: string): Promise<string> {
    const year = new Date().getFullYear();

    // 1. Get Vessel Code
    const vessel = await this.prisma.vessel.findUnique({
      where: { id: vesselId },
      select: { vesselCode: true }
    });

    let vslCode = vessel?.vesselCode;

    // If no code, derive from name (first 4 chars, uppercase, alphanumeric only)
    if (!vslCode) {
      vslCode = vesselName.replace(/[^a-zA-Z0-9]/g, '').substring(0, 4).toUpperCase();
      // Pad if less than 4? The requirement says "4 digit acronym". 
      // Let's ensure it has length. If name is short, use what we have.
      if (vslCode.length < 4) {
        vslCode = vslCode.padEnd(4, 'X');
      }
    }

    const prefix = `DEF-${vslCode}-${year}`;

    // 2. Find last defect for this vessel and year to determine sequence
    // Pattern matches: DEF-{vslCode}-{year}-%%%%
    const lastDefect = await this.prisma.defect.findFirst({
      where: {
        defectNumber: {
          startsWith: prefix
        }
      },
      orderBy: {
        defectNumber: 'desc'
      },
      select: { defectNumber: true }
    });

    let sequence = 1;
    if (lastDefect && lastDefect.defectNumber) {
      const parts = lastDefect.defectNumber.split('-');
      if (parts.length === 4) {
        const lastSeq = parseInt(parts[3], 10);
        if (!isNaN(lastSeq)) {
          sequence = lastSeq + 1;
        }
      }
    }

    // 3. Format: 0001
    const sequenceString = sequence.toString().padStart(4, '0');
    return `${prefix}-${sequenceString}`;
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
        throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      // Check vessel exists and get vessel name + assigned personnel
      const vessel = await this.prisma.vessel.findFirst({
        where: {
          id: createDefectDto.vesselId,
          companyId: createDefectDto.companyId,
        },
        select: {
          id: true,
          vesselName: true,
          assignedTo: { select: { name: true } },
          master: { select: { name: true } },
          chiefEngineer: { select: { name: true } },
        },
      });
      if (!vessel) {
        throw new HttpException(vesselNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      // Auto-populate name fields from vessel FK relations if not explicitly provided
      if (!createDefectDto.superintendentName && vessel.assignedTo?.name) {
        createDefectDto.superintendentName = vessel.assignedTo.name;
      }
      if (!createDefectDto.masterName && vessel.master?.name) {
        createDefectDto.masterName = vessel.master.name;
      }
      if (!createDefectDto.chiefEngineerName && vessel.chiefEngineer?.name) {
        createDefectDto.chiefEngineerName = vessel.chiefEngineer.name;
      }

      // Check createdBy user exists
      const createdByUser = await this.prisma.user.findUnique({
        where: { id: createDefectDto.createdById },
      });
      if (!createdByUser) {
        throw new HttpException(userNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      // Check assignedTo user exists if provided and is a superintendent
      if (createDefectDto.assignedToId) {
        const assignedToUser = await this.prisma.user.findUnique({
          where: { id: createDefectDto.assignedToId },
          include: { role: true },
        });
        if (!assignedToUser) {
          throw new HttpException(userNotFoundWithIdAssign, HttpStatus.NOT_FOUND);
        }
        if (assignedToUser.role.name !== 'superintendent') {
          throw new HttpException(onlySuperintendentCanBeAssigned, HttpStatus.BAD_REQUEST);
        }
      }

      // Check fleet exists if provided
      if (createDefectDto.fleetId) {
        const fleet = await this.prisma.fleet.findUnique({
          where: { id: createDefectDto.fleetId },
        });
        if (!fleet) {
          throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
        }
      }

      // Generate unique defect number
      const defectNumber = await this.generateDefectNumber(vessel.id, vessel.vesselName);

      const newDefect = await this.prisma.defect.create({
        data: {
          ...createDefectDto,
          defectNumber,
          reportedAt: new Date(createDefectDto.reportedAt),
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

      // Notify assigned user
      if (createDefectDto.assignedToId) {
        await this.notificationService.create({
          userId: createDefectDto.assignedToId,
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
  async createFromCsv(file: any, companyId: string, vesselId: string) {
    try {
      if (!file) {
        return errorResponse(400, 'Please provide a file');
      }


      // Validate company exists
      const company = await this.prisma.company.findUnique({
        where: { id: companyId },
      });
      if (!company) {
        return errorResponse(400, companyNotFoundWithId);
      }

      // Validate vessel exists
      const vessel = await this.prisma.vessel.findFirst({
        where: { id: vesselId, companyId },
      });
      if (!vessel) {
        return errorResponse(400, vesselNotFoundWithId);
      }

      const rows = await this.parseCSV(file.buffer);
      const success = [];
      const failed = [];

      for (const row of rows) {
        try {
          // Map row -> CreateDefectDto
          const dto = this.mapRowToDto(row);
          // Set manual fields
          // Set manual fields
          dto.companyId = companyId;
          dto.vesselId = vesselId;


          // Validate DTO
          const errors = await validate(dto);
          if (errors.length > 0) {
            const msg = errors
              .map((e) => Object.values(e.constraints || {}).join(', '))
              .join('; ');

            failed.push({ row, reason: msg });
            continue;
          }

          // Validate createdById and assignedToId existence if provided
          if (dto.createdById) {
            const user = await this.prisma.user.findUnique({ where: { id: dto.createdById } });
            if (!user) {
              failed.push({ row, reason: `Created By User ID ${dto.createdById} not found` });
              continue;
            }
          }

          if (dto.assignedToId) {
            const user = await this.prisma.user.findUnique({
              where: { id: dto.assignedToId },
              include: { role: true },
            });
            if (!user) {
              failed.push({ row, reason: `Assigned To User ID ${dto.assignedToId} not found` });
              continue;
            }
            if (user.role.name !== 'superintendent') {
              failed.push({ row, reason: onlySuperintendentCanBeAssigned });
              continue;
            }
          }

          // Auto-populate vesselName if missing
          const finalVesselName = dto.vesselName || vessel.vesselName;

          // De-duplication check: Title + ReportedAt + Vessel
          const existingDefect = await this.prisma.defect.findFirst({
            where: {
              title: dto.title,
              reportedAt: dto.reportedAt ? new Date(dto.reportedAt) : undefined,
            },
          });

          if (existingDefect) {
            failed.push({
              row,
              reason: `Defect with title "${dto.title}" on this date already exists for this vessel`,
            });
            continue;
          }

          // Generate unique defect number
          const defectNumber = await this.generateDefectNumber(vesselId, vessel.vesselName);

          // Create defect
          const defect = await this.prisma.defect.create({
            data: {
              ...dto,
              vesselName: finalVesselName,
              defectNumber,
              reportedAt: dto.reportedAt ? new Date(dto.reportedAt) : new Date(),
              // Optional dates
              defectActualDate: dto.defectActualDate ? new Date(dto.defectActualDate) : null,
              targetCloseDate: dto.targetCloseDate ? new Date(dto.targetCloseDate) : null,
              actualCloseDate: dto.actualCloseDate ? new Date(dto.actualCloseDate) : null,
            },
          });

          // Create status history
          // await this.prisma.defectStatusHistory.create({
          //   data: {
          //     defectId: defect.id,
          //     status: defect.status,
          //     changedBy: dto.createdById || null,
          //   },
          // });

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
    // raw: false guarantees that dates and numbers are formatted, but we might want raw values if we handle parsing manually.
    // However, the existing logic expects strings often.
    // Let's use raw: false to get formatted strings, or true to get raw values.
    // Given the previous csv-parser returned strings, raw: false might be safer to emulate CSV behavior,
    // OR we can handle the types properly.
    // Let's try to get JSON.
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
    'Fleet ID': 'fleetId',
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
    'Equipment Tags': 'equipmentTags', // Special handling
    'Vessel OSV DP Type': 'vesselOSVDPType',
    'Vessel OSVDP Type': 'vesselOSVDPType',
    'OSV DP Type': 'vesselOSVDPType',
  };

  mapRowToDto(row: any): CreateDefectCsvRowDto {
    const dtoObj: any = {};

    // Iterate over the mapping to extract values from the row using 'realistic' keys
    for (const [csvHeader, dtoKey] of Object.entries(this.CSV_HEADER_MAPPING)) {
      // Check if the CSV row has the header (case-insensitive check could be added if needed)
      // For now, assuming exact match or user provides exact header.
      // We check both the realistic header AND the original key for backward compatibility if desired,
      // but the requirement is "change csv import name", so we prioritize the new one.

      let value = row[csvHeader];

      // If not found, fall back to the DTO key (legacy support)
      if (value === undefined) {
        value = row[dtoKey];
      }

      if (value !== undefined) {
        dtoObj[dtoKey] = value;
      }
    }

    // Default status if missing
    if (!dtoObj.status) {
      dtoObj.status = 'OPEN'; // DefectStatus default (IN_PROGRESS is WorkflowStatus, not DefectStatus)
    }

    // Enum normalization (ensure uppercase for Prisma)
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

    // Handle Arrays (equipmentTags)
    const individualTags = [row['Equipment Tag 1'], row['Equipment Tag 2'], row['Equipment Tag 3']].filter(Boolean);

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

    // Clean empty strings and nulls
    Object.keys(dtoObj).forEach((key) => {
      if (dtoObj[key] === '' || dtoObj[key] === null || dtoObj[key] === undefined) {
        delete dtoObj[key];
      }
    });

    // Transform to DTO class
    return plainToInstance(CreateDefectCsvRowDto, dtoObj);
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
    userId?: string,
    workflowStatus?: WorkflowStatus,
    fromDate?: string,
    toDate?: string,
  ) {
    try {
      // Check company exists
      const company = await this.prisma.company.findUnique({
        where: { id: companyId },
      });
      if (!company) {
        throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      const where = await this.buildWhereClause(
        companyId,
        vesselId,
        search,
        status,
        severity,
        role,
        userId,
        workflowStatus,
        fromDate,
        toDate,
      );

      const [defects, total] = await Promise.all([
        this.prisma.defect.findMany({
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
        this.prisma.defect.count({ where }),
      ]);

      return response(HttpStatus.OK, defectfoundSuccessfully, {
        defects,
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

  // ----------------------------------------------
  // GET FILTER METADATA
  // ----------------------------------------------
  async getFilterMetadata(companyId: string, role?: string) {
    try {
      // 1. Vessels - only active vessels for this company
      const vessels = await this.prisma.vessel.findMany({
        where: {
          companyId,
          isDeleted: false,
        },
        select: {
          id: true,
          vesselName: true,
        },
        orderBy: {
          vesselName: 'asc',
        },
      });

      // 2. Fleets - only active fleets for this company
      const fleets = await this.prisma.fleet.findMany({
        where: {
          companyId,
          isDeleted: false,
        },
        select: {
          id: true,
          name: true,
        },
        orderBy: {
          name: 'asc',
        },
      });

      // 3. Enums - return standard prisma enums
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
    } catch (error) {
      return errorResponse(
        HttpStatus.INTERNAL_SERVER_ERROR,
        internalServerError,
      );
    }
  }

  // Helper to build where clause
  private async buildWhereClause(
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
        const user = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { fleetId: true },
        });
        if (user?.fleetId) {
          where.fleetId = user.fleetId;
        }
      } else if (roleName === 'superintendent' || roleName === 'vessel staff') {
        const user = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { vesselIds: true },
        });
        if (user?.vesselIds && user.vesselIds.length > 0) {
          where.vesselId = { in: user.vesselIds };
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
    companyId: string,
    vesselId?: string,
    search: string = '',
    status?: DefectStatus,
    severity?: DefectSeverity,
    role?: string,
    userId?: string,
  ): Promise<Buffer> {
    const company = await this.prisma.company.findUnique({ where: { id: companyId } });
    if (!company) {
      throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
    }

    const where = await this.buildWhereClause(companyId, vesselId, search, status, severity, role, userId);

    const defects = await this.prisma.defect.findMany({
      where,
      include: {
        vessel: { select: { vesselName: true, imoNumber: true } },
        fleet: { select: { name: true } },
        createdBy: { select: { name: true } },
        assignedTo: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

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
  async findOne(id: string, role?: string, companyId?: string) {
    try {

      const where: Prisma.defectWhereInput = {
        id,
      };

      if (companyId) {
        where.companyId = companyId;
      }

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
          fleet: {
            select: {
              id: true,
              name: true,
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
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      if (!updateDefectDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      const where: any = { id };
      if (companyId) {
        where.companyId = companyId;
      }
      if (role !== 'SUPER-ADMIN') {
        where.isDeleted = false;
      }

      const defect = await this.prisma.defect.findFirst({
        where,
      });

      if (!defect) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      const updateData: any = { ...updateDefectDto };

      // Check vessel exists if vesselId is being updated and update vesselName
      // Auto-update vesselName if vesselId changes and vesselName not explicitly provided
      if (!updateDefectDto.vesselName) {
        updateData.vesselName = defect.vesselName;
      }

      // Check assignedTo user exists if being updated and is a superintendent
      if (updateDefectDto.assignedToId) {
        const assignedToUser = await this.prisma.user.findUnique({
          where: { id: updateDefectDto.assignedToId },
          include: { role: true },
        });
        if (!assignedToUser) {
          throw new HttpException(userNotFoundWithIdAssign, HttpStatus.NOT_FOUND);
        }
        if (assignedToUser.role.name !== 'superintendent') {
          throw new HttpException(onlySuperintendentCanBeAssigned, HttpStatus.BAD_REQUEST);
        }
      }

      // Check fleet exists if being updated
      if (updateDefectDto.fleetId) {
        const fleet = await this.prisma.fleet.findUnique({
          where: { id: updateDefectDto.fleetId },
        });
        if (!fleet) {
          throw new HttpException(fleetNotFound, HttpStatus.NOT_FOUND);
        }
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
      delete updateData.defectNumber; // Defect number should never change

      // We explicitly allow CANCELLED or DEFERRED statuses in UpdateDefectDto
      // For workflowStatus, we don't allow it here
      delete updateData.workflowStatus;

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

      // NOTIFICATIONS

      // Assignment Change
      if (updateDefectDto.assignedToId && updateDefectDto.assignedToId !== defect.assignedToId) {
        if (updateDefectDto.assignedToId !== changedByUserId) {
          await this.notificationService.create({
            userId: updateDefectDto.assignedToId,
            title: 'Defect Assigned',
            message: `You have been assigned to defect ${updatedDefect.defectNumber}: ${updatedDefect.title}`,
            type: 'DEFECT_ASSIGNED',
            metadata: { defectId: updatedDefect.id, defectNumber: updatedDefect.defectNumber },
          });
        }
      }

      // Log status change to history if status was updated
      if (updateDefectDto.status && updateDefectDto.status !== defect.status) {
        await this.prisma.defectStatusHistory.create({
          data: {
            defectId: updatedDefect.id,
            status: updatedDefect.status,
            changedBy: changedByUserId || updatedDefect.createdById,
            companyId: updatedDefect.companyId || null,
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
  // ADVANCE DEFECT STATUS (role-based, single API)
  // ----------------------------------------------
  async advanceDefectStatus(
    id: string,
    companyId: string,
    roleName: string,
    changedByUserId: string,
    message?: string,
  ) {
    try {
      const where: any = { id, isDeleted: false };
      if (companyId) where.companyId = companyId;

      const defect = await this.prisma.defect.findFirst({ where });
      if (!defect) {
        throw new HttpException(defectNotFound, HttpStatus.NOT_FOUND);
      }

      const role = roleName?.toLowerCase();
      let newStatus: DefectStatus | null = null;
      let newWorkflowStatus: WorkflowStatus | null = null;
      let notificationTitle = '';
      let notificationMessage = '';

      if (role === 'vessel staff') {
        // Vessel staff: mark repair completed → workflow moves to superintendent review
        newStatus = DefectStatus.REPAIR_COMPLETED;
        newWorkflowStatus = WorkflowStatus.UNDER_SUPDT_REVIEW;
        notificationTitle = 'Defect Repair Completed';
        notificationMessage = `Defect ${defect.defectNumber} repair completed. Awaiting superintendent review.`;
      } else if (role === 'superintendent') {
        if (defect.severity === 'HIGH' || defect.severity === 'CRITICAL') {
          // High/Critical: escalate to FM review only (do not close)
          newWorkflowStatus = WorkflowStatus.UNDER_FM_REVIEW;
          notificationTitle = 'Defect Under FM Review';
          notificationMessage = `Defect ${defect.defectNumber} escalated to Fleet Manager review.`;
        } else {
          // Low/Medium: superintendent can close
          newStatus = DefectStatus.CLOSED;
          newWorkflowStatus = WorkflowStatus.SUPDT_REVIEWED;
          notificationTitle = 'Defect Closed';
          notificationMessage = `Defect ${defect.defectNumber} reviewed and closed by superintendent.`;
        }
      } else if (role === 'fleet manager') {
        // Fleet manager: final approval and close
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

      // Save message into the appropriate report field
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

      const updatedDefect = await this.prisma.defect.update({
        where: { id },
        data: updateData,
        include: {
          createdBy: { select: { id: true, name: true, email: true } },
          assignedTo: { select: { id: true, name: true, email: true } },
          vessel: { select: { id: true, vesselName: true } },
        },
      });

      // Log defect status history
      if (newStatus) {
        await this.prisma.defectStatusHistory.create({
          data: { defectId: id, status: newStatus, changedBy: changedByUserId },
        });
      }

      // Log workflow status history
      if (newWorkflowStatus) {
        await this.prisma.defectStatusHistory.create({
          data: { defectId: id, workflowStatus: newWorkflowStatus, changedBy: changedByUserId },
        });
      }

      const metadata = {
        defectId: updatedDefect.id,
        defectNumber: updatedDefect.defectNumber,
        newStatus,
        newWorkflowStatus,
        message,
      };

      // Notify creator
      if (updatedDefect.createdById && updatedDefect.createdById !== changedByUserId) {
        await this.notificationService.create({
          userId: updatedDefect.createdById,
          title: notificationTitle,
          message: notificationMessage,
          type: 'DEFECT_STATUS_CHANGE',
          metadata,
        });
      }

      // Notify assignee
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
  async delete(id: string, role?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const defect = await this.prisma.defect.findUnique({
        where: { id },
      });
      if (!defect) {
        throw new HttpException(defectNotFound, HttpStatus.BAD_REQUEST);
      }
      let deletedDefect;
      if (role === 'SUPER-ADMIN') {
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
