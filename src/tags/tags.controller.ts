import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards, Request, ParseUUIDPipe, DefaultValuePipe, ParseIntPipe, HttpException, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiBody, ApiParam } from '@nestjs/swagger';
import { TagsService } from './tags.service';
import { CreateTagDto } from './dto/create-tag.dto';
import { UpdateTagDto } from './dto/update-tag.dto';
import { companyIdRequired } from '../utils/constant';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from 'src/auth/decorator/roles.decorator';
import { extractCompanyId } from '../utils/common';
// import { Roles } from '../auth/decorator/roles.decorator'; // Not restricting roles for now, or maybe only logged in users.

@ApiTags('Tags')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tags')
export class TagsController {
    constructor(private readonly tagsService: TagsService) { }

    @Post()
    @ApiOperation({ summary: 'Create a new tag' })
    @ApiBody({ type: CreateTagDto })
    @ApiResponse({ status: 201, description: 'Tag created successfully' })
    @ApiResponse({ status: 400, description: 'Bad Request' })
    create(@Body() createTagDto: CreateTagDto, @Request() req: any) {
        return this.tagsService.create(createTagDto, req.user);
    }

    @Get()
    @ApiOperation({ summary: 'Get all tags' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Optional Company ID (Super Admin only)' })
    @ApiQuery({ name: 'page', type: Number, required: false, description: 'Page number' })
    @ApiQuery({ name: 'limit', type: Number, required: false, description: 'Items per page' })
    @ApiQuery({ name: 'search', type: String, required: false, description: 'Search term' })

    @ApiResponse({ status: 200, description: 'Tags found successfully' })
    findAll(
        @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
        @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
        @Query('search') search: string = '',
        @Request() req: any,
    ) {
        const companyId = extractCompanyId(req);
        if (!companyId) {
            throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
        }
        return this.tagsService.findAllTags(page, limit, search, companyId);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get tag by ID' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Optional Company ID (Super Admin only)' })
    @ApiParam({ name: 'id', type: String, description: 'Tag ID' })
    @ApiResponse({ status: 200, description: 'Tag found successfully' })
    @ApiResponse({ status: 404, description: 'Tag not found' })
    findOne(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
        const companyId = extractCompanyId(req);
        if (!companyId) {
            throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
        }
        return this.tagsService.findTagById(id, companyId);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Update tag by ID' })
    @ApiParam({ name: 'id', type: String, description: 'Tag ID' })
    @ApiBody({ type: UpdateTagDto })
    @ApiResponse({ status: 200, description: 'Tag updated successfully' })
    @ApiResponse({ status: 404, description: 'Tag not found' })
    update(@Param('id', new ParseUUIDPipe()) id: string, @Body() updateTagDto: UpdateTagDto) {
        return this.tagsService.updateTag(id, updateTagDto);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete tag by ID' })
    @ApiParam({ name: 'id', type: String, description: 'Tag ID' })
    @ApiResponse({ status: 200, description: 'Tag deleted successfully' })
    @ApiResponse({ status: 404, description: 'Tag not found' })
    remove(@Param('id', new ParseUUIDPipe()) id: string) {
        return this.tagsService.deleteTag(id);
    }
}
