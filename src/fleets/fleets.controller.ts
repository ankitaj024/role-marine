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
  Request,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { FleetsService } from './fleets.service';
import { CreateFleetDto } from './dto/create-fleet.dto';
import { UpdateFleetDto } from './dto/update-fleet.dto';
import { companyIdRequired } from '../utils/constant';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { ROLES } from '../utils/roles.constant';
import { extractCompanyId } from '../utils/common';

@ApiTags('Fleets')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('fleets')
export class FleetsController {
  constructor(private readonly fleetsService: FleetsService) {}

  @Post()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR)
  @ApiOperation({ summary: 'Create a new fleet' })
  @ApiResponse({ status: 201, description: 'Fleet created successfully' })
  create(@Body() createFleetDto: CreateFleetDto, @Request() req: any) {
    return this.fleetsService.create(req.user, createFleetDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all fleets (filtered by company)' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: ['asc', 'desc'],
    description: 'Sort by name order (default: asc)',
  })
  findAll(
    @Request() req: any,
    @Query('search') search?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit?: number,
    @Query('sortOrder', new DefaultValuePipe('asc')) sortOrder?: 'asc' | 'desc',
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.fleetsService.findAll(req.user, companyId, search, page, limit, sortOrder);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get fleet by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  findOne(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.fleetsService.findOne(req.user, id, companyId);
  }

  @Patch(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR)
  @ApiOperation({ summary: 'Update fleet' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateFleetDto: UpdateFleetDto,
    @Request() req: any,
  ) {
    return this.fleetsService.update(req.user, id, updateFleetDto);
  }

  @Delete(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR)
  @ApiOperation({ summary: 'Delete fleet' })
  remove(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    return this.fleetsService.remove(req.user, id);
  }
}
