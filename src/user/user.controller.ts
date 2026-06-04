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
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { ROLES } from '../utils/roles.constant';
import { companyIdRequired } from '../utils/constant';
import { extractCompanyId } from '../utils/common';

@ApiTags('Users')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new user' })
  @ApiBody({ type: CreateUserDto })
  @ApiResponse({ status: 201, description: 'User created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  createUser(@Body() createUserDto: CreateUserDto) {
    return this.userService.create(createUserDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all users with pagination and search' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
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
  @ApiResponse({
    status: 200,
    description: 'List of users retrieved successfully',
  })
  findAllUsers(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search = '',
    @Query('sortByName') sortByName: 'asc' | 'desc' = 'asc',
    @Request() req: any,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    const role = req.user.role;
    return this.userService.findAllUsers(
      companyId,
      page,
      limit,
      search,
      role,
      sortByName,
    );
  }

  @Get('me')
  @ApiOperation({ summary: 'Get current user profile' })
  @ApiResponse({ status: 200, description: 'Profile retrieved successfully' })
  findMe(@Request() req: any) {
    return this.userService.findProfile(req.user, req.user.id);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update current user profile' })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  updateMe(@Body() updateDto: UpdateUserDto, @Request() req: any) {
    return this.userService.updateProfile(req.user, req.user.id, updateDto);
  }

  @Patch('me/preferences')
  @ApiOperation({ summary: 'Update current user notification preferences' })
  @ApiBody({
    schema: {
      type: 'object',
      example: {
        defect_assigned: { email: true, in_app: true },
        defect_overdue: { email: false, in_app: true }
      }
    }
  })
  @ApiResponse({ status: 200, description: 'Notification preferences updated successfully' })
  updateMePreferences(@Body() preferences: any, @Request() req: any) {
    return this.userService.updatePreferences(req.user, req.user.id, preferences);
  }

  @Get('me/export')
  @ApiOperation({ summary: 'Download structured personal data export (GDPR/PDPL)' })
  @ApiResponse({ status: 200, description: 'Structured JSON data generated successfully' })
  exportMe(@Request() req: any) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.userService.exportMyData(req.user, req.user.id, companyId);
  }

  @Roles(ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMINISTRATOR)
  @Post(':id/request-erasure')
  @ApiOperation({ summary: 'GDPR Right to Erasure user anonymization (Admin only)' })
  @ApiParam({ name: 'id', type: String, description: 'User ID to erase' })
  @ApiResponse({ status: 200, description: 'User personal data anonymized successfully' })
  requestErasure(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    return this.userService.requestErasure(req.user, id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get user by ID' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiParam({ name: 'id', type: String, description: 'User ID' })
  @ApiResponse({ status: 200, description: 'User found successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const role = req.user.role;
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.userService.findUserById(id, role, companyId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update user by ID' })
  @ApiParam({ name: 'id', type: String, description: 'User ID' })
  @ApiBody({ type: UpdateUserDto })
  @ApiResponse({ status: 200, description: 'User updated successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  updateUser(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Request() req: any,
  ) {
    const role = req.user.role;
    return this.userService.updateUserByIdAndCompany(id, updateUserDto, role);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete user by ID' })
  @ApiParam({ name: 'id', type: String, description: 'User ID' })
  @ApiResponse({ status: 200, description: 'User deleted successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  delete(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const role = req.user.role;
    return this.userService.deleteUserById(id, role);
  }
}
