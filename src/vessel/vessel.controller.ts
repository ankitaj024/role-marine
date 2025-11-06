import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery, ApiBody } from '@nestjs/swagger';
import { VesselService } from './vessel.service';
import { CreateVesselDto } from './dto/create-vessel.dto';
import { UpdateVesselDto } from './dto/update-vessel.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@ApiTags('Vessels')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('vessel')
export class VesselController {
  constructor(private readonly vesselService: VesselService) {}

  @Roles('COMPANY')
  @Post()
  @ApiOperation({ summary: 'Create a new vessel' })
  @ApiBody({ type: CreateVesselDto })
  @ApiResponse({ status: 201, description: 'Vessel created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  create(@Body() createVesselDto: CreateVesselDto) {
    return this.vesselService.create(createVesselDto);
  }

  @Roles('COMPANY')
  @Get()
  @ApiOperation({ summary: 'Get all vessels for a company (pagination & search)' })
  @ApiQuery({ name: 'companyId', required: true, type: String, description: 'Company ID to filter vessels by' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number', example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Items per page', example: 10 })
  @ApiQuery({ name: 'search', required: false, type: String, description: 'Search term (name or imo)' })
  @ApiResponse({ status: 200, description: 'List of vessels retrieved successfully' })
  findAll(
    @Query('companyId') companyId: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query('search') search: string = ''
  ) {
    return this.vesselService.findAll(companyId, page, limit, search);
  }

  @Roles('COMPANY')
  @Get(':id')
  @ApiOperation({ summary: 'Get vessel by ID and company' })
  @ApiParam({ name: 'id', type: String, description: 'Vessel ID' })
  @ApiQuery({ name: 'companyId', required: true, type: String, description: 'Company ID to check vessel belongs to' })
  @ApiResponse({ status: 200, description: 'Vessel found successfully' })
  @ApiResponse({ status: 404, description: 'Vessel not found' })
  findOne(
    @Param('id') id: string,
    @Query('companyId') companyId: string
  ) {
    return this.vesselService.findOne(id, companyId);
  }

  @Roles('COMPANY')
  @Patch(':id')
  @ApiOperation({ summary: 'Update vessel by ID and company' })
  @ApiParam({ name: 'id', type: String, description: 'Vessel ID' })
  @ApiQuery({ name: 'companyId', required: true, type: String, description: 'Company ID to check vessel belongs to' })
  @ApiBody({ type: UpdateVesselDto })
  @ApiResponse({ status: 200, description: 'Vessel updated successfully' })
  @ApiResponse({ status: 404, description: 'Vessel not found' })
  update(
    @Param('id') id: string,
    @Query('companyId') companyId: string,
    @Body() updateVesselDto: UpdateVesselDto
  ) {
    return this.vesselService.update(id, companyId, updateVesselDto);
  }

  @Roles('COMPANY')
  @Delete(':id')
  @ApiOperation({ summary: 'Delete vessel by ID and company' })
  @ApiParam({ name: 'id', type: String, description: 'Vessel ID' })
  @ApiQuery({ name: 'companyId', required: true, type: String, description: 'Company ID to check vessel belongs to' })
  @ApiResponse({ status: 200, description: 'Vessel deleted successfully' })
  @ApiResponse({ status: 404, description: 'Vessel not found' })
  delete(
    @Param('id') id: string,
    @Query('companyId') companyId: string
  ) {
    return this.vesselService.delete(id, companyId);
  }
}
