import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseUUIDPipe,
  ParseIntPipe,
  DefaultValuePipe,
  Header,
  UploadedFile,
  UseInterceptors,
  HttpException,
  HttpStatus,
  StreamableFile,
  Res,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
  ApiBody,
  ApiConsumes,
} from '@nestjs/swagger';
import { DefectService } from './defect.service';
import { CreateDefectDto } from './dto/create-defect.dto';
import { UpdateDefectDto } from './dto/update-defect.dto';
import { AdvanceDefectStatusDto } from './dto/advance-defect-status.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { DefectStatus, DefectSeverity, WorkflowStatus } from '@prisma/client';

import { FileInterceptor } from '@nestjs/platform-express';
import { errorResponse } from 'src/utils/common';
import { ImportDefectDto } from './dto/import-defect.dto';
import { FilterMetadataDto } from './dto/filter-metadata.dto';
import { companyIdRequired, onlyCsvOrExcelAccepted } from '../utils/constant';
import { extractCompanyId } from '../utils/common';
import { ROLES } from '../utils/roles.constant';

@ApiTags('Defects')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('defect')
export class DefectController {
  constructor(private readonly defectService: DefectService) {}

  @Post()
  @Roles(ROLES.VESSEL_STAFF, ROLES.SUPERINTENDENT)
  @ApiOperation({ summary: 'Create a new defect' })
  @ApiBody({ type: CreateDefectDto })
  @ApiResponse({ status: 201, description: 'Defect created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  create(@Body() createDefectDto: CreateDefectDto, @Request() req: any) {
    if (!createDefectDto.createdById && req.user?.id) {
      createDefectDto.createdById = req.user.id;
    }
    if (!createDefectDto.companyId && req.user?.companyId) {
      createDefectDto.companyId = req.user.companyId;
    }
    return this.defectService.create(req.user, createDefectDto);
  }

  @Post('bulk-upload')
  @Roles(ROLES.VESSEL_STAFF, ROLES.SUPERINTENDENT, ROLES.SYSTEM_ADMINISTRATOR)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload Excel to bulk create defects' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiBody({ type: ImportDefectDto })
  @ApiResponse({ status: 201, description: 'Defects created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  async uploadCsv(
    @UploadedFile() file: any,
    @Body() importDefectDto: ImportDefectDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      return errorResponse(400, companyIdRequired);
    }
    if (
      !file ||
      ![
        'text/csv',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ].includes(file.mimetype)
    ) {
      return errorResponse(400, onlyCsvOrExcelAccepted);
    }
    return this.defectService.createFromCsv(req.user, file, companyId);
  }

  @Get('filters')
  @ApiOperation({ summary: 'Get metadata for defect filters' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({
    status: 200,
    description: 'Filter metadata retrieved successfully',
    type: FilterMetadataDto,
  })
  async getFilters(@Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    const role = req.user.role;
    return this.defectService.getFilterMetadata(req.user, companyId, role);
  }

  @Get()
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiOperation({
    summary: 'Get all defects for a company (pagination & search)',
  })
  @ApiQuery({
    name: 'vesselId',
    required: false,
    type: String,
    description: 'Vessel ID to filter defects by',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number',
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Items per page',
    example: 10,
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description:
      'Search term (defect number, title, equipment name, equipment subcategory, equipment tag, equipment priority, description, vessel name, reported by, client name, superintendent, master, or chief engineer)',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: DefectStatus,
    description: 'Filter by defect status',
  })
  @ApiQuery({
    name: 'severity',
    required: false,
    enum: DefectSeverity,
    description: 'Filter by defect severity',
  })
  @ApiQuery({
    name: 'workflowStatus',
    required: false,
    enum: WorkflowStatus,
    description: 'Filter by workflow status',
  })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    type: String,
    description:
      'Filter defects reported on or after this date (ISO 8601, e.g. 2025-01-01)',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    type: String,
    description:
      'Filter defects reported on or before this date (ISO 8601, e.g. 2025-12-31)',
  })
  @ApiResponse({
    status: 200,
    description: 'List of defects retrieved successfully',
  })
  findAll(
    @Request() req: any,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('vesselId') vesselId?: string,
    @Query('search') search = '',
    @Query('status') status?: DefectStatus,
    @Query('severity') severity?: DefectSeverity,
    @Query('workflowStatus') workflowStatus?: WorkflowStatus,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const role = req.user.role;
    const userId = req.user.id;
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.defectService.findAll(
      req.user,
      companyId || '',
      vesselId,
      page,
      limit,
      search,
      status,
      severity,
      role,
      userId,
      workflowStatus,
      fromDate,
      toDate,
    );
  }

  @Get('export')
  @Roles(
    ROLES.SUPERINTENDENT,
    ROLES.FLEET_MANAGER,
    ROLES.SENIOR_MANAGEMENT,
    ROLES.SYSTEM_ADMINISTRATOR,
    ROLES.HSSEQ,
  )
  @ApiOperation({ summary: 'Export defects to Excel (.xlsx)' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiQuery({
    name: 'vesselId',
    required: false,
    type: String,
    description: 'Vessel ID to filter defects by',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Search term',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: DefectStatus,
    description: 'Filter by defect status',
  })
  @ApiQuery({
    name: 'severity',
    required: false,
    enum: DefectSeverity,
    description: 'Filter by defect severity',
  })
  async export(
    @Request() req: any,
    @Query('vesselId') vesselId?: string,
    @Query('search') search = '',
    @Query('status') status?: DefectStatus,
    @Query('severity') severity?: DefectSeverity,
  ) {
    const role = req.user.role;
    const userId = req.user.id;
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    const buffer = await this.defectService.export(
      req.user,
      companyId,
      vesselId,
      search,
      status,
      severity,
      role,
      userId,
    );
    const dateStr = new Date()
      .toLocaleDateString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
      .replace(/\//g, '-');
    return new StreamableFile(Uint8Array.from(buffer), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="Exported_Defect_report_${dateStr}.xlsx"`,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get defect by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Defect ID' })
  @ApiResponse({ status: 200, description: 'Defect found successfully' })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const role = req.user.role;
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.defectService.findOne(req.user, id, role, companyId);
  }

  @Patch(':id')
  @Roles(ROLES.SUPERINTENDENT, ROLES.FLEET_MANAGER)
  @ApiOperation({ summary: 'Update defect by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Defect ID' })
  @ApiBody({ type: UpdateDefectDto })
  @ApiResponse({ status: 200, description: 'Defect updated successfully' })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateDefectDto: UpdateDefectDto,
    @Request() req: any,
  ) {
    const role = req.user.role;
    const companyId = extractCompanyId(req);
    // Pass the authenticated user ID for status history tracking
    const changedByUserId = req.user?.id;
    return this.defectService.update(
      req.user,
      id,
      companyId,
      updateDefectDto,
      changedByUserId,
      role,
    );
  }

  @Patch(':id/status')
  @Roles(ROLES.VESSEL_STAFF, ROLES.SUPERINTENDENT, ROLES.FLEET_MANAGER)
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiOperation({
    summary: 'Advance defect status (role-based)',
    description: `Advances defect status based on the caller's role:
- **vessel staff**: sets defect status → REPAIR_COMPLETED, workflow → UNDER_SUPDT_REVIEW
- **superintendent**: LOW/MEDIUM → CLOSED + SUPDT_REVIEWED; HIGH/CRITICAL → workflow only → UNDER_FM_REVIEW
- **fleet manager**: sets defect status → CLOSED, workflow → FM_APPROVED`,
  })
  @ApiParam({ name: 'id', type: String, description: 'Defect ID' })
  @ApiBody({ type: AdvanceDefectStatusDto })
  @ApiResponse({
    status: 200,
    description: 'Defect status advanced successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid transition for current state',
  })
  @ApiResponse({
    status: 403,
    description: 'Role not authorized to advance status',
  })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  advanceDefectStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AdvanceDefectStatusDto,
    @Request() req: any,
  ) {
    const roleName: string = req.user?.role?.name ?? req.user?.role;
    const companyId = extractCompanyId(req);
    const changedByUserId = req.user?.id;
    return this.defectService.advanceDefectStatus(
      req.user,
      id,
      companyId,
      roleName,
      changedByUserId,
      dto.message,
    );
  }

  @Delete(':id')
  @Roles(ROLES.FLEET_MANAGER, ROLES.SYSTEM_ADMINISTRATOR)
  @ApiOperation({ summary: 'Delete defect by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Defect ID' })
  @ApiResponse({ status: 200, description: 'Defect deleted successfully' })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  delete(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const role = req.user.role;
    return this.defectService.delete(req.user, id, role);
  }
}
