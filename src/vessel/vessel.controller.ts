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
  UseInterceptors,
  UploadedFile,
  ParseUUIDPipe,
  Request,
  ParseIntPipe,
  DefaultValuePipe,
  HttpException,
  HttpStatus,
  Header,
  StreamableFile,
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
import { VesselService } from './vessel.service';
import { CreateVesselDto } from './dto/create-vessel.dto';
import { UpdateVesselDto } from './dto/update-vessel.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { errorResponse } from 'src/utils/common';
import { companyIdRequired, onlyCsvOrExcelAccepted } from '../utils/constant';
import { extractCompanyId } from '../utils/common';
import { ROLES } from '../utils/roles.constant';

@ApiTags('Vessels')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('vessel')
export class VesselController {
  constructor(private readonly vesselService: VesselService) {}

  @Post()
  @Roles(ROLES.SYSTEM_ADMINISTRATOR)
  @ApiOperation({ summary: 'Create a new vessel' })
  @ApiBody({ type: CreateVesselDto })
  @ApiResponse({ status: 201, description: 'Vessel created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  create(@Request() req: any, @Body() createVesselDto: CreateVesselDto) {
    return this.vesselService.create(req.user, createVesselDto);
  }

  @Post('bulk-upload')
  @Roles(ROLES.SYSTEM_ADMINISTRATOR)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiOperation({ summary: 'Upload Excel to bulk create vessels' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  async uploadCsv(@UploadedFile() file: any, @Request() req: any) {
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

    return this.vesselService.createFromCsv(req.user, file, companyId);
  }

  @Get('export')
  @Roles(
    ROLES.SUPERINTENDENT,
    ROLES.FLEET_MANAGER,
    ROLES.SENIOR_MANAGEMENT,
    ROLES.SYSTEM_ADMINISTRATOR,
    ROLES.HSSEQ,
  )
  @ApiOperation({ summary: 'Export all vessels to Excel (.xlsx)' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({
    status: 200,
    description: 'Excel file downloaded successfully',
  })
  @Header(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @Header('Content-Disposition', 'attachment; filename="vessels.xlsx"')
  async exportToExcel(@Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    const buffer = await this.vesselService.exportToExcel(req.user, companyId);
    return new StreamableFile(Uint8Array.from(buffer));
  }

  @Get()
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiOperation({
    summary: 'Get all vessels for a company (pagination & search)',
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
    description: 'Search term (name or imo)',
  })
  @ApiQuery({
    name: 'fleetId',
    required: false,
    type: String,
    description: 'Filter by Fleet ID',
  })
  @ApiQuery({
    name: 'sortByName',
    required: false,
    enum: ['asc', 'desc'],
    description: 'Sort by vessel name (asc or desc)',
    example: 'asc',
  })
  @ApiResponse({
    status: 200,
    description: 'List of vessels retrieved successfully',
  })
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Request() req: any,
    @Query('search') search = '',
    @Query('fleetId') fleetId?: string,
    @Query('sortByName') sortByName: 'asc' | 'desc' = 'asc',
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.vesselService.findAll(
      req.user,
      companyId,
      page,
      limit,
      search,
      fleetId,
      sortByName,
    );
  }

  @Get('assigned-to/:userId')
  @ApiOperation({ summary: 'Get all vessels assigned to a specific user' })
  @ApiParam({
    name: 'userId',
    required: true,
    type: String,
    description: 'User ID to filter vessels by assignment',
  })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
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
    description: 'Search term (name or imo)',
  })
  @ApiQuery({
    name: 'sortByName',
    required: false,
    enum: ['asc', 'desc'],
    description: 'Sort by vessel name (asc or desc)',
    example: 'asc',
  })
  @ApiResponse({
    status: 200,
    description: 'List of assigned vessels retrieved successfully',
  })
  findAssignedToUser(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Request() req: any,
    @Query('search') search = '',
    @Query('sortByName') sortByName: 'asc' | 'desc' = 'asc',
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.vesselService.findAssignedToUser(
      req.user,
      userId,
      companyId,
      page,
      limit,
      search,
      sortByName,
    );
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get vessel stats for dashboard cards' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiQuery({
    name: 'id',
    required: false,
    type: String,
    description: 'Vessel ID (required for roles other than fleet manager, superintendent, vessel staff)',
  })
  @ApiResponse({
    status: 200,
    description: 'Vessel stats retrieved successfully',
  })
  getVesselStats(
    @Query('id') id: string,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    const role = req.user.role;
    const userId = req.user.id;
    return this.vesselService.getVesselStats(req.user, companyId, role, userId, id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get vessel by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Vessel ID' })
  @ApiResponse({ status: 200, description: 'Vessel found successfully' })
  @ApiResponse({ status: 404, description: 'Vessel not found' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.vesselService.findOne(req.user, id, companyId);
  }

  @Patch(':id')
  @Roles(ROLES.SYSTEM_ADMINISTRATOR)
  @ApiOperation({ summary: 'Update vessel by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Vessel ID' })
  @ApiBody({ type: UpdateVesselDto })
  @ApiResponse({ status: 200, description: 'Vessel updated successfully' })
  @ApiResponse({ status: 404, description: 'Vessel not found' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateVesselDto: UpdateVesselDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    return this.vesselService.update(req.user, id, companyId, updateVesselDto);
  }

  @Delete(':id')
  @Roles(ROLES.SYSTEM_ADMINISTRATOR)
  @ApiOperation({ summary: 'Delete vessel by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Vessel ID' })
  @ApiResponse({ status: 200, description: 'Vessel deleted successfully' })
  @ApiResponse({ status: 404, description: 'Vessel not found' })
  delete(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const role = req.user.role;
    return this.vesselService.delete(req.user, id, role);
  }
}
