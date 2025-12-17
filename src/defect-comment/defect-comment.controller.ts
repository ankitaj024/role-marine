import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, Request, HttpException, HttpStatus, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery, ApiBody } from '@nestjs/swagger';
import { DefectCommentService } from './defect-comment.service';
import { CreateDefectCommentDto } from './dto/create-defect-comment.dto';
import { UpdateDefectCommentDto } from './dto/update-defect-comment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@ApiTags('Defect Comments')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('defect-comment')
export class DefectCommentController {
  constructor(private readonly defectCommentService: DefectCommentService) { }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Post()
  @ApiOperation({ summary: 'Create a new defect comment' })
  @ApiBody({ type: CreateDefectCommentDto })
  @ApiResponse({ status: 201, description: 'Defect comment created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  create(@Body() createDefectCommentDto: CreateDefectCommentDto, @Request() req: any) {
    const authorId = req.user?.id
    return this.defectCommentService.create(createDefectCommentDto, authorId);
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Get('defect/:defectId')
  @ApiOperation({ summary: 'Get all comments for a defect' })
  @ApiParam({ name: 'defectId', type: String, description: 'Defect ID' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Company ID to verify defect belongs to company' })
  @ApiResponse({ status: 200, description: 'List of comments retrieved successfully' })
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
    return this.defectCommentService.findAll(defectId, companyId);
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Get(':id')
  @ApiOperation({ summary: 'Get defect comment by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Comment ID' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Company ID to verify defect belongs to company' })
  @ApiResponse({ status: 200, description: 'Comment found successfully' })
  @ApiResponse({ status: 404, description: 'Comment not found' })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Request() req: any
  ) {
    // Use companyId from authenticated user if not provided
    if (!companyId && req.user?.companyId) {
      companyId = req.user.companyId;
    }
    return this.defectCommentService.findOne(id, companyId);
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Patch(':id')
  @ApiOperation({ summary: 'Update defect comment by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Comment ID' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Company ID to verify defect belongs to company' })
  @ApiBody({ type: UpdateDefectCommentDto })
  @ApiResponse({ status: 200, description: 'Comment updated successfully' })
  @ApiResponse({ status: 404, description: 'Comment not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - can only update your own comments' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId', new ParseUUIDPipe()) companyId: string,
    @Body() updateDefectCommentDto: UpdateDefectCommentDto,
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
    return this.defectCommentService.update(id, companyId, updateDefectCommentDto, userId);
  }

  @Roles('SUPER-ADMIN', 'system administrator', 'user')
  @Delete(':id')
  @ApiOperation({ summary: 'Delete defect comment by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Comment ID' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Company ID to verify defect belongs to company' })
  @ApiResponse({ status: 200, description: 'Comment deleted successfully' })
  @ApiResponse({ status: 404, description: 'Comment not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - can only delete your own comments' })
  delete(
    @Param('id', new ParseUUIDPipe()) id: string,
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
    return this.defectCommentService.delete(id, companyId, userId);
  }
}

