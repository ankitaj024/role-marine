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
  UploadedFile,
  UseInterceptors,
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
  ApiConsumes,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { ROLES } from '../utils/roles.constant';
import { extractCompanyId, errorResponse } from '../utils/common';
import {
  companyIdRequired,
  pleaseUploadSpreadsheetFile,
  onlyExcelSpreadsheetAccepted,
} from '../utils/constant';
import { TemplatesService } from './templates.service';
import { TemplateImportService } from './services/template-import.service';
import { CreateTemplateDto } from './dto/create-template.dto';
import { UpdateTemplateDto } from './dto/update-template.dto';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { CreateSubsectionDto } from './dto/create-subsection.dto';
import { UpdateSubsectionDto } from './dto/update-subsection.dto';
import { CreateSubSubsectionDto } from './dto/create-sub-subsection.dto';
import { UpdateSubSubsectionDto } from './dto/update-sub-subsection.dto';
import { PublishTemplateDto } from './dto/publish-template.dto';
import { TemplateStatus } from '@prisma/client';

@ApiTags('Inspection Templates')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('templates')
export class TemplatesController {
  constructor(
    private readonly templatesService: TemplatesService,
    private readonly templateImportService: TemplateImportService,
  ) {}

  // ── 1. CREATE DRAFT TEMPLATE ──────────────────────────────────────
  @Post()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Create a new draft template' })
  @ApiBody({ type: CreateTemplateDto })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  create(@Body() createTemplateDto: CreateTemplateDto, @Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      return errorResponse(HttpStatus.BAD_REQUEST, companyIdRequired);
    }
    return this.templatesService.create(req.user, createTemplateDto, companyId);
  }

  // ── 2. GET ALL TEMPLATES (PAGINATED) ──────────────────────────────
  @Get()
  @ApiOperation({ summary: 'Get all inspection templates (paginated)' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'category', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, enum: TemplateStatus })
  @ApiQuery({
    name: 'roleId',
    required: false,
    type: String,
    description: 'Optional Role ID to filter templates by role',
  })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({
    status: 200,
    description: 'List of templates retrieved successfully',
  })
  findAll(
    @Request() req: any,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search', new DefaultValuePipe('')) search: string,
    @Query('category') category?: string,
    @Query('status') status?: TemplateStatus,
    @Query('roleId') roleId?: string,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.findAll(
      req.user,
      companyId,
      search,
      page,
      limit,
      category,
      status,
      roleId,
    );
  }

  // ── 3. GET SINGLE TEMPLATE WITH TREE ──────────────────────────────
  @Get(':id')
  @ApiOperation({
    summary:
      'Get details of a single template with full sections/questions tree',
  })
  @ApiParam({ name: 'id', type: String, description: 'Template UUID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({
    status: 200,
    description: 'Template details retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'Template not found' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.findOne(req.user, id, companyId);
  }

  // ── 3.1. UPDATE TEMPLATE ──────────────────────────────────────────
  @Patch(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Update a draft template' })
  @ApiParam({ name: 'id', type: String, description: 'Template UUID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiBody({ type: UpdateTemplateDto })
  @ApiResponse({ status: 200, description: 'Template updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateTemplateDto: UpdateTemplateDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.update(
      req.user,
      id,
      updateTemplateDto,
      companyId,
    );
  }

  // ── 4. PUBLISH TEMPLATE ──────────────────────────────────────────
  @Post(':id/publish')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Publish a draft template' })
  @ApiParam({ name: 'id', type: String, description: 'Template UUID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiBody({ type: PublishTemplateDto, required: false })
  @ApiResponse({ status: 200, description: 'Template published successfully' })
  publish(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() publishTemplateDto: PublishTemplateDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.publish(req.user, id, companyId, publishTemplateDto);
  }

  // ── 5. ARCHIVE TEMPLATE ──────────────────────────────────────────
  @Post(':id/archive')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Archive a template' })
  @ApiParam({ name: 'id', type: String, description: 'Template UUID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 200, description: 'Template archived successfully' })
  archive(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.archive(req.user, id, companyId);
  }

  // ── 6. CLONE TEMPLATE (DEEP COPY) ─────────────────────────────────
  @Post(':id/clone')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Deep clone a template as a new draft' })
  @ApiParam({ name: 'id', type: String, description: 'Template UUID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 201, description: 'Template cloned successfully' })
  clone(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.clone(req.user, id, companyId);
  }

  // ── 7. ADD QUESTION TO SECTION ────────────────────────────────────
  @Post(':id/questions')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Add a new question to a template section' })
  @ApiParam({ name: 'id', type: String, description: 'Template UUID' })
  @ApiBody({ type: CreateQuestionDto })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 201, description: 'Question created successfully' })
  addQuestion(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() createQuestionDto: CreateQuestionDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.addQuestion(
      req.user,
      id,
      createQuestionDto,
      companyId,
    );
  }

  // ── 8. UPDATE QUESTION ───────────────────────────────────────────
  @Patch(':templateId/questions/:qid')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Update a specific template question' })
  @ApiParam({ name: 'templateId', type: String, description: 'Template UUID' })
  @ApiParam({ name: 'qid', type: String, description: 'Question UUID' })
  @ApiBody({ type: UpdateQuestionDto })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 200, description: 'Question updated successfully' })
  updateQuestion(
    @Param('templateId', new ParseUUIDPipe()) templateId: string,
    @Param('qid', new ParseUUIDPipe()) qid: string,
    @Body() updateQuestionDto: UpdateQuestionDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.updateQuestion(
      req.user,
      templateId,
      qid,
      updateQuestionDto,
      companyId,
    );
  }

  // ── 9. SOFT-DISABLE QUESTION ─────────────────────────────────────
  @Delete(':templateId/questions/:qid')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Deactivate / Soft-delete a question' })
  @ApiParam({ name: 'templateId', type: String, description: 'Template UUID' })
  @ApiParam({ name: 'qid', type: String, description: 'Question UUID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({
    status: 200,
    description: 'Question deactivated successfully',
  })
  deleteQuestion(
    @Param('templateId', new ParseUUIDPipe()) templateId: string,
    @Param('qid', new ParseUUIDPipe()) qid: string,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.deleteQuestion(
      req.user,
      templateId,
      qid,
      companyId,
    );
  }

  // ── 10. EXCEL XLSX SPREADSHEET IMPORT ─────────────────────────────
  @Post('import')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Excel file (.xlsx, .xls) containing sections and questions template',
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Import sections and questions from Excel (.xlsx) file and create template on the fly',
  })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({
    status: 201,
    description: 'Spreadsheet imported successfully, template created',
  })
  async importXlsx(
    @UploadedFile() file: any,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      return errorResponse(HttpStatus.BAD_REQUEST, companyIdRequired);
    }

    if (!file) {
      return errorResponse(
        HttpStatus.BAD_REQUEST,
        pleaseUploadSpreadsheetFile,
      );
    }

    const acceptedMimeTypes = [
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];

    if (!acceptedMimeTypes.includes(file.mimetype)) {
      return errorResponse(
        HttpStatus.BAD_REQUEST,
        onlyExcelSpreadsheetAccepted,
      );
    }

    return this.templateImportService.importFromXlsx(
      req.user,
      companyId,
      file.buffer,
    );
  }

  // ── SECTION ENDPOINTS ─────────────────────────────────────────────
  @Post(':id/sections')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Add a new section to a template' })
  @ApiParam({ name: 'id', type: String, description: 'Template UUID' })
  @ApiBody({ type: CreateSectionDto })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 201, description: 'Section created successfully' })
  addSection(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() createSectionDto: CreateSectionDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.addSection(
      req.user,
      id,
      createSectionDto,
      companyId,
    );
  }

  // ── PATCH SECTION ─────────────────────────────────────────────────
  @Patch(':templateId/sections/:sid')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Update a specific template section' })
  @ApiParam({ name: 'templateId', type: String, description: 'Template UUID' })
  @ApiParam({ name: 'sid', type: String, description: 'Section UUID' })
  @ApiBody({ type: UpdateSectionDto })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 200, description: 'Section updated successfully' })
  updateSection(
    @Param('templateId', new ParseUUIDPipe()) templateId: string,
    @Param('sid', new ParseUUIDPipe()) sid: string,
    @Body() updateSectionDto: UpdateSectionDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.updateSection(
      req.user,
      templateId,
      sid,
      updateSectionDto,
      companyId,
    );
  }

  // ── DELETE SECTION ────────────────────────────────────────────────
  @Delete(':templateId/sections/:sid')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Soft-delete a section and its cascade items' })
  @ApiParam({ name: 'templateId', type: String, description: 'Template UUID' })
  @ApiParam({ name: 'sid', type: String, description: 'Section UUID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 200, description: 'Section deleted successfully' })
  deleteSection(
    @Param('templateId', new ParseUUIDPipe()) templateId: string,
    @Param('sid', new ParseUUIDPipe()) sid: string,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.deleteSection(
      req.user,
      templateId,
      sid,
      companyId,
    );
  }

  // ── SUBSECTION ENDPOINTS ──────────────────────────────────────────
  @Post(':id/subsections')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Add a new subsection to a section' })
  @ApiParam({ name: 'id', type: String, description: 'Template UUID' })
  @ApiBody({ type: CreateSubsectionDto })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 201, description: 'Subsection created successfully' })
  addSubsection(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() createSubsectionDto: CreateSubsectionDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.addSubsection(
      req.user,
      id,
      createSubsectionDto,
      companyId,
    );
  }

  // ── PATCH SUBSECTION ──────────────────────────────────────────────
  @Patch(':templateId/subsections/:subid')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Update a specific template subsection' })
  @ApiParam({ name: 'templateId', type: String, description: 'Template UUID' })
  @ApiParam({ name: 'subid', type: String, description: 'Subsection UUID' })
  @ApiBody({ type: UpdateSubsectionDto })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 200, description: 'Subsection updated successfully' })
  updateSubsection(
    @Param('templateId', new ParseUUIDPipe()) templateId: string,
    @Param('subid', new ParseUUIDPipe()) subid: string,
    @Body() updateSubsectionDto: UpdateSubsectionDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.updateSubsection(
      req.user,
      templateId,
      subid,
      updateSubsectionDto,
      companyId,
    );
  }

  // ── DELETE SUBSECTION ─────────────────────────────────────────────
  @Delete(':templateId/subsections/:subid')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Soft-delete a subsection and its questions' })
  @ApiParam({ name: 'templateId', type: String, description: 'Template UUID' })
  @ApiParam({ name: 'subid', type: String, description: 'Subsection UUID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 200, description: 'Subsection deleted successfully' })
  deleteSubsection(
    @Param('templateId', new ParseUUIDPipe()) templateId: string,
    @Param('subid', new ParseUUIDPipe()) subid: string,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.deleteSubsection(
      req.user,
      templateId,
      subid,
      companyId,
    );
  }

  // ── SUB-SUBSECTION ENDPOINTS ──────────────────────────────────────
  @Post(':id/sub-subsections')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Add a new sub-subsection to a subsection' })
  @ApiParam({ name: 'id', type: String, description: 'Template UUID' })
  @ApiBody({ type: CreateSubSubsectionDto })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 201, description: 'Sub-subsection created successfully' })
  addSubSubsection(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() createSubSubsectionDto: CreateSubSubsectionDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.addSubSubsection(
      req.user,
      id,
      createSubSubsectionDto,
      companyId,
    );
  }

  @Patch(':templateId/sub-subsections/:subsubid')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Update a specific template sub-subsection' })
  @ApiParam({ name: 'templateId', type: String, description: 'Template UUID' })
  @ApiParam({ name: 'subsubid', type: String, description: 'Sub-subsection UUID' })
  @ApiBody({ type: UpdateSubSubsectionDto })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 200, description: 'Sub-subsection updated successfully' })
  updateSubSubsection(
    @Param('templateId', new ParseUUIDPipe()) templateId: string,
    @Param('subsubid', new ParseUUIDPipe()) subsubid: string,
    @Body() updateSubSubsectionDto: UpdateSubSubsectionDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.updateSubSubsection(
      req.user,
      templateId,
      subsubid,
      updateSubSubsectionDto,
      companyId,
    );
  }

  @Delete(':templateId/sub-subsections/:subsubid')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Soft-delete a sub-subsection and its questions' })
  @ApiParam({ name: 'templateId', type: String, description: 'Template UUID' })
  @ApiParam({ name: 'subsubid', type: String, description: 'Sub-subsection UUID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 200, description: 'Sub-subsection deleted successfully' })
  deleteSubSubsection(
    @Param('templateId', new ParseUUIDPipe()) templateId: string,
    @Param('subsubid', new ParseUUIDPipe()) subsubid: string,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.deleteSubSubsection(
      req.user,
      templateId,
      subsubid,
      companyId,
    );
  }

  // ── CREATE DRAFT VERSION OF EXISTING PUBLISHED TEMPLATE ───────────
  @Post(':id/create-draft')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Create a draft version of a published template' })
  @ApiParam({ name: 'id', type: String, description: 'Template UUID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 201, description: 'Draft version created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  createDraft(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.createDraftFromPublished(req.user, id, companyId);
  }

  // ── GET TEMPLATE VERSION HISTORY ──────────────────────────────────
  @Get(':id/versions')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR, ROLES.HSSEQ_MANAGER_DPA)
  @ApiOperation({ summary: 'Get all versions (history) of a template group' })
  @ApiParam({ name: 'id', type: String, description: 'Template UUID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiResponse({ status: 200, description: 'Version history retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  getVersionHistory(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.templatesService.getVersionHistory(req.user, id, companyId);
  }
}
