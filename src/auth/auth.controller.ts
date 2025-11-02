import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { CreateAuthUserDto, CreateAuthSuperAdminDto, CreateAuthCompanyDto } from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('super-admin-login')
  @ApiOperation({ summary: 'Super admin login', description: 'Authenticate super admin and get JWT token with id and role' })
  @ApiBody({ type: CreateAuthSuperAdminDto })
  @ApiResponse({ status: 200, description: 'Login successful, returns JWT token and user data' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async SuperAdminLogin(@Body() createAuthSuperAdminDto: CreateAuthSuperAdminDto) {
    return this.authService.superAdminLogin(createAuthSuperAdminDto);
  }

  @Post('company-login')
  @ApiOperation({ summary: 'Company login', description: 'Authenticate company and get JWT token with id and role' })
  @ApiBody({ type: CreateAuthCompanyDto })
  @ApiResponse({ status: 200, description: 'Login successful, returns JWT token and user data' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async companyLogin(@Body() createAuthCompanyDto: CreateAuthCompanyDto) {
    return this.authService.companyLogin(createAuthCompanyDto);
  }

  @Post('user-login')
  @ApiOperation({ summary: 'User login', description: 'Authenticate user and get JWT token with id and role' })
  @ApiBody({ type: CreateAuthUserDto })
  @ApiResponse({ status: 200, description: 'Login successful, returns JWT token and user data' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async userlogin(@Body() createAuthDto: CreateAuthUserDto) {
    return this.authService.userLogin(createAuthDto);
  }

}