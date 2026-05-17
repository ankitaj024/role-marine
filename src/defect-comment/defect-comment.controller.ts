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
import { DefectCommentService } from './defect-comment.service';
import { CreateDefectCommentDto } from './dto/create-defect-comment.dto';
import { UpdateDefectCommentDto } from './dto/update-defect-comment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { companyIdRequired, userNotAuthenticated } from '../utils/constant';
import { extractCompanyId } from '../utils/common';

@ApiTags('Defect Comments')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('defect-comment')
export class DefectCommentController {
  constructor(private readonly defectCommentService: DefectCommentService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new defect comment' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiBody({ type: CreateDefectCommentDto })
  @ApiResponse({
    status: 201,
    description: 'Defect comment created successfully',
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 404, description: 'Defect not found' })
  create(
    @Body() createDefectCommentDto: CreateDefectCommentDto,
    @Request() req: any,
  ) {
    const authorId = req.user?.id;
    const companyId = extractCompanyId(req);
    return this.defectCommentService.create(
      req.user,
      createDefectCommentDto,
      authorId,
      companyId,
    );
  }

  @Get('defect/:defectId')
  @ApiOperation({ summary: 'Get all comments for a defect' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'defectId', type: String, description: 'Defect ID' })
  @ApiResponse({
    status: 200,
    description: 'List of comments retrieved successfully',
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
    return this.defectCommentService.findAll(req.user, defectId, companyId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get defect comment by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Comment ID' })
  @ApiResponse({ status: 200, description: 'Comment found successfully' })
  @ApiResponse({ status: 404, description: 'Comment not found' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.defectCommentService.findOne(req.user, id, companyId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update defect comment by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Comment ID' })
  @ApiBody({ type: UpdateDefectCommentDto })
  @ApiResponse({ status: 200, description: 'Comment updated successfully' })
  @ApiResponse({ status: 404, description: 'Comment not found' })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - can only update your own comments',
  })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateDefectCommentDto: UpdateDefectCommentDto,
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    const userId = req.user?.id;
    if (!userId) {
      throw new HttpException(userNotAuthenticated, HttpStatus.UNAUTHORIZED);
    }
    return this.defectCommentService.update(
      req.user,
      id,
      companyId,
      updateDefectCommentDto,
      userId,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete defect comment by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Comment ID' })
  @ApiResponse({ status: 200, description: 'Comment deleted successfully' })
  @ApiResponse({ status: 404, description: 'Comment not found' })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - can only delete your own comments',
  })
  delete(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const userId = req.user?.id;
    if (!userId) {
      throw new HttpException(userNotAuthenticated, HttpStatus.UNAUTHORIZED);
    }
    return this.defectCommentService.delete(req.user, id, userId);
  }
}
