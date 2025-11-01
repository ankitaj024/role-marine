import { Injectable, UnauthorizedException, HttpStatus } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { CreateAuthDto } from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { loginSuccessful, invalidCredentials, internalServerError } from '../utils/constant';
import { response, errorResponse } from '../utils/common';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async login(createAuthDto: CreateAuthDto) {
    try {
      // Find user by email
      const user = await this.prisma.user.findUnique({
        where: { email: createAuthDto.email },
        include: { role: true },
      });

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

  findAll() {
    return `This action returns all auth`;
  }

  findOne(id: number) {
    return `This action returns a #${id} auth`;
  }

  update(id: number, updateAuthDto: UpdateAuthDto) {
    return `This action updates a #${id} auth`;
  }

  remove(id: number) {
    return `This action removes a #${id} auth`;
  }
}
