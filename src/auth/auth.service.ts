import { Injectable, UnauthorizedException, HttpStatus, HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { CreateAuthUserDto, CreateAuthSuperAdminDto, CreateAuthCompanyDto, ForgotPasswordDto, ResetPasswordDto } from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import * as argon2 from 'argon2';
import { loginSuccessful, invalidCredentials, internalServerError, pleaseProvideRequireFields, inActiveAccount, userNotFound, otpSent, passwordResetSuccess, passwordResetNoReset, passwordResetPasswordNotMatch, otpInvalid } from '../utils/constant';
import { response, errorResponse } from '../utils/common';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) { }

  async superAdminLogin(createAuthSuperAdminDto: CreateAuthSuperAdminDto) {
    try {
      // Find user by email
      if (!createAuthSuperAdminDto) {
        throw new UnauthorizedException(pleaseProvideRequireFields);
      }
      createAuthSuperAdminDto.email = createAuthSuperAdminDto.email.toLowerCase().trim();
      const user = await this.prisma.admin.findUnique({
        where: { email: createAuthSuperAdminDto.email },
      });

      if (!user) {
        throw new UnauthorizedException(invalidCredentials);
      }

      // Verify password
      const isPasswordValid = await argon2.verify(user.password, createAuthSuperAdminDto.password)

      if (!isPasswordValid) {
        throw new UnauthorizedException(invalidCredentials);
      }

      // Generate JWT token with id and role
      const payload = {
        sub: user.id,
        email: user.email,
        role: user.role,
      };

      const access_token = this.jwtService.sign(payload);

      // Remove password from response
      const { password, ...userWithoutPassword } = user;

      return response(HttpStatus.OK, loginSuccessful, {
        access_token,
        user: userWithoutPassword,
      });
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      return errorResponse(HttpStatus.INTERNAL_SERVER_ERROR, internalServerError);
    }
  }

  async companyLogin(createAuthCompanyDto: CreateAuthCompanyDto) {
    try {
      if (!createAuthCompanyDto) {
        throw new UnauthorizedException(pleaseProvideRequireFields);
      }
      createAuthCompanyDto.email = createAuthCompanyDto.email.toLowerCase().trim();
      const company = await this.prisma.company.findUnique({
        where: { email: createAuthCompanyDto.email },
      });
      
      if (company.status === "INACTIVE") {
        throw new HttpException(inActiveAccount, HttpStatus.FORBIDDEN)
      }
      if (!company) {
        throw new UnauthorizedException(invalidCredentials);
      }
      const isPasswordValid = await argon2.verify(company.password, createAuthCompanyDto.password)
      if (!isPasswordValid) {
        throw new UnauthorizedException(invalidCredentials);
      }
      const payload = {
        sub: company.id,
        email: company.email,
        role: company.role,
      };
      const access_token = this.jwtService.sign(payload);
      const { password, ...companyWithoutPassword } = company;
      return response(HttpStatus.OK, loginSuccessful, {
        access_token,
        company: companyWithoutPassword,
      });
    }
    catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      return errorResponse(HttpStatus.INTERNAL_SERVER_ERROR, internalServerError);
    }
  }

  async userLogin(createAuthDto: CreateAuthUserDto) {
    try {
      if (!createAuthDto) {
        throw new UnauthorizedException(pleaseProvideRequireFields);
      }
      createAuthDto.email = createAuthDto.email.toLowerCase().trim();
      // Find user by email
      const user = await this.prisma.user.findUnique({
        where: { email: createAuthDto.email },
        include: { role: true },
      });

      if (user.status === "INACTIVE") {
        throw new HttpException(inActiveAccount, HttpStatus.FORBIDDEN)
      }

      if (!user) {
        throw new UnauthorizedException(invalidCredentials);
      }

      // Verify password
      const isPasswordValid = await argon2.verify(user.password, createAuthDto.password)

      if (!isPasswordValid) {
        throw new UnauthorizedException(invalidCredentials);
      }

      // Generate JWT token with id and role
      const payload = {
        sub: user.id,
        email: user.email,
        role: user.role.name,
      };

      const access_token = this.jwtService.sign(payload);

      // Remove password from response
      const { password, ...userWithoutPassword } = user;

      return response(HttpStatus.OK, loginSuccessful, {
        access_token,
        user: userWithoutPassword,
      });
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      return errorResponse(HttpStatus.INTERNAL_SERVER_ERROR, internalServerError);
    }
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    const email = forgotPasswordDto.email?.toLowerCase().trim();
    if (!email) {
      return errorResponse(HttpStatus.BAD_REQUEST, pleaseProvideRequireFields);
    }
    // Always send static OTP regardless of registration status
    return response(HttpStatus.OK, otpSent, {});
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    const { email, otp, password, confirmPassword } = resetPasswordDto;
    if (!email || !otp || !password || !confirmPassword) {
      return errorResponse(HttpStatus.BAD_REQUEST, pleaseProvideRequireFields);
    }
    if (otp !== '0552') {
      return errorResponse(HttpStatus.BAD_REQUEST, otpInvalid);
    }
    if (password !== confirmPassword) {
      return errorResponse(HttpStatus.BAD_REQUEST, passwordResetPasswordNotMatch);
    }
    try {
      const userEmail = email.toLowerCase().trim();
      let updated = false;
      const hashedPassword = await argon2.hash(password, {
        type: argon2.argon2id,
        memoryCost: 2 ** 16,
        timeCost: 5,
        parallelism: 1,
      });
      const user = await this.prisma.user.findUnique({ where: { email: userEmail } });
      if (user) {
        await this.prisma.user.update({ where: { email: userEmail }, data: { password: hashedPassword } });
        updated = true;
      }
      const company = await this.prisma.company.findUnique({ where: { email: userEmail } });
      if (company) {
        await this.prisma.company.update({ where: { email: userEmail }, data: { password: hashedPassword } });
        updated = true;
      }
      const admin = await this.prisma.admin.findUnique({ where: { email: userEmail } });
      if (admin) {
        await this.prisma.admin.update({ where: { email: userEmail }, data: { password: hashedPassword } });
        updated = true;
      }
      if (updated) {
        return response(HttpStatus.OK, passwordResetSuccess, {});
      }
      return errorResponse(HttpStatus.BAD_REQUEST, userNotFound);
    } catch (error) {
      return errorResponse(HttpStatus.INTERNAL_SERVER_ERROR, internalServerError);
    }
  }
}