import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { ROLES } from '../../utils/roles.constant';
import { invalidToken } from '../../utils/constant';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET, // stored in .env
    });
  }

  async validate(payload: any) {
    const { sub, role, isImpersonation } = payload;
    if (role === ROLES.SUPER_ADMIN) {
      // Check only in admin table
      const admin = await this.prisma.admin.findUnique({ where: { id: sub } });
      if (!admin || admin.role !== ROLES.SUPER_ADMIN) {
        throw new UnauthorizedException(invalidToken);
      }
      return {
        ...admin,
        role: { name: admin.role },
        userType: 'admin',
        isImpersonation: !!isImpersonation,
      };
    } else {
      // All other roles: check user table and enforce role
      const user = await this.prisma.user.findUnique({
        where: { id: sub },
        include: { role: true },
      });
      if (!user || !user.role || user.role.name !== role) {
        throw new UnauthorizedException(invalidToken);
      }

      // Dynamically resolve vessel IDs for RLS context
      let vesselIds: string[] = [];
      const roleName = user.role?.name;
      if (roleName === ROLES.FLEET_MANAGER) {
        const vessels = await this.prisma.vessel.findMany({
          where: {
            OR: [
              ...(user.fleetId ? [{ fleetId: user.fleetId }] : []),
              { fleet: { fleetManagerId: user.id } },
            ],
            isDeleted: false,
          },
          select: { id: true },
        });
        vesselIds = vessels.map((v) => v.id);
      } else if (roleName !== ROLES.SUPER_ADMIN) {
        const assignments = await this.prisma.vesselAssignment.findMany({
          where: {
            OR: [
              { techSupId: user.id },
              { marineSupId: user.id },
              { hseSupId: user.id },
              { dpaId: user.id },
              { vesselStaffId: user.id },
            ],
            isDeleted: false,
            status: 'ACTIVE',
          },
          select: { vesselId: true },
        });
        vesselIds = assignments.map((a) => a.vesselId);
      }

      return {
        ...user,
        vesselIds,
        userType: 'user',
        isImpersonation: !!isImpersonation,
      };
    }
  }
}
