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
  ChangePasswordDto,
} from './dto/create-auth.dto';
import { PrismaService } from '../prisma/prisma.service';
import * as argon2 from 'argon2';
import {
  loginSuccessful,
  invalidCredentials,
  invalidCurrentPassword,
  companyInactive,
  internalServerError,
  pleaseProvideRequireFields,
  inActiveAccount,
  userNotFound,
  userNotFoundForLogin,
  vesselInactive,
  otpSent,
  passwordResetSuccess,
  passwordResetPasswordNotMatch,
  otpInvalid,
  passwordUpdateSuccess,
  pleaseProvideValidId,
  pleaseProvideValidToken,
  otpExpired,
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
        throw new HttpException(invalidCredentials, HttpStatus.UNAUTHORIZED);
      }

      const isPasswordValid = await argon2.verify(
        user.password,
        createAuthSuperAdminDto.password,
      );
      if (!isPasswordValid) {
        throw new HttpException(invalidCredentials, HttpStatus.UNAUTHORIZED);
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
      return res
        .status(error.status || HttpStatus.INTERNAL_SERVER_ERROR)
        .json(
          errorResponse(
            error.status || HttpStatus.INTERNAL_SERVER_ERROR,
            error.message || internalServerError,
          ),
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
        include: { role: true, company: true },
      });

      if (!user) {
        throw new HttpException(invalidCredentials, HttpStatus.UNAUTHORIZED);
      }

      if (user.isDeleted === true) {
        throw new HttpException(userNotFoundForLogin, HttpStatus.NOT_FOUND);
      }

      if (user.status === 'INACTIVE') {
        throw new HttpException(inActiveAccount, HttpStatus.FORBIDDEN);
      }

      if (user.company?.status === 'INACTIVE') {
        throw new HttpException(companyInactive, HttpStatus.FORBIDDEN);
      }

      // Fetch dynamically assigned vessel IDs for this user
      const assignments = await this.prisma.vesselAssignment.findMany({
        where: {
          OR: [
            { techSupId: user.id },
            { marineSupId: user.id },
            { hseSupId: user.id },
            { dpaId: user.id },
            { vesselStaffId: user.id },
            { masterId: user.id },
            { chiefEngineerId: user.id },
            { secondEngineerId: user.id },
            { chiefOfficerId: user.id },
            { etoId: user.id },
          ],
          isDeleted: false,
          status: 'ACTIVE',
        },
        select: { vesselId: true },
      });
      const userVesselIds = assignments.map((a) => a.vesselId);

      // Vessel staff: block login if all assigned vessels are inactive
      if (
        user.role?.name === 'vessel staff' &&
        userVesselIds.length > 0
      ) {
        const activeVesselCount = await this.prisma.vessel.count({
          where: {
            id: { in: userVesselIds },
            status: 'ACTIVE',
            isDeleted: false,
          },
        });

        if (activeVesselCount === 0) {
          throw new HttpException(vesselInactive, HttpStatus.FORBIDDEN);
        }
      }

      const isPasswordValid = await argon2.verify(
        user.password,
        createAuthDto.password,
      );
      if (!isPasswordValid) {
        throw new HttpException(invalidCredentials, HttpStatus.UNAUTHORIZED);
      }

      const payload = {
        sub: user.id,
        email: user.email,
        role: user.role.name,
        companyId: user.companyId,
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

      let vesselDetails = [];

      const vesselWhereClauses: any[] = [];

      if (userVesselIds.length > 0) {
        vesselWhereClauses.push({ id: { in: userVesselIds } });
      }

      if (user.role?.name === 'fleet manager') {
        const assignments = await this.prisma.vesselAssignment.findMany({
          where: {
            fleetManagerId: user.id,
            isDeleted: false,
            status: 'ACTIVE',
          },
          select: { vesselId: true },
        });
        const fleetVesselIds = assignments.map((a) => a.vesselId);
        if (fleetVesselIds.length > 0) {
          vesselWhereClauses.push({ id: { in: fleetVesselIds } });
        }
      }

      if (vesselWhereClauses.length > 0) {
        const vessels = await this.prisma.vessel.findMany({
          where: {
            OR: vesselWhereClauses,
            companyId: user.companyId,
          },
          select: {
            id: true,
            vesselName: true,
            imoNumber: true,
            reportStatDate: true,
            status: true,
            assignments: {
              where: { isDeleted: false, status: 'ACTIVE' },
              select: {
                fleet: true,
              },
            },
          },
        });

        vesselDetails = vessels.map((v) => {
          const activeAssignment = (v as any).assignments?.[0] || null;
          return {
            id: v.id,
            name: v.vesselName,
            imoNumber: v.imoNumber,
            reportStatDate: v.reportStatDate,
            fleet: activeAssignment?.fleet || null,
            status: v.status,
          };
        });
      }

      const { password, vesselIds, ...rest } = user;
      const userWithoutPassword = {
        ...rest,
        vesselIds: vesselDetails,
      };

      return res.status(HttpStatus.OK).json(
        response(HttpStatus.OK, loginSuccessful, {
          access_token,
          user: userWithoutPassword,
        }),
      );
    } catch (error) {
      return res
        .status(error.status || HttpStatus.INTERNAL_SERVER_ERROR)
        .json(
          errorResponse(
            error.status || HttpStatus.INTERNAL_SERVER_ERROR,
            error.message || internalServerError,
          ),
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
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ==========================================
  // RESET PASSWORD
  // ==========================================
  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    try {
      const { email, otp, password } = resetPasswordDto;
      const userEmail = email.toLowerCase().trim();

      // 2. Find User
      const user = await this.prisma.user.findUnique({
        where: { email: userEmail },
      });

      if (!user) {
        throw new HttpException(userNotFound, HttpStatus.BAD_REQUEST);
      }

      if (!user.otp || user.otp !== otp) {
        throw new HttpException(otpInvalid, HttpStatus.BAD_REQUEST);
      }

      if (!user.otpExpiry || new Date() > user.otpExpiry) {
        return errorResponse(HttpStatus.BAD_REQUEST, otpExpired);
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
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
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
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto) {
    try {
      const { currentPassword, newPassword } = changePasswordDto;

      const user = await this.prisma.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        throw new HttpException(userNotFound, HttpStatus.BAD_REQUEST);
      }

      const isPasswordValid = await argon2.verify(
        user.password,
        currentPassword,
      );
      if (!isPasswordValid) {
        throw new HttpException(invalidCurrentPassword, HttpStatus.BAD_REQUEST);
      }

      const hashedPassword = await argon2.hash(newPassword);

      await this.prisma.user.update({
        where: { id: userId },
        data: { password: hashedPassword },
      });

      return response(HttpStatus.OK, passwordUpdateSuccess, {});
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
