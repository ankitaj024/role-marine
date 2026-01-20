import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, Request, HttpException, HttpStatus, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery, ApiBody } from '@nestjs/swagger';
import { DefectAttachmentService } from './defect-attachment.service';
import { CreateDefectAttachmentDto } from './dto/create-defect-attachment.dto';
import { UpdateDefectAttachmentDto } from './dto/update-defect-attachment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@ApiTags('Defect Attachments')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('defect-attachment')
export class DefectAttachmentController {
  constructor(private readonly defectAttachmentService: DefectAttachmentService) { }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Post()
  @ApiOperation({ summary: 'Create a new defect attachment' })
  @ApiBody({ type: CreateDefectAttachmentDto })
  @ApiResponse({ status: 201, description: 'Defect attachment created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  create(@Body() createDefectAttachmentDto: CreateDefectAttachmentDto, @Request() req: any) {
    let uploadedById = req.user?.id;
    if(createDefectAttachmentDto.uploadedBy){
      uploadedById = createDefectAttachmentDto.uploadedBy;
    }
    return this.defectAttachmentService.create(createDefectAttachmentDto, uploadedById);
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Get('defect/:defectId')
  @ApiOperation({ summary: 'Get all attachments for a defect' })
  @ApiParam({ name: 'defectId', type: String, description: 'Defect ID' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Company ID to verify defect belongs to company' })
  @ApiResponse({ status: 200, description: 'List of attachments retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  findAll(
    @Param('defectId', new ParseUUIDPipe()) defectId: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Request() req: any
  ) {
    // Use companyId from authenticated user if not provided
    if (!companyId && req.user?.companyId) {
      companyId = req.user.companyId;
    }
    return this.defectAttachmentService.findAll(defectId, companyId);
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Get(':id')
  @ApiOperation({ summary: 'Get defect attachment by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Attachment ID' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Company ID to verify defect belongs to company' })
  @ApiResponse({ status: 200, description: 'Attachment found successfully' })
  @ApiResponse({ status: 404, description: 'Attachment not found' })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId') companyId: string,
    @Request() req: any
  ) {
    // Use companyId from authenticated user if not provided
    if (!companyId && req.user?.companyId) {
      companyId = req.user.companyId;
    }
    return this.defectAttachmentService.findOne(id, companyId);
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Patch(':id',)
  @ApiOperation({ summary: 'Update defect attachment by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Attachment ID' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Company ID to verify defect belongs to company' })
  @ApiBody({ type: UpdateDefectAttachmentDto })
  @ApiResponse({ status: 200, description: 'Attachment updated successfully' })
  @ApiResponse({ status: 404, description: 'Attachment not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - can only update your own attachments' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Body() updateDefectAttachmentDto: UpdateDefectAttachmentDto,
    @Request() req: any
  ) {
    // Use companyId from authenticated user if not provided
    if (!companyId && req.user?.companyId) {
      companyId = req.user.companyId;
    }
    const userId = req.user?.id;
    if (!userId) {
      throw new HttpException('User not authenticated', HttpStatus.UNAUTHORIZED);
    }
    return this.defectAttachmentService.update(id, companyId, updateDefectAttachmentDto, userId);
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Delete(':id')
  @ApiOperation({ summary: 'Delete defect attachment by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Attachment ID' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Company ID to verify defect belongs to company' })
  @ApiResponse({ status: 200, description: 'Attachment deleted successfully' })
  @ApiResponse({ status: 404, description: 'Attachment not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - can only delete your own attachments' })
  delete(
    @Param('id', new ParseUUIDPipe() ) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Request() req: any
  ) {
    // Use companyId from authenticated user if not provided
    if (!companyId && req.user?.companyId) {
      companyId = req.user.companyId;
    }
    const userId = req.user?.id;
    if (!userId) {
      throw new HttpException('User not authenticated', HttpStatus.UNAUTHORIZED);
    }
    return this.defectAttachmentService.delete(id, companyId, userId);
  }
}

