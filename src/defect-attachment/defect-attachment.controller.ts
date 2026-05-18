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
  HttpException,
  HttpStatus,
  ParseUUIDPipe,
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
import { DefectAttachmentService } from './defect-attachment.service';
import { CreateDefectAttachmentDto } from './dto/create-defect-attachment.dto';
import { UpdateDefectAttachmentDto } from './dto/update-defect-attachment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { companyIdRequired, userNotAuthenticated } from '../utils/constant';
import { extractCompanyId } from '../utils/common';

@ApiTags('Defect Attachments')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('defect-attachment')
export class DefectAttachmentController {
  constructor(
    private readonly defectAttachmentService: DefectAttachmentService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a new defect attachment' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiBody({ type: CreateDefectAttachmentDto })
  @ApiResponse({
    status: 201,
    description: 'Defect attachment created successfully',
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  create(
    @Body() createDefectAttachmentDto: CreateDefectAttachmentDto,
    @Request() req: any,
  ) {
    let uploadedById = req.user?.id;
    if (createDefectAttachmentDto.uploadedBy) {
      uploadedById = createDefectAttachmentDto.uploadedBy;
    }
    const companyId = extractCompanyId(req);
    return this.defectAttachmentService.create(
      req.user,
      createDefectAttachmentDto,
      uploadedById,
      companyId,
    );
  }

  @Get('defect/:defectId')
  @ApiOperation({ summary: 'Get all attachments for a defect' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'defectId', type: String, description: 'Defect ID' })
  @ApiResponse({
    status: 200,
    description: 'List of attachments retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  findAll(
    @Param('defectId', new ParseUUIDPipe()) defectId: string,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.defectAttachmentService.findAll(req.user, defectId, companyId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get defect attachment by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Attachment ID' })
  @ApiResponse({ status: 200, description: 'Attachment found successfully' })
  @ApiResponse({ status: 404, description: 'Attachment not found' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.defectAttachmentService.findOne(req.user, id, companyId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update defect attachment by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Attachment ID' })
  @ApiBody({ type: UpdateDefectAttachmentDto })
  @ApiResponse({ status: 200, description: 'Attachment updated successfully' })
  @ApiResponse({ status: 404, description: 'Attachment not found' })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - can only update your own attachments',
  })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateDefectAttachmentDto: UpdateDefectAttachmentDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    const userId = req.user?.id;
    if (!userId) {
      throw new HttpException(userNotAuthenticated, HttpStatus.UNAUTHORIZED);
    }
    return this.defectAttachmentService.update(
      req.user,
      id,
      companyId,
      updateDefectAttachmentDto,
      userId,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete defect attachment by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Attachment ID' })
  @ApiResponse({ status: 200, description: 'Attachment deleted successfully' })
  @ApiResponse({ status: 404, description: 'Attachment not found' })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - can only delete your own attachments',
  })
  delete(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const userId = req.user?.id;
    if (!userId) {
      throw new HttpException(userNotAuthenticated, HttpStatus.UNAUTHORIZED);
    }
    return this.defectAttachmentService.delete(req.user, id, userId);
  }
}
