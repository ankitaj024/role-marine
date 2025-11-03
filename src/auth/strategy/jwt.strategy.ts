import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET,  // stored in .env
    });
  }

  async validate(payload: any) {
    const { sub, role } = payload;
    if (role === 'SUPER-ADMIN') {
      // Check only in admin table
      const admin = await this.prisma.admin.findUnique({ where: { id: sub } });
      if (!admin || admin.role !== 'SUPER-ADMIN') {
        throw new UnauthorizedException('Invalid token');
      }
      return {
        ...admin,
        role: { name: admin.role },
        userType: 'admin',
      };
    } else if (role === 'COMPANY') {
      // Check only in company table
      const company = await this.prisma.company.findUnique({ where: { id: sub } });
      if (!company || company.role !== 'COMPANY') {
        throw new UnauthorizedException('Invalid token');
      }
      return {
        ...company,
        role: { name: company.role },
        userType: 'company',
      };
    } else {
      // All other roles: check user table and enforce role
      const user = await this.prisma.user.findUnique({
        where: { id: sub },
        include: { role: true },
      });
      if (!user || !user.role || user.role.name !== role) {
        throw new UnauthorizedException('Invalid token');
      }
      return {
        ...user,
        userType: 'user',
      };
    }
  }
}
