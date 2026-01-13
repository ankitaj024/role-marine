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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { DefectStatus, DefectSeverity } from '@prisma/client';

import { FileInterceptor } from '@nestjs/platform-express';
import { errorResponse } from 'src/utils/common';
import { ImportDefectDto } from './dto/import-defect.dto';

@ApiTags('Defects')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('defect')
export class DefectController {
  constructor(private readonly defectService: DefectService) { }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Post()
  @ApiOperation({ summary: 'Create a new defect' })
  @ApiBody({ type: CreateDefectDto })
  @ApiResponse({ status: 201, description: 'Defect created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  create(@Body() createDefectDto: CreateDefectDto, @Request() req: any) {
    // Set createdById from authenticated user if not provided
    if (!createDefectDto.createdById && req.user?.id) {
      createDefectDto.createdById = req.user.id;
    }
    // Set companyId from authenticated user if not provided
    if (!createDefectDto.companyId && req.user?.companyId) {
      createDefectDto.companyId = req.user.companyId;
    }
    return this.defectService.create(createDefectDto);
  }

  @Post('upload-csv')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload CSV to bulk create defects' })
  @ApiBody({ type: ImportDefectDto })
  @ApiResponse({ status: 201, description: 'Defects created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  async uploadCsv(
    @UploadedFile() file: any,
    @Body() importDefectDto: ImportDefectDto,
    @Request() req: any,
  ) {
    if (!file || !['text/csv', 'application/vnd.ms-excel'].includes(file.mimetype)) {
      return errorResponse(400, 'Only CSV files are accepted');
    }
    // Use authenticated user ID
    return this.defectService.createFromCsv(file, importDefectDto.companyId, importDefectDto.vesselId);
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Get()
  @ApiOperation({
    summary: 'Get all defects for a company (pagination & search)',
  })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Company ID to filter defects by',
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
  @ApiResponse({
    status: 200,
    description: 'List of defects retrieved successfully',
  })
  findAll(
    @Request() req: any,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('companyId') companyId?: string,
    @Query('vesselId') vesselId?: string,
    @Query('search') search: string = '',
    @Query('status') status?: DefectStatus,
    @Query('severity') severity?: DefectSeverity,
  ) {
    const role = req.user.role;
    // Use companyId from authenticated user if not provided
    if (!companyId && req.user?.companyId) {
      companyId = req.user.companyId;
    }
    return this.defectService.findAll(
      companyId || '',
      vesselId,
      page,
      limit,
      search,
      status,
      severity,
      role,
    );
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Get(':id')
  @ApiOperation({ summary: 'Get defect by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Defect ID' })
  @ApiResponse({ status: 200, description: 'Defect found successfully' })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Request() req: any,
  ) {
    const role = req.user.role;
    return this.defectService.findOne(id, role);
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Patch(':id')
  @ApiOperation({ summary: 'Update defect by ID and company' })
  @ApiParam({ name: 'id', type: String, description: 'Defect ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Company ID to check defect belongs to',
  })
  @ApiBody({ type: UpdateDefectDto })
  @ApiResponse({ status: 200, description: 'Defect updated successfully' })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Body() updateDefectDto: UpdateDefectDto,
    @Request() req: any,
  ) {
    const role = req.user.role;
    // Use companyId from authenticated user if not provided
    if (!companyId && req.user?.companyId) {
      companyId = req.user.companyId;
    }
    // Pass the authenticated user ID for status history tracking
    const changedByUserId = req.user?.id;
    return this.defectService.update(
      id,
      companyId,
      updateDefectDto,
      changedByUserId,
      role,
    );
  }

  @Roles('SUPER-ADMIN', 'system administrator')
  @Delete(':id')
  @ApiOperation({ summary: 'Delete defect by ID and company' })
  @ApiParam({ name: 'id', type: String, description: 'Defect ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Company ID to check defect belongs to',
  })
  @ApiResponse({ status: 200, description: 'Defect deleted successfully' })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  delete(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Request() req: any,
  ) {
    const role = req.user.role;
    // Use companyId from authenticated user if not provided
    if (!companyId && req.user?.companyId) {
      companyId = req.user.companyId;
    }
    return this.defectService.delete(id, companyId, role);
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Get('export/csv')
  @ApiOperation({ summary: 'Export defects to CSV' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Company ID to filter defects by',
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
  @Header('Content-Type', 'text/csv')
  @Header('Content-Disposition', 'attachment; filename="defects.csv"')
  export(
    @Request() req: any,
    @Query('companyId') companyId?: string,
    @Query('vesselId') vesselId?: string,
    @Query('search') search: string = '',
    @Query('status') status?: DefectStatus,
    @Query('severity') severity?: DefectSeverity,
  ) {
    const role = req.user.role;
    // Use companyId from authenticated user if not provided
    if (!companyId && req.user?.companyId) {
      companyId = req.user.companyId;
    }
    return this.defectService.export(
      companyId || '',
      vesselId,
      search,
      status,
      severity,
      role,
    );
  }
}
