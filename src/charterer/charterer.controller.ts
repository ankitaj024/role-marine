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
  Request,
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
import { ChartererService } from './charterer.service';
import { CreateChartererDto } from './dto/create-charterer.dto';
import { UpdateChartererDto } from './dto/update-charterer.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { companyIdRequired } from '../utils/constant';
import { extractCompanyId } from '../utils/common';

@ApiTags('Charterers')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('charterer')
export class ChartererController {
  constructor(private readonly chartererService: ChartererService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new charterer' })
  @ApiBody({ type: CreateChartererDto })
  @ApiResponse({ status: 201, description: 'Charterer created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  create(@Body() createChartererDto: CreateChartererDto) {
    return this.chartererService.create(createChartererDto);
  }

  @Get()
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiOperation({
    summary: 'Get all charterers for a company (pagination & search)',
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
    @Request() req: any,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search = '',
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.chartererService.findAll(companyId, page, limit, search);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get charterer by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Charterer ID' })
  @ApiResponse({ status: 200, description: 'Charterer found successfully' })
  @ApiResponse({ status: 404, description: 'Charterer not found' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.chartererService.findOne(id, companyId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update charterer by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Charterer ID' })
  @ApiBody({ type: UpdateChartererDto })
  @ApiResponse({ status: 200, description: 'Charterer updated successfully' })
  @ApiResponse({ status: 404, description: 'Charterer not found' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateChartererDto: UpdateChartererDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    return this.chartererService.update(id, companyId, updateChartererDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete charterer by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Charterer ID' })
  @ApiResponse({ status: 200, description: 'Charterer deleted successfully' })
  @ApiResponse({ status: 404, description: 'Charterer not found' })
  delete(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.chartererService.delete(id);
  }
}
