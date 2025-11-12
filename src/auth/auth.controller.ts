import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { CreateAuthUserDto, CreateAuthSuperAdminDto, CreateAuthCompanyDto, ForgotPasswordDto, ResetPasswordDto } from './dto/create-auth.dto';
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

  @Post('forgot-password')
  @ApiOperation({ summary: 'Request password reset OTP', description: 'Accepts user email and returns a static OTP (0552).' })
  @ApiBody({ type: ForgotPasswordDto })
  @ApiResponse({ status: 200, description: 'OTP sent (static 0552) if email exists.' })
  async forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto) {
    return this.authService.forgotPassword(forgotPasswordDto);
  }

  @Post('reset-password')
  @ApiOperation({ summary: 'Reset password using OTP', description: 'Resets password if static OTP 0552 and password confirmation passes.' })
  @ApiBody({ type: ResetPasswordDto })
  @ApiResponse({ status: 200, description: 'Password reset successfully' })
  @ApiResponse({ status: 400, description: 'Invalid request or OTP' })
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    return this.authService.resetPassword(resetPasswordDto);
  }

}