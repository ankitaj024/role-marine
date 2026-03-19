import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Res,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import {
  CreateAuthUserDto,
  CreateAuthSuperAdminDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  UpdatePasswordDto,
} from './dto/create-auth.dto';
import { Response } from 'express';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('super-admin-login')
  @ApiOperation({
    summary: 'Super admin login',
    description: 'Authenticate super admin and get JWT token with id and role',
  })
  @ApiBody({ type: CreateAuthSuperAdminDto })
  @ApiResponse({
    status: 200,
    description: 'Login successful, returns JWT token and user data',
  })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async SuperAdminLogin(
    @Body() createAuthSuperAdminDto: CreateAuthSuperAdminDto,
    @Res() res: Response,
  ) {
    return this.authService.superAdminLogin(createAuthSuperAdminDto, res);
  }

  @Post('user-login')
  @ApiOperation({ summary: 'User login' })
  @ApiBody({ type: CreateAuthUserDto })
  async userLogin(@Body() createAuthDto: CreateAuthUserDto, @Res() res: Response) {
    return this.authService.userLogin(createAuthDto, res);
  }

  @Post('forgot-password')
  @ApiOperation({
    summary: 'Request password reset OTP',
    description: 'Accepts user email and returns a static OTP (0552).',
  })
  @ApiBody({ type: ForgotPasswordDto })
  @ApiResponse({
    status: 200,
    description: 'OTP sent (static 0552) if email exists.',
  })
  async forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto) {
    return this.authService.forgotPassword(forgotPasswordDto);
  }

  @Post('reset-password')
  @ApiOperation({
    summary: 'Reset password using OTP',
    description:
      'Resets password if static OTP 0552 and password confirmation passes.',
  })
  @ApiBody({ type: ResetPasswordDto })
  @ApiResponse({ status: 200, description: 'Password reset successfully' })
  @ApiResponse({ status: 400, description: 'Invalid request or OTP' })
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    return this.authService.resetPassword(resetPasswordDto);
  }

  @Post('logout')
  @ApiOperation({
    summary: 'Logout user',
    description: 'Logs out the signed-in user',
  })
  @ApiResponse({ status: 200, description: 'User logged out' })
  async logout(@Res({ passthrough: true }) res: Response) {
    return this.authService.logout(res);
  }

  @Patch('generate-initial-password')
  async generateIntialPassword( @Body() updatePasswordDto:UpdatePasswordDto ) {
    return this.authService.updatePassword(updatePasswordDto);
  }
}

