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
  HttpException,
  HttpStatus,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { InspectionsService } from './inspections.service';
import { CreateInspectionDto } from './dto/create-inspection.dto';
import { UpdateInspectionDto } from './dto/update-inspection.dto';
import { SaveChecklistAnswerDto } from './dto/save-answer.dto';
import { CloseInspectionDto } from './dto/close-inspection.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { InspectionStatus, InspectionType } from '@prisma/client';
import { ROLES } from '../utils/roles.constant';
import { extractCompanyId, errorResponse } from '../utils/common';
import { companyIdRequired } from '../utils/constant';

@ApiTags('Inspections')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('inspection')
export class InspectionsController {
  constructor(private readonly inspectionsService: InspectionsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new inspection draft' })
  @ApiBody({ type: CreateInspectionDto })
  @ApiResponse({ status: 201, description: 'Inspection created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  create(@Body() createInspectionDto: CreateInspectionDto, @Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      return errorResponse(HttpStatus.BAD_REQUEST, companyIdRequired);
    }
    createInspectionDto.companyId = companyId;
    createInspectionDto.createdById = req.user?.id;
    createInspectionDto.inspectorId = req.user?.id;
    return this.inspectionsService.create(req.user, createInspectionDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all inspections (pagination & filters)' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Optional Company ID (Super Admin only)' })
  @ApiQuery({ name: 'vesselId', required: false, type: String, description: 'Vessel ID filter' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number', example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Items per page', example: 10 })
  @ApiQuery({ name: 'search', required: false, type: String, description: 'Search by inspection number, port or vessel name' })
  @ApiQuery({ name: 'status', required: false, enum: InspectionStatus, description: 'Filter by inspection status' })
  @ApiQuery({ name: 'type', required: false, enum: InspectionType, description: 'Filter by type' })
  @ApiQuery({ name: 'isExternal', required: false, type: Boolean, description: 'Filter external/internal' })
  @ApiQuery({ name: 'fromDate', required: false, type: String, description: 'Filter reported on or after (YYYY-MM-DD)' })
  @ApiQuery({ name: 'toDate', required: false, type: String, description: 'Filter reported on or before (YYYY-MM-DD)' })
  @ApiResponse({ status: 200, description: 'List of inspections retrieved successfully' })
  findAll(
    @Request() req: any,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('vesselId') vesselId?: string,
    @Query('search') search = '',
    @Query('status') status?: InspectionStatus,
    @Query('type') type?: InspectionType,
    @Query('isExternal') isExternal?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    const isExtParsed = isExternal !== undefined ? isExternal === 'true' : undefined;
    return this.inspectionsService.findAll(
      req.user,
      companyId,
      page,
      limit,
      vesselId,
      status,
      type,
      isExtParsed,
      search,
      fromDate,
      toDate,
    );
  }

  @Get('overview/stats')
  @ApiOperation({ summary: 'Get overview statistics for inspections (total, status breakdowns, satisfactory rate)' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Optional Company ID (Super Admin only)' })
  @ApiQuery({ name: 'vesselId', required: false, type: String, description: 'Optional Vessel ID filter' })
  @ApiQuery({ name: 'fromDate', required: false, type: String, description: 'Filter inspections on or after (YYYY-MM-DD)' })
  @ApiQuery({ name: 'toDate', required: false, type: String, description: 'Filter inspections on or before (YYYY-MM-DD)' })
  @ApiResponse({ status: 200, description: 'Overview statistics calculated successfully' })
  async getOverviewStats(
    @Request() req: any,
    @Query('companyId') companyIdQuery?: string,
    @Query('vesselId') vesselId?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.inspectionsService.getOverviewStats(
      req.user,
      companyId,
      vesselId,
      fromDate,
      toDate,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get inspection detail by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Inspection ID' })
  @ApiResponse({ status: 200, description: 'Inspection found' })
  @ApiResponse({ status: 404, description: 'Inspection not found' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    return this.inspectionsService.findOne(req.user, id);
  }

  @Get(':id/report')
  @ApiOperation({ summary: 'Download inspection report PDF' })
  @ApiParam({ name: 'id', type: String, description: 'Inspection ID' })
  @ApiResponse({ status: 200, description: 'Inspection report PDF generated and downloaded' })
  @ApiResponse({ status: 404, description: 'Inspection not found' })
  async downloadReport(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Request() req: any,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.inspectionsService.downloadReport(req.user, id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update inspection metadata' })
  @ApiParam({ name: 'id', type: String, description: 'Inspection ID' })
  @ApiBody({ type: UpdateInspectionDto })
  @ApiResponse({ status: 200, description: 'Inspection updated successfully' })
  @ApiResponse({ status: 400, description: 'Inspection is closed and cannot be updated' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateInspectionDto: UpdateInspectionDto,
    @Request() req: any,
  ) {
    return this.inspectionsService.update(req.user, id, updateInspectionDto);
  }

  @Post(':id/answer')
  @ApiOperation({ summary: 'Save/Upsert a checklist answer' })
  @ApiParam({ name: 'id', type: String, description: 'Inspection ID' })
  @ApiBody({ type: SaveChecklistAnswerDto })
  @ApiResponse({ status: 200, description: 'Checklist answer saved successfully' })
  saveAnswer(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() saveChecklistAnswerDto: SaveChecklistAnswerDto,
    @Request() req: any,
  ) {
    return this.inspectionsService.saveAnswer(req.user, id, saveChecklistAnswerDto);
  }

  @Get(':id/answers')
  @ApiOperation({ summary: 'Get all answers for an inspection checklist' })
  @ApiParam({ name: 'id', type: String, description: 'Inspection ID' })
  @ApiResponse({ status: 200, description: 'List of checklist answers' })
  getAnswers(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    return this.inspectionsService.getAnswers(req.user, id);
  }

  @Get(':id/stats')
  @ApiOperation({ summary: 'Get completion statistics for checklist execution' })
  @ApiParam({ name: 'id', type: String, description: 'Inspection ID' })
  @ApiResponse({ status: 200, description: 'Statistics report' })
  getStats(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    return this.inspectionsService.getStats(req.user, id);
  }

  @Post(':id/close')
  @Roles(ROLES.SUPERINTENDENT, ROLES.FLEET_MANAGER, ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Close an inspection and finalize report' })
  @ApiParam({ name: 'id', type: String, description: 'Inspection ID' })
  @ApiBody({ type: CloseInspectionDto })
  @ApiResponse({ status: 200, description: 'Inspection closed successfully' })
  @ApiResponse({ status: 400, description: 'Cannot close: open defects exist' })
  close(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() closeInspectionDto: CloseInspectionDto,
    @Request() req: any,
  ) {
    return this.inspectionsService.close(req.user, id, closeInspectionDto);
  }

  @Delete(':id')
  @Roles(ROLES.FLEET_MANAGER, ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR)
  @ApiOperation({ summary: 'Soft delete an inspection draft' })
  @ApiParam({ name: 'id', type: String, description: 'Inspection ID' })
  @ApiResponse({ status: 200, description: 'Inspection deleted successfully' })
  remove(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    return this.inspectionsService.remove(req.user, id);
  }
}
