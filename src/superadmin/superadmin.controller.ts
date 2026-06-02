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
import { SuperAdminService } from './superadmin.service';
import { CreateSuperAdminDto } from './dto/create-superadmin.dto';
import { RoleService } from '../role/role.service';
import { CreateRoleDto } from '../role/dto/create-role.dto';
import { UpdateRoleDto } from '../role/dto/update-role.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { SkipRoleCheck } from '../auth/decorator/roles.decorator';
import { ROLES } from '../utils/roles.constant';
import { CompanyService } from '../company/company.service';
import { CreateCompanyDto } from '../company/dto/create-company.dto';
import { UpdateCompanyDto } from '../company/dto/update-company.dto';
import { StatsQueryDto } from './dto/stats-query.dto';
import { CompanyBreakdownQueryDto } from './dto/company-breakdown-query.dto';
import { DefectStatus, UserStatus } from '@prisma/client';

@ApiTags('Super Admin')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(ROLES.SUPER_ADMIN)
@Controller('superadmin')
export class SuperAdminController {
  constructor(
    private readonly superAdminService: SuperAdminService,
    private readonly roleService: RoleService,
    private readonly companyService: CompanyService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a new super admin' })
  @ApiBody({ type: CreateSuperAdminDto })
  @ApiResponse({ status: 201, description: 'Super admin created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  createSuperAdmin(@Body() createSuperAdminDto: CreateSuperAdminDto) {
    return this.superAdminService.create(createSuperAdminDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all super admins with pagination and search' })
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
    description: 'Search term',
  })
  @ApiResponse({
    status: 200,
    description: 'List of super admins retrieved successfully',
  })
  findAllSuperAdmins(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search = '',
  ) {
    return this.superAdminService.findAllSuperAdmins(page, limit, search);
  }

  @Get('roles')
  @SkipRoleCheck()
  @ApiOperation({
    summary: 'Get all roles (Accessible to any authenticated user)',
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
    description: 'Search term',
  })
  @ApiResponse({
    status: 200,
    description: 'List of roles retrieved successfully',
  })
  findAllRoles(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search = '',
  ) {
    return this.roleService.findAllRoles(page, limit, search);
  }

  @Post('role')
  @ApiOperation({ summary: 'Create a new role' })
  @ApiBody({ type: CreateRoleDto })
  @ApiResponse({ status: 201, description: 'Role created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  createRole(@Body() createRoleDto: CreateRoleDto) {
    return this.roleService.create(createRoleDto);
  }

  @Get('role/:id')
  @ApiOperation({ summary: 'Get role by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Role ID' })
  @ApiResponse({ status: 200, description: 'Role found successfully' })
  @ApiResponse({ status: 404, description: 'Role not found' })
  findRoleById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.roleService.findRoleById(id);
  }

  @Patch('role/:id')
  @ApiOperation({ summary: 'Update role by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Role ID' })
  @ApiBody({ type: UpdateRoleDto })
  @ApiResponse({ status: 200, description: 'Role updated successfully' })
  @ApiResponse({ status: 404, description: 'Role not found' })
  updateRole(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateRoleDto: UpdateRoleDto,
  ) {
    return this.roleService.updateRole(id, updateRoleDto);
  }

  @Delete('role/:id')
  @ApiOperation({ summary: 'Delete role by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Role ID' })
  @ApiResponse({ status: 200, description: 'Role deleted successfully' })
  @ApiResponse({ status: 404, description: 'Role not found' })
  deleteRole(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.roleService.deleteRole(id);
  }

  @Post('company')
  @ApiOperation({ summary: 'Create a new company' })
  @ApiBody({ type: CreateCompanyDto })
  @ApiResponse({ status: 201, description: 'Company created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  createCompany(@Body() createCompanyDto: CreateCompanyDto) {
    return this.companyService.create(createCompanyDto);
  }

  @Get('company')
  @ApiOperation({ summary: 'Get all companies with pagination and search' })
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
    description: 'Search term',
  })
  @ApiQuery({
    name: 'sortByName',
    required: false,
    enum: ['asc', 'desc'],
    description: 'Sort by name (asc or desc)',
    example: 'asc',
  })
  @ApiResponse({
    status: 200,
    description: 'List of companies retrieved successfully',
  })
  findAllCompanies(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search = '',
    @Query('sortByName') sortByName: 'asc' | 'desc' = 'asc',
  ) {
    return this.companyService.findAllCompanies(
      page,
      limit,
      search,
      sortByName,
    );
  }

  @Delete('company/:id')
  @ApiOperation({ summary: 'Delete company by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Company ID' })
  @ApiResponse({ status: 200, description: 'Company deleted successfully' })
  @ApiResponse({ status: 404, description: 'Company not found' })
  deleteCompany(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.companyService.deleteCompany(id);
  }

  @Get('users')
  @ApiOperation({
    summary: 'Get all users by company ID with pagination and search',
  })
  @ApiQuery({
    name: 'companyId',
    required: true,
    type: String,
    description: 'Company ID',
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
    description: 'Search term',
  })
  @ApiQuery({
    name: 'sortByName',
    required: false,
    enum: ['asc', 'desc'],
    description: 'Sort by name (asc or desc)',
    example: 'asc',
  })
  @ApiQuery({
    name: 'isDeleted',
    required: false,
    type: Boolean,
    description: 'Filter by deleted status',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: UserStatus,
    description: 'Filter by user status',
  })
  @ApiResponse({ status: 200, description: 'Users retrieved successfully' })
  getUsersByCompany(
    @Query('companyId') companyId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search = '',
    @Query('sortByName') sortByName: 'asc' | 'desc' = 'asc',
    @Query('isDeleted') isDeleted?: string,
    @Query('status') status?: UserStatus,
  ) {
    return this.superAdminService.getUsersByCompany(
      companyId,
      page,
      limit,
      search,
      sortByName,
      isDeleted,
      status,
    );
  }

  @Get('user/:id')
  @ApiOperation({ summary: 'Get user by ID' })
  @ApiParam({ name: 'id', type: String, description: 'User ID' })
  @ApiQuery({
    name: 'companyId',
    required: true,
    type: String,
    description: 'Company ID',
  })
  @ApiResponse({ status: 200, description: 'User found successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  getUserById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('companyId') companyId: string,
  ) {
    return this.superAdminService.getUserById(id, companyId);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get dashboard statistics' })
  @ApiResponse({
    status: 200,
    description: 'Statistics retrieved successfully',
  })
  getStats(@Query() query: StatsQueryDto) {
    return this.superAdminService.getStats(query);
  }

  @Get('dashboard/company-breakdown')
  @ApiOperation({ summary: 'Get company breakdown for dashboard' })
  @ApiResponse({
    status: 200,
    description: 'Company breakdown retrieved successfully',
  })
  getCompanyBreakdown(@Query() query: CompanyBreakdownQueryDto) {
    return this.superAdminService.getCompanyBreakdown(query);
  }
}
