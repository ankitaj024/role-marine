import { Injectable, UnauthorizedException, HttpStatus, HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { CreateAuthUserDto, CreateAuthSuperAdminDto, CreateAuthCompanyDto } from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { loginSuccessful, invalidCredentials, internalServerError, pleaseProvideRequireFields, inActiveAccount } from '../utils/constant';
import { response, errorResponse } from '../utils/common';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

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
      const isPasswordValid = await bcrypt.compare(
        createAuthSuperAdminDto.password,
        user.password,
      );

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
      if(company.status==="INACTIVE"){
        throw new HttpException(inActiveAccount, HttpStatus.FORBIDDEN)
      }
      if (!company) {
        throw new UnauthorizedException(invalidCredentials);
      }
      const isPasswordValid = await bcrypt.compare(
        createAuthCompanyDto.password,
        company.password,
      );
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

      if(user.status==="INACTIVE"){
        throw new HttpException(inActiveAccount, HttpStatus.FORBIDDEN)
      }

      if (!user) {
        throw new UnauthorizedException(invalidCredentials);
      }

      // Verify password
      const isPasswordValid = await bcrypt.compare(
        createAuthDto.password,
        user.password,
      );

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

}