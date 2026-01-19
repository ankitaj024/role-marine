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

@ApiTags('Vessels')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER-ADMIN', 'system administrator')
@Controller('vessel')
export class VesselController {
  constructor(private readonly vesselService: VesselService) { }
  @Post()
  @ApiOperation({ summary: 'Create a new vessel' })
  @ApiBody({ type: CreateVesselDto })
  @ApiResponse({ status: 201, description: 'Vessel created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  create(@Body() createVesselDto: CreateVesselDto) {
    return this.vesselService.create(createVesselDto);
  }

  @Post('upload-csv')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiQuery({
    name: 'companyId',
    type: String,
    required: true,
    description: 'Company ID to assign all vessels',
  })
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
  @ApiOperation({ summary: 'Upload CSV to bulk create vessels' })
  async uploadCsv(
    @UploadedFile() file: any,
    @Query('companyId') companyId: string,
  ) {
    if (!companyId) {
      return errorResponse(400, 'companyId is required');
    }

    if (
      !file ||
      !['text/csv', 'application/vnd.ms-excel'].includes(file.mimetype)
    ) {
      return errorResponse(400, 'Only CSV files are accepted');
    }

    return this.vesselService.createFromCsv(file, companyId);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all vessels for a company (pagination & search)',
  })
  @ApiQuery({
    name: 'companyId',
    required: true,
    type: String,
    description: 'Company ID to filter vessels by',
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
  @ApiResponse({
    status: 200,
    description: 'List of vessels retrieved successfully',
  })
  findAll(
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search = '',
  ) {
    return this.vesselService.findAll(companyId, page, limit, search);
  }

  @Get('assigned-to/:userId')
  @ApiOperation({
    summary: 'Get all vessels assigned to a specific user',
  })
  @ApiParam({
    name: 'userId',
    required: true,
    type: String,
    description: 'User ID to filter vessels by assignment',
  })
  @ApiQuery({
    name: 'companyId',
    required: true,
    type: String,
    description: 'Company ID to filter vessels by',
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
  @ApiResponse({
    status: 200,
    description: 'List of assigned vessels retrieved successfully',
  })
  findAssignedToUser(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search = '',
  ) {
    return this.vesselService.findAssignedToUser(userId, companyId, page, limit, search);
  }


  @Get(':id')
  @ApiOperation({ summary: 'Get vessel by ID and company' })
  @ApiParam({ name: 'id', type: String, description: 'Vessel ID' })
  @ApiQuery({
    name: 'companyId',
    required: true,
    type: String,
    description: 'Company ID to check vessel belongs to',
  })
  @ApiResponse({ status: 200, description: 'Vessel found successfully' })
  @ApiResponse({ status: 404, description: 'Vessel not found' })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
  ) {
    return this.vesselService.findOne(id, companyId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update vessel by ID and company' })
  @ApiParam({ name: 'id', type: String, description: 'Vessel ID' })
  @ApiQuery({
    name: 'companyId',
    required: true,
    type: String,
    description: 'Company ID to check vessel belongs to',
  })
  @ApiBody({ type: UpdateVesselDto })
  @ApiResponse({ status: 200, description: 'Vessel updated successfully' })
  @ApiResponse({ status: 404, description: 'Vessel not found' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Body() updateVesselDto: UpdateVesselDto,
  ) {
    return this.vesselService.update(id, companyId, updateVesselDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete vessel by ID and company' })
  @ApiParam({ name: 'id', type: String, description: 'Vessel ID' })
  @ApiQuery({
    name: 'companyId',
    required: true,
    type: String,
    description: 'Company ID to check vessel belongs to',
  })
  @ApiResponse({ status: 200, description: 'Vessel deleted successfully' })
  @ApiResponse({ status: 404, description: 'Vessel not found' })
  delete(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Request() req: any,
  ) {
    const role = req.user.role;
    return this.vesselService.delete(id, companyId, role);
  }
}
