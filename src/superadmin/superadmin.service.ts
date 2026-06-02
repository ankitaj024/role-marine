import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateSuperAdminDto } from './dto/create-superadmin.dto';
import { UpdateSuperAdminDto } from './dto/update-superadmin.dto';
import { CompanyBreakdownQueryDto } from './dto/company-breakdown-query.dto';
import { StatsQueryDto } from './dto/stats-query.dto';
import {
  internalServerError,
  pleaseProvideRequireFields,
  pleaseProvideValidId,
  superAdminAlreadyExists,
  superAdminCreatedSuccessfully,
  superAdminDeletedSuccessfully,
  superAdminfoundSuccessfully,
  superAdminNotFound,
  superAdminUpdatedSuccessfully,
  invalidEmail,
  userfoundSuccessfully,
  userNotFound,
  vesselNotFoundWithId,
  companyNotFoundWithId,
  dashboardStatsRetrievedSuccessfully,
  companyBreakdownRetrievedSuccessfully,
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import { ROLES } from '../utils/roles.constant';
import * as bcrypt from 'bcrypt';
import { UserStatus, Prisma, DefectStatus } from '@prisma/client';
import * as argon2 from 'argon2';

@Injectable()
export class SuperAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async create(createSuperAdminDto: CreateSuperAdminDto) {
    try {
      if (!createSuperAdminDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(createSuperAdminDto.email)) {
        throw new HttpException(invalidEmail, HttpStatus.BAD_REQUEST);
      }

      createSuperAdminDto.email = createSuperAdminDto.email
        .toLowerCase()
        .trim();
      createSuperAdminDto.name = createSuperAdminDto.name.trim();

      // Check if super admin already exists
      const existingSuperAdmin = await this.prisma.admin.findUnique({
        where: {
          email: createSuperAdminDto.email,
        },
      });
      if (existingSuperAdmin) {
        throw new HttpException(
          superAdminAlreadyExists,
          HttpStatus.BAD_REQUEST,
        );
      }

      // Hash password
      const hashedPassword = await argon2.hash(createSuperAdminDto.password, {
        type: argon2.argon2id,
        memoryCost: 2 ** 16,
        timeCost: 5,
        parallelism: 1,
      });
      // Create super admin
      const newSuperAdmin = await this.prisma.admin.create({
        data: {
          ...createSuperAdminDto,
          password: hashedPassword,
          status:
            (createSuperAdminDto.status as UserStatus) || UserStatus.ACTIVE,
          role: ROLES.SUPER_ADMIN,
        },
      });

      // Remove password from response
      const { password, ...superAdminWithoutPassword } = newSuperAdmin;

      return response(
        HttpStatus.CREATED,
        superAdminCreatedSuccessfully,
        superAdminWithoutPassword,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async findAllSuperAdmins(page: number, limit: number, search: string) {
    try {
      const superAdmins = await this.prisma.admin.findMany({
        skip: (page - 1) * limit,
        take: limit,
        where: {
          role: ROLES.SUPER_ADMIN,
          OR: [
            {
              name: {
                contains: search,
                mode: 'insensitive',
              },
            },
            {
              email: {
                contains: search,
                mode: 'insensitive',
              },
            },
          ],
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      // Remove passwords from response
      const superAdminsWithoutPasswords = superAdmins.map(
        ({ password, ...superAdmin }) => superAdmin,
      );

      return response(
        HttpStatus.OK,
        superAdminfoundSuccessfully,
        superAdminsWithoutPasswords,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async findSuperAdminById(id: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      const superAdmin = await this.prisma.admin.findUnique({
        where: {
          id: id,
        },
      });
      if (!superAdmin || superAdmin.role !== ROLES.SUPER_ADMIN) {
        throw new HttpException(superAdminNotFound, HttpStatus.NOT_FOUND);
      }

      // Remove password from response
      const { password, ...superAdminWithoutPassword } = superAdmin;

      return response(
        HttpStatus.OK,
        superAdminfoundSuccessfully,
        superAdminWithoutPassword,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async updateSuperAdmin(id: string, updateSuperAdminDto: UpdateSuperAdminDto) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      if (!updateSuperAdminDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      const superAdmin = await this.prisma.admin.findUnique({
        where: { id: id },
      });
      if (!superAdmin || superAdmin.role !== ROLES.SUPER_ADMIN) {
        throw new HttpException(superAdminNotFound, HttpStatus.NOT_FOUND);
      }

      // If email is being updated, validate and check uniqueness
      if (updateSuperAdminDto.email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(updateSuperAdminDto.email)) {
          throw new HttpException(invalidEmail, HttpStatus.BAD_REQUEST);
        }

        updateSuperAdminDto.email = updateSuperAdminDto.email
          .toLowerCase()
          .trim();

        const existingSuperAdmin = await this.prisma.admin.findUnique({
          where: { email: updateSuperAdminDto.email },
        });

        if (existingSuperAdmin && existingSuperAdmin.id !== id) {
          throw new HttpException(
            superAdminAlreadyExists,
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      // If password is being updated, hash it
      if (updateSuperAdminDto.password) {
        updateSuperAdminDto.password = await bcrypt.hash(
          updateSuperAdminDto.password,
          10,
        );
      }

      // Normalize name if provided
      if (updateSuperAdminDto.name) {
        updateSuperAdminDto.name = updateSuperAdminDto.name.trim();
      }

      // Prepare update data with proper typing
      const updateData: any = {};
      if (updateSuperAdminDto.name) updateData.name = updateSuperAdminDto.name;
      if (updateSuperAdminDto.email)
        updateData.email = updateSuperAdminDto.email;
      if (updateSuperAdminDto.password)
        updateData.password = updateSuperAdminDto.password;
      if (updateSuperAdminDto.status)
        updateData.status = updateSuperAdminDto.status;

      const updatedSuperAdmin = await this.prisma.admin.update({
        where: { id },
        data: updateData,
      });

      // Remove password from response
      const { password, ...superAdminWithoutPassword } = updatedSuperAdmin;

      return response(
        HttpStatus.OK,
        superAdminUpdatedSuccessfully,
        superAdminWithoutPassword,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async deleteSuperAdmin(id: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      const superAdmin = await this.prisma.admin.findUnique({
        where: { id: id },
      });
      if (!superAdmin || superAdmin.role !== ROLES.SUPER_ADMIN) {
        throw new HttpException(superAdminNotFound, HttpStatus.BAD_REQUEST);
      }
      const deletedSuperAdmin = await this.prisma.admin.delete({
        where: { id: id },
      });

      // Remove password from response
      const { password, ...superAdminWithoutPassword } = deletedSuperAdmin;

      return response(
        HttpStatus.OK,
        superAdminDeletedSuccessfully,
        superAdminWithoutPassword,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async getUsersByCompany(
    companyId: string,
    page: number,
    limit: number,
    search: string,
    sortByName: 'asc' | 'desc' = 'asc',
    isDeleted?: boolean | string,
    status?: UserStatus,
  ) {
    try {
      if (!companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const where: Prisma.userWhereInput = {
        companyId,
        OR: [
          {
            name: { contains: search, mode: 'insensitive' as Prisma.QueryMode },
          },
          {
            email: {
              contains: search,
              mode: 'insensitive' as Prisma.QueryMode,
            },
          },
        ],
      };

      if (isDeleted !== undefined) {
        where.isDeleted =
          typeof isDeleted === 'string' ? isDeleted === 'true' : isDeleted;
      }

      if (status) {
        where.status = status;
      }

      const [users, total] = await Promise.all([
        this.prisma.user.findMany({
          skip: (page - 1) * limit,
          take: limit,
          where,
          include: {
            role: true,
            company: {
              select: {
                name: true,
              },
            },
          },
          orderBy: {
            name: sortByName,
          },
        }),
        this.prisma.user.count({ where }),
      ]);

      // Remove passwords from response
      const usersWithoutPasswords = users.map(({ password, ...user }) => user);

      return response(HttpStatus.OK, userfoundSuccessfully, {
        users: usersWithoutPasswords,
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async getUserById(id: string, companyId: string) {
    try {
      if (!id || !companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const user = await this.prisma.user.findFirst({
        where: {
          id,
          companyId,
        },
        include: {
          role: true,
          company: {
            select: {
              name: true,
            },
          },
        },
      });

      if (!user) {
        throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
      }

      // Remove password from response
      const { password, ...userWithoutPassword } = user;

      return response(
        HttpStatus.OK,
        userfoundSuccessfully,
        userWithoutPassword,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async getStats(query: StatsQueryDto) {
    try {
      const { companyId, vesselId, isDeleted, status } = query;
      const whereCompany: Prisma.companyWhereInput = {};
      const whereVessel: Prisma.vesselWhereInput = {};
      const whereDefect: Prisma.defectWhereInput = {
        status: { in: ['OPEN', 'REPAIR_COMPLETED'] as DefectStatus[] },
      };

      if (isDeleted !== undefined) {
        whereCompany.isDeleted = isDeleted === 'true';
        whereVessel.company = { isDeleted: isDeleted === 'true' };
        whereDefect.company = { isDeleted: isDeleted === 'true' };
      }

      if (status) {
        whereCompany.status = status;
        whereVessel.company = { ...(whereVessel.company as any), status };
        whereDefect.company = { ...(whereDefect.company as any), status };
      }

      if (companyId) {
        whereCompany.id = companyId;
        whereVessel.companyId = companyId;
        whereDefect.companyId = companyId;
      }

      if (vesselId) {
        const vessel = await this.prisma.vessel.findUnique({
          where: { id: vesselId },
          select: { companyId: true },
        });
        if (vessel) {
          whereCompany.id = vessel.companyId;
          whereVessel.id = vesselId;
          whereDefect.vesselId = vesselId;
        }
      }

      const [
        totalCompanies,
        totalVessels,
        openDefects,
        criticalDefects,
        overdueDefects,
      ] = await Promise.all([
        this.prisma.company.count({ where: whereCompany }),
        this.prisma.vessel.count({ where: whereVessel }),
        this.prisma.defect.count({ where: whereDefect }),
        this.prisma.defect.count({
          where: { ...whereDefect, severity: 'CRITICAL' },
        }),
        this.prisma.defect.count({
          where: { ...whereDefect, targetCloseDate: { lt: new Date() } },
        }),
      ]);

      return response(
        HttpStatus.OK,
        dashboardStatsRetrievedSuccessfully,
        {
          totalCompanies,
          totalVessels,
          openDefects,
          criticalDefects,
          overdueDefects,
        },
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async getCompanyBreakdown(query: CompanyBreakdownQueryDto) {
    try {
      const { page = 1, limit = 20, search = '', isDeleted, status } = query;
      const skip = (page - 1) * limit;

      const where: Prisma.companyWhereInput = {
        ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
      };

      if (isDeleted !== undefined) {
        where.isDeleted = isDeleted === 'true';
      }

      if (status) {
        where.status = status;
      }

      const [companies, total] = await Promise.all([
        this.prisma.company.findMany({
          where,
          skip,
          take: limit,
          select: {
            id: true,
            name: true,
            logoUrl: true,
            vessels: {
              select: { id: true },
            },
            defects: {
              select: {
                id: true,
                status: true,
                severity: true,
                targetCloseDate: true,
              },
            },
          },
          orderBy: { name: 'asc' },
        }),
        this.prisma.company.count({ where }),
      ]);

      const data = companies.map((company) => {
        const openDefects = company.defects.filter(
          (d) => d.status === DefectStatus.OPEN,
        ).length;
        const criticalDefects = company.defects.filter(
          (d) => d.severity === 'CRITICAL' && d.status === DefectStatus.OPEN,
        ).length;
        const overdueDefects = company.defects.filter(
          (d) =>
            d.status === DefectStatus.OPEN &&
            d.targetCloseDate &&
            new Date(d.targetCloseDate) < new Date(),
        ).length;

        return {
          companyId: company.id,
          companyName: company.name,
          companyLogo: company.logoUrl,
          vesselCount: company.vessels.length,
          openDefects,
          criticalDefects,
          overdueDefects,
        };
      });

      return response(
        HttpStatus.OK,
        companyBreakdownRetrievedSuccessfully,
        {
          data,
          total,
          page,
          limit,
        },
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
