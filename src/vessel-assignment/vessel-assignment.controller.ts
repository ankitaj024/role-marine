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
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { VesselAssignmentService } from './vessel-assignment.service';
import { CreateVesselAssignmentDto } from './dto/create-vessel-assignment.dto';
import { UpdateVesselAssignmentDto } from './dto/update-vessel-assignment.dto';
import { BulkReassignDto } from './dto/bulk-reassign.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { ROLES } from '../utils/roles.constant';
import { extractCompanyId, errorResponse } from '../utils/common';
import { companyIdRequired } from '../utils/constant';

@ApiTags('Vessel Assignments')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('vessel-assignment')
export class VesselAssignmentController {
  constructor(
    private readonly vesselAssignmentService: VesselAssignmentService,
  ) {}

  @Post()
  @Roles(
    ROLES.SUPER_ADMIN,
    ROLES.SYSTEM_ADMINISTRATOR,
    ROLES.HSSEQ_MANAGER_DPA,
    ROLES.HSSEQ,
  )
  @ApiOperation({ summary: 'Create a new vessel assignment' })
  @ApiBody({ type: CreateVesselAssignmentDto })
  @ApiResponse({ status: 201, description: 'Vessel assignment created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  create(
    @Request() req: any,
    @Body() createDto: CreateVesselAssignmentDto,
  ) {
    // Set the companyId if not explicitly provided or to overwrite with current context
    const companyId = extractCompanyId(req);
    if (!companyId) {
      return errorResponse(HttpStatus.BAD_REQUEST, companyIdRequired);
    }
    if (!createDto.companyId) {
      createDto.companyId = companyId;
    }
    return this.vesselAssignmentService.create(createDto, req.user);
  }

  @Get()
  @ApiOperation({ summary: 'Get all vessel assignments with pagination and filters' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Optional Company ID (Super Admin only)' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  @ApiQuery({ name: 'search', required: false, type: String, description: 'Search by vessel name' })
  @ApiQuery({ name: 'fleetId', required: false, type: String, description: 'Filter by Fleet ID' })
  @ApiQuery({ name: 'type', required: false, type: String, description: 'Filter by Vessel/Assignment Type' })
  @ApiQuery({ name: 'status', required: false, type: String, description: 'Filter by Status (ACTIVE, INACTIVE, ON_ASSIGNMENT)' })
  @ApiQuery({ name: 'responsibility', required: false, enum: ['COMPLETED', 'INCOMPLETE'], description: 'Filter by Responsibility status' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'], description: 'Sort by vessel name (default: asc)' })
  @ApiQuery({ name: 'fleetSortOrder', required: false, enum: ['asc', 'desc'], description: 'Sort by fleet name (default: asc)' })
  @ApiResponse({ status: 200, description: 'Assignments retrieved successfully' })
  findAll(
    @Request() req: any,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search = '',
    @Query('fleetId') fleetId?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('responsibility') responsibility?: string,
    @Query('sortOrder') sortOrder: 'asc' | 'desc' = 'asc',
    @Query('fleetSortOrder') fleetSortOrder: 'asc' | 'desc' = 'asc',
  ) {
    const companyId = extractCompanyId(req);
    const roleName = req.user?.role?.name || req.user?.role;
    if (!companyId && roleName !== ROLES.SUPER_ADMIN) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.vesselAssignmentService.findAll(
      req.user,
      companyId,
      page,
      limit,
      search,
      fleetId,
      type,
      status,
      responsibility,
      sortOrder,
      fleetSortOrder,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a vessel assignment by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Assignment ID' })
  @ApiResponse({ status: 200, description: 'Assignment found' })
  @ApiResponse({ status: 404, description: 'Assignment not found' })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    const roleName = req.user?.role?.name || req.user?.role;
    if (!companyId && roleName !== ROLES.SUPER_ADMIN) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.vesselAssignmentService.findOne(req.user, id, companyId);
  }

  @Patch(':id')
  @Roles(
    ROLES.SUPER_ADMIN,
    ROLES.SYSTEM_ADMINISTRATOR,
    ROLES.HSSEQ_MANAGER_DPA,
    ROLES.HSSEQ,
  )
  @ApiOperation({ summary: 'Update a vessel assignment by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Assignment ID' })
  @ApiBody({ type: UpdateVesselAssignmentDto })
  @ApiResponse({ status: 200, description: 'Assignment updated successfully' })
  @ApiResponse({ status: 404, description: 'Assignment not found' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateDto: UpdateVesselAssignmentDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    const roleName = req.user?.role?.name || req.user?.role;
    if (!companyId && roleName !== ROLES.SUPER_ADMIN) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.vesselAssignmentService.update(req.user, id, companyId, updateDto);
  }

  @Delete(':id')
  @Roles(
    ROLES.SUPER_ADMIN,
    ROLES.SYSTEM_ADMINISTRATOR,
    ROLES.HSSEQ_MANAGER_DPA,
    ROLES.HSSEQ,
  )
  @ApiOperation({ summary: 'Soft delete a vessel assignment by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Assignment ID' })
  @ApiResponse({ status: 200, description: 'Assignment deleted successfully' })
  @ApiResponse({ status: 404, description: 'Assignment not found' })
  delete(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    const roleName = req.user?.role?.name || req.user?.role;
    if (!companyId && roleName !== ROLES.SUPER_ADMIN) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.vesselAssignmentService.delete(req.user, id, companyId);
  }

  @Post('bulk-reassign')
  @Roles(
    ROLES.SUPER_ADMIN,
    ROLES.SYSTEM_ADMINISTRATOR,
    ROLES.HSSEQ_MANAGER_DPA,
    ROLES.HSSEQ,
  )
  @ApiOperation({ summary: 'Bulk reassign a role across all vessels in a fleet' })
  @ApiBody({ type: BulkReassignDto })
  @ApiResponse({ status: 200, description: 'Successfully reassigned roles' })
  bulkReassign(@Request() req: any, @Body() dto: BulkReassignDto) {
    const companyId = extractCompanyId(req);
    const roleName = req.user?.role?.name || req.user?.role;
    if (!companyId && roleName !== ROLES.SUPER_ADMIN) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.vesselAssignmentService.bulkReassign(req.user, companyId, dto);
  }

  @Get(':vesselId/history')
  @ApiOperation({ summary: 'Get assignment history for a specific vessel' })
  @ApiParam({ name: 'vesselId', type: String, description: 'Vessel ID' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  @ApiResponse({ status: 200, description: 'History retrieved successfully' })
  getHistory(
    @Param('vesselId', new ParseUUIDPipe()) vesselId: string,
    @Request() req: any,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ) {
    const companyId = extractCompanyId(req);
    const roleName = req.user?.role?.name || req.user?.role;
    if (!companyId && roleName !== ROLES.SUPER_ADMIN) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.vesselAssignmentService.getHistory(req.user, vesselId, companyId, page, limit);
  }
}