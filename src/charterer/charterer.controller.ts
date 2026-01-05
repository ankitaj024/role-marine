import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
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
import { ChartererService } from './charterer.service';
import { CreateChartererDto } from './dto/create-charterer.dto';
import { UpdateChartererDto } from './dto/update-charterer.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@ApiTags('Charterers')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER-ADMIN', 'system administrator')
@Controller('charterer')
export class ChartererController {
  constructor(private readonly chartererService: ChartererService) { }

  @Post()
  @ApiOperation({ summary: 'Create a new charterer' })
  @ApiBody({ type: CreateChartererDto })
  @ApiResponse({ status: 201, description: 'Charterer created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  create(@Body() createChartererDto: CreateChartererDto) {
    return this.chartererService.create(createChartererDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all charterers for a company (pagination & search)',
  })
  @ApiQuery({
    name: 'companyId',
    required: true,
    type: String,
    description: 'Company ID to filter charterers by',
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
    description: 'Search term (name)',
  })
  @ApiResponse({
    status: 200,
    description: 'List of charterers retrieved successfully',
  })
  findAll(
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search: string = '',
  ) {
    return this.chartererService.findAll(companyId, page, limit, search);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get charterer by ID and company' })
  @ApiParam({ name: 'id', type: String, description: 'Charterer ID' })
  @ApiQuery({
    name: 'companyId',
    required: true,
    type: String,
    description: 'Company ID to check charterer belongs to',
  })
  @ApiResponse({ status: 200, description: 'Charterer found successfully' })
  @ApiResponse({ status: 404, description: 'Charterer not found' })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
  ) {
    return this.chartererService.findOne(id, companyId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update charterer by ID and company' })
  @ApiParam({ name: 'id', type: String, description: 'Charterer ID' })
  @ApiQuery({
    name: 'companyId',
    required: true,
    type: String,
    description: 'Company ID to check charterer belongs to',
  })
  @ApiBody({ type: UpdateChartererDto })
  @ApiResponse({ status: 200, description: 'Charterer updated successfully' })
  @ApiResponse({ status: 404, description: 'Charterer not found' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Body() updateChartererDto: UpdateChartererDto,
  ) {
    return this.chartererService.update(id, companyId, updateChartererDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete charterer by ID and company' })
  @ApiParam({ name: 'id', type: String, description: 'Charterer ID' })
  @ApiQuery({
    name: 'companyId',
    required: true,
    type: String,
    description: 'Company ID to check charterer belongs to',
  })
  @ApiResponse({ status: 200, description: 'Charterer deleted successfully' })
  @ApiResponse({ status: 404, description: 'Charterer not found' })
  delete(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
  ) {
    return this.chartererService.delete(id, companyId);
  }
}

