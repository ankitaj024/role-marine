import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateSuperAdminDto } from './dto/create-superadmin.dto';
import { UpdateSuperAdminDto } from './dto/update-superadmin.dto';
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
  invalidEmail,
  userfoundSuccessfully,
  userNotFound,
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import * as bcrypt from 'bcrypt';
import { UserStatus } from '@prisma/client';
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
          role: 'SUPER-ADMIN',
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
          role: 'SUPER-ADMIN',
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
      if (!superAdmin || superAdmin.role !== 'SUPER-ADMIN') {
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
      if (!superAdmin || superAdmin.role !== 'SUPER-ADMIN') {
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
      if (!superAdmin || superAdmin.role !== 'SUPER-ADMIN') {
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
  ) {
    try {
      if (!companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const users = await this.prisma.user.findMany({
        skip: (page - 1) * limit,
        take: limit,
        where: {
          companyId,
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
        include: {
          role: true,
          company: {
            select: {
              name: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      // Remove passwords from response
      const usersWithoutPasswords = users.map(({ password, ...user }) => user);

      return response(
        HttpStatus.OK,
        userfoundSuccessfully,
        usersWithoutPasswords,
      );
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


  async getUsersByCompany(companyId: string, page: number, limit: number, search: string) {
    try {
      if (!companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const users = await this.prisma.user.findMany({
        skip: (page - 1) * limit,
        take: limit,
        where: {
          companyId,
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
        include: {
          role: true,
          company: {
            select: {
              name: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      // Remove passwords from response
      const usersWithoutPasswords = users.map(({ password, ...user }) => user);

      return response(HttpStatus.OK, userfoundSuccessfully, usersWithoutPasswords);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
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

      return response(HttpStatus.OK, userfoundSuccessfully, userWithoutPassword);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }


  async getUsersByCompany(companyId: string, page: number, limit: number, search: string) {
    try {
      if (!companyId) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const users = await this.prisma.user.findMany({
        skip: (page - 1) * limit,
        take: limit,
        where: {
          companyId,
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
        include: {
          role: true,
          company: {
            select: {
              name: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      // Remove passwords from response
      const usersWithoutPasswords = users.map(({ password, ...user }) => user);

      return response(HttpStatus.OK, userfoundSuccessfully, usersWithoutPasswords);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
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

      return response(HttpStatus.OK, userfoundSuccessfully, userWithoutPassword);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }
}
