import {
  Injectable,
  UnauthorizedException,
  HttpStatus,
  HttpException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  CreateAuthUserDto,
  CreateAuthSuperAdminDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  UpdatePasswordDto,
} from './dto/create-auth.dto';
import { PrismaService } from '../prisma/prisma.service';
import * as argon2 from 'argon2';
import {
  loginSuccessful,
  invalidCredentials,
  internalServerError,
  pleaseProvideRequireFields,
  inActiveAccount,
  userNotFound,
  otpSent,
  passwordResetSuccess,
  passwordResetPasswordNotMatch,
  otpInvalid,
  passwordUpdateSuccess,
  pleaseProvideValidId,
  pleaseProvideValidToken,
} from '../utils/constant';
import { response, errorResponse } from '../utils/common';
import { Response } from 'express';
import { randomInt } from 'crypto';
import { EmailService } from 'src/email/email.service';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private emailService: EmailService,
  ) {}

  // ==========================================
  // SUPER ADMIN LOGIN WITH HTTP ONLY COOKIE
  // ==========================================
  async superAdminLogin(
    createAuthSuperAdminDto: CreateAuthSuperAdminDto,
    res: Response,
  ) {
    try {
      if (!createAuthSuperAdminDto) {
        throw new UnauthorizedException(pleaseProvideRequireFields);
      }

      createAuthSuperAdminDto.email = createAuthSuperAdminDto.email
        .toLowerCase()
        .trim();

      const user = await this.prisma.admin.findUnique({
        where: { email: createAuthSuperAdminDto.email },
      });

      if (!user) {
        throw new UnauthorizedException(invalidCredentials);
      }

      const isPasswordValid = await argon2.verify(
        user.password,
        createAuthSuperAdminDto.password,
      );
      if (!isPasswordValid) {
        throw new UnauthorizedException(invalidCredentials);
      }

      const payload = {
        sub: user.id,
        email: user.email,
        role: user.role,
      };

      const access_token = this.jwtService.sign(payload);

      // ⭐ Set HttpOnly Cookie
      res.cookie('access_token', access_token, {
        httpOnly: true,
        secure: process.env.COOKIE_SECURE === 'true',
        sameSite: process.env.COOKIE_SAMESITE as 'lax' | 'none' | 'strict',
        path: '/',
        maxAge: 24 * 60 * 60 * 1000,
      });

      const { password, ...userWithoutPassword } = user;

      // ⭐ Return using your existing `response()` function
      return res.status(HttpStatus.OK).json(
        response(HttpStatus.OK, loginSuccessful, {
          access_token,
          user: userWithoutPassword,
        }),
      );
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }

      return res
        .status(HttpStatus.INTERNAL_SERVER_ERROR)
        .json(
          errorResponse(HttpStatus.INTERNAL_SERVER_ERROR, internalServerError),
        );
    }
  }

  // ==========================================
  // USER LOGIN WITH HTTP ONLY COOKIE
  // ==========================================
  async userLogin(createAuthDto: CreateAuthUserDto, res: Response) {
    try {
      if (!createAuthDto) {
        throw new UnauthorizedException(pleaseProvideRequireFields);
      }

      createAuthDto.email = createAuthDto.email.toLowerCase().trim();

      const user = await this.prisma.user.findUnique({
        where: { email: createAuthDto.email },
        include: { role: true, company:{select:{name:true}} },
      });

      if (!user || user.isDeleted === true) {
        throw new UnauthorizedException(invalidCredentials);
      }

      if (user.status === 'INACTIVE') {
        throw new HttpException(inActiveAccount, HttpStatus.FORBIDDEN);
      }

      const isPasswordValid = await argon2.verify(
        user.password,
        createAuthDto.password,
      );
      if (!isPasswordValid) {
        throw new UnauthorizedException(invalidCredentials);
      }

      const payload = {
        sub: user.id,
        email: user.email,
        role: user.role.name,
      };

      const access_token = this.jwtService.sign(payload);

      // ⭐ HttpOnly cookie
      res.cookie('access_token', access_token, {
        httpOnly: true,
        secure: process.env.COOKIE_SECURE === 'true',
        sameSite: process.env.COOKIE_SAMESITE as 'lax' | 'none' | 'strict',
        path: '/',
        maxAge: 24 * 60 * 60 * 1000,
      });

      const { password, ...userWithoutPassword } = user;

      return res.status(HttpStatus.OK).json(
        response(HttpStatus.OK, loginSuccessful, {
          access_token,
          user: userWithoutPassword,
        }),
      );
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }

      return res
        .status(HttpStatus.INTERNAL_SERVER_ERROR)
        .json(
          errorResponse(HttpStatus.INTERNAL_SERVER_ERROR, internalServerError),
        );
    }
  }

  // ==========================================
  // USER LOGOUT WITH EXPIRED HTTP ONLY COOKIE
  // ==========================================
  async logout(res: Response) {
    try {
      res.cookie('access_token', '', {
        httpOnly: true,
        secure: process.env.COOKIE_SECURE === 'true',
        sameSite: process.env.COOKIE_SAMESITE as 'lax' | 'none' | 'strict',
        expires: new Date(0), // <- expire immediately
        path: '/',
      });

      return { message: 'User logged out' };
    } catch (error) {
      return res
        .status(HttpStatus.INTERNAL_SERVER_ERROR)
        .json(
          errorResponse(HttpStatus.INTERNAL_SERVER_ERROR, internalServerError),
        );
    }
  }

  // ==========================================
  // FORGOT PASSWORD (Unchanged)
  // ==========================================
  async forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    try {
      const email = forgotPasswordDto.email?.toLowerCase().trim();
      const userCheck = await this.prisma.user.findUnique({
        where: { email },
        include: { company: true },
      });
      if (!userCheck) {
        throw new HttpException(userNotFound, HttpStatus.BAD_REQUEST);
      }
      const otp = randomInt(100000, 999999).toString();
      const otpExpiry = new Date();
      otpExpiry.setMinutes(otpExpiry.getMinutes() + 10);
      await this.prisma.user.update({
        where: { email },
        data: {
          otp,
          otpExpiry,
        },
      });
      this.emailService.sendOtpEmail(
        forgotPasswordDto.email,
        userCheck.name,
        otp,
        userCheck.company.name,
      );
      return response(HttpStatus.OK, otpSent, {});
    } catch (error) {
      return errorResponse(
        HttpStatus.INTERNAL_SERVER_ERROR,
        internalServerError,
      );
    }
  }

  // ==========================================
  // RESET PASSWORD
  // ==========================================
  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    try {
      const { email, otp, password, confirmPassword } = resetPasswordDto;

      if (!email || !otp || !password || !confirmPassword) {
        return errorResponse(
          HttpStatus.BAD_REQUEST,
          pleaseProvideRequireFields,
        );
      }

      if (password !== confirmPassword) {
        return errorResponse(
          HttpStatus.BAD_REQUEST,
          passwordResetPasswordNotMatch,
        );
      }

      const userEmail = email.toLowerCase().trim();

      // 2. Find User
      const user = await this.prisma.user.findUnique({
        where: { email: userEmail },
      });

      if (!user) {
        return errorResponse(HttpStatus.BAD_REQUEST, userNotFound);
      }

      if (!user.otp || user.otp !== otp) {
        return errorResponse(HttpStatus.BAD_REQUEST, otpInvalid);
      }

      if (!user.otpExpiry || new Date() > user.otpExpiry) {
        return errorResponse(
          HttpStatus.BAD_REQUEST,
          'OTP has expired. Please request a new one.',
        );
      }

      const hashedPassword = await argon2.hash(password);

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          password: hashedPassword,
          otp: null,
          otpExpiry: null,
        },
      });

      return response(HttpStatus.OK, passwordResetSuccess, {});
    } catch (error) {
      return errorResponse(
        HttpStatus.INTERNAL_SERVER_ERROR,
        internalServerError,
      );
    }
  }

  async updatePassword(updatePasswordDto: UpdatePasswordDto) {
    try {
      const { password, confirmPassword, token } = updatePasswordDto;
      if (!password || !confirmPassword) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }
      if (password !== confirmPassword) {
        throw new HttpException(
          passwordResetPasswordNotMatch,
          HttpStatus.BAD_REQUEST,
        );
      }
      const hashedPassword = await argon2.hash(password);

      // Decode token to get user info
      let decoded: any;
      try {
        decoded = this.jwtService.verify(token);
      } catch (e) {
        throw new HttpException(
          pleaseProvideValidToken,
          HttpStatus.UNAUTHORIZED,
        );
      }
      const userId = decoded.id;
      const user = await this.prisma.user.update({
        where: { id: userId },
        data: { password: hashedPassword },
      });
      return response(HttpStatus.OK, passwordUpdateSuccess, {
        name: user.name,
        email: user.email,
      });
    } catch (error) {
      return errorResponse(
        HttpStatus.INTERNAL_SERVER_ERROR,
        internalServerError,
      );
    }
  }
}
