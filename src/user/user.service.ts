import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import {
  internalServerError,
  pleaseProvideRequireFields,
  pleaseProvideValidId,
  userAlreadyExists,
  userCreatedSuccessfully,
  userDeletedSuccessfully,
  userfoundSuccessfully,
  userNotFound,
  userUpdatedSuccessfully,
  invalidEmail,
  companyNotFound,
  companyNotFoundWithId,
  deletedUserFound,
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import * as bcrypt from 'bcrypt';
import * as argon2 from 'argon2';
import { UserStatus } from '@prisma/client';
import * as crypto from 'crypto';
import { EmailService } from 'src/email/email.service';
import { JwtService } from '@nestjs/jwt';
import { ROLES } from '../utils/roles.constant';

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly jwtService: JwtService,
  ) {}
  ) {}

  async create(createUserDto: CreateUserDto) {
    try {
      if (!createUserDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }

      const companyCheck = await this.prisma.company.findUnique({
        where: {
          id: createUserDto.companyId,
        },
      });

      if (!companyCheck) {
        throw new HttpException(companyNotFoundWithId, HttpStatus.BAD_REQUEST);
      }

      createUserDto.email = createUserDto.email.toLowerCase().trim();
      createUserDto.name = createUserDto.name.trim();

      // Check if user already exists
      const existingUser = await this.prisma.user.findUnique({
        where: {
          email: createUserDto.email,
        },
      });
      if (existingUser) {
        if (existingUser.isDeleted) {
          return response(HttpStatus.CONFLICT, deletedUserFound, {
            isDeleted: true,
            userId: existingUser.id,
          });
        }
        throw new HttpException(userAlreadyExists, HttpStatus.BAD_REQUEST);
      }

      const generatedPassword = crypto.randomBytes(3).toString('hex');
      createUserDto.password = generatedPassword;

      // Hash password
      const hashedPassword = await argon2.hash(createUserDto.password, {
        type: argon2.argon2id,
        memoryCost: 2 ** 16,
        timeCost: 5,
        parallelism: 1,
      });

      const { vesselIds, ...userData } = createUserDto;

      // Create user
      const newUser = await this.prisma.user.create({
        data: {
          ...userData,
          password: hashedPassword,
          status: (createUserDto.status as UserStatus) || UserStatus.ACTIVE,
          isDeleted: createUserDto.isDeleted ?? false,
        },
        include: {
          role: true,
        },
      });

      // Remove password from response
      const { password, ...userWithoutPassword } = newUser;
      // const token = crypto.randomBytes(5).toString('hex');
      const payload = {
        id: newUser.id,
        email: newUser.email,
      };
      const access_token = this.jwtService.sign(payload);
      const activationLink = `${process.env.SET_PASSWORD_URL}?token=${access_token}`;
      this.emailService.sendWelcomeEmail(
        createUserDto.email,
        newUser.name,
        activationLink,
        companyCheck.name,
      );

      // Assign vessels if provided
      if (createUserDto.vesselIds && createUserDto.vesselIds.length > 0) {
        // Also update the User model's vesselIds array
        await this.prisma.user.update({
          where: { id: newUser.id },
          data: { vesselIds: createUserDto.vesselIds },
        });

        await this.prisma.vessel.updateMany({
          where: {
            id: {
              in: createUserDto.vesselIds,
            },
            companyId: createUserDto.companyId, // Ensure vessels belong to the same company
          },
          data: {
            assignedToId: newUser.id,
            isAssigned: true,
          },
        });
        (userWithoutPassword as any).vesselIds = createUserDto.vesselIds;
      }
      return response(
        HttpStatus.CREATED,
        userCreatedSuccessfully,
        userWithoutPassword,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async findAllUsers(
    companyId: string,
    page: number,
    limit: number,
    search: string,
    role: string,
    sortByName: 'asc' | 'desc' = 'asc',
  ) {
    try {
      // Check if company exists
      const company = await this.prisma.company.findUnique({
        where: { id: companyId },
      });
      if (!company) {
        throw new HttpException(companyNotFoundWithId, HttpStatus.NOT_FOUND);
      }

      const where: any = {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ],
        companyId: companyId,
      };

      if (role !== 'SUPER-ADMIN') {
        where.isDeleted = false;
      }

      const [users, total] = await Promise.all([
        this.prisma.user.findMany({
          skip: (page - 1) * limit,
          take: limit,
          where,
          include: {
            role: true,
            fleet: { select: { id: true, name: true } },
            ...(role === 'SUPER-ADMIN' && {
              company: { select: { name: true } },
            }),
          },
          orderBy: {
            name: sortByName,
          },
        }),
        this.prisma.user.count({ where }),
      ]);

      // Collect all unique vessel IDs across fetched users to batch query names
      const allVesselIds = Array.from(
        new Set(users.flatMap((u) => u.vesselIds || [])),
      );

      const vessels =
        allVesselIds.length > 0
          ? await this.prisma.vessel.findMany({
              where: { id: { in: allVesselIds } },
              select: { id: true, vesselName: true },
            })
          : [];

      const vesselMap = new Map<string, string>(
        vessels.map((v) => [v.id, v.vesselName]),
      );

      // Remove passwords and enrich with fleet and vessel details
      const usersWithoutPasswords = users.map(({ password, ...user }) => {
        const userVessels = (user.vesselIds || []).map((vid) => ({
          id: vid,
          name: vesselMap.get(vid) || 'Unknown',
        }));

        return {
          ...user,
          vessels: userVessels,
        };
      });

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

  async findUserById(id: string, role: string, companyId?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      let user;
      if (role === 'SUPER-ADMIN') {
        user = await this.prisma.user.findUnique({
          where: {
            id,
          },
          include: {
            role: true,
          },
        });
      } else {
        const where: any = { id };
        where.companyId = companyId;

        user = await this.prisma.user.findFirst({
          where,
          include: {
            role: true,
            company: {
              select: {
                name: true,
              },
            },
            vessels: true,
          },
        });
        if (user && user.isDeleted === true) {
          throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
        }
      }
      if (!user) {
        throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
      }

      let vesselDetails = [];

      const vesselWhereClauses: any[] = [];

      if (user.vesselIds && user.vesselIds.length > 0) {
        vesselWhereClauses.push({ id: { in: user.vesselIds } });
      }

      if (user.role?.name === 'fleet manager') {
        if (user.fleetId) {
          vesselWhereClauses.push({ fleetId: user.fleetId });
        } else if (user.fleetName) {
          // fallback: legacy string-based lookup
          vesselWhereClauses.push({ fleet: { name: user.fleetName } });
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
            fleet: true,
          },
        });

        vesselDetails = vessels.map((v) => ({
          id: v.id,
          name: v.vesselName,
          imoNumber: v.imoNumber,
          reportStatDate: v.reportStatDate,
          fleet: v.fleet,
        }));
      }

      const { password, vesselIds, ...rest } = user;
      const userWithoutPassword = {
        ...rest,
        vesselIds: vesselDetails,
      };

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

  async updateUserByIdAndCompany(
    id: string,
    updateUserDto: UpdateUserDto,
    role: string,
  ) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      if (!updateUserDto) {
        throw new HttpException(
          pleaseProvideRequireFields,
          HttpStatus.BAD_REQUEST,
        );
      }
      const user = await this.prisma.user.findFirst({
        where: { id },
      });
      if (!user) {
        throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
      }
      if (role !== 'SUPER-ADMIN' && updateUserDto.isDeleted !== false) {
        if (user.isDeleted === true) {
          throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
        }
      }
      if (updateUserDto.email) {
        updateUserDto.email = updateUserDto.email.toLowerCase().trim();
        const existingUser = await this.prisma.user.findUnique({
          where: { email: updateUserDto.email },
        });
        if (existingUser && existingUser.id !== id) {
          throw new HttpException(userAlreadyExists, HttpStatus.BAD_REQUEST);
        }
      }

      if (updateUserDto.password) {
        throw new HttpException(
          "Password can't update",
          HttpStatus.BAD_REQUEST,
        );
      }
      if (updateUserDto.name) {
        updateUserDto.name = updateUserDto.name.trim();
      }
      const updateData: any = {};
      if (updateUserDto.name) updateData.name = updateUserDto.name;
      if (updateUserDto.email) updateData.email = updateUserDto.email;
      if (updateUserDto.password) updateData.password = updateUserDto.password;
      if (updateUserDto.roleId) updateData.roleId = updateUserDto.roleId;
      if (updateUserDto.status) updateData.status = updateUserDto.status;
      if (updateUserDto.vesselIds)
        updateData.vesselIds = updateUserDto.vesselIds;
      if (updateUserDto.phoneNumber)
        updateData.phoneNumber = updateUserDto.phoneNumber;
      if (updateUserDto.fleetId !== undefined)
        updateData.fleetId = updateUserDto.fleetId;
      if (updateUserDto.fleetName !== undefined)
        updateData.fleetName = updateUserDto.fleetName;
      if (updateUserDto.isDeleted !== undefined) {
        updateData.isDeleted = updateUserDto.isDeleted;
        if (updateUserDto.isDeleted === false) {
          updateData.status = UserStatus.ACTIVE;
        }
      }
      const updatedUser = await this.prisma.user.update({
        where: { id },
        data: updateData,
        include: {
          role: true,
        },
      });

      // Handle vessel assignment (Append/Overwrite ownership for provided IDs only)
      if (updateUserDto.vesselIds && updateUserDto.vesselIds.length > 0) {
        await this.prisma.vessel.updateMany({
          where: {
            id: {
              in: updateUserDto.vesselIds,
            },
            companyId: updatedUser.companyId,
          },
          data: {
            assignedToId: id,
            isAssigned: true,
          },
        });
      }
      const { password, ...userWithoutPassword } = updatedUser;

      return response(
        HttpStatus.OK,
        userUpdatedSuccessfully,
        userWithoutPassword,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async deleteUserById(id: string, role?: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      const user = await this.prisma.user.findUnique({
        where: { id },
        include: { role: true },
      });
      if (!user) {
        throw new HttpException(userNotFound, HttpStatus.BAD_REQUEST);
      }

      // If user is a superintendent, unassign their vessels
      if (user.role?.name === ROLES.SUPERINTENDENT) {
        await this.prisma.vessel.updateMany({
          where: { assignedToId: id },
          data: {
            assignedToId: null,
            isAssigned: false,
          },
        });
        // Clear vesselIds array for the user
        await this.prisma.user.update({
          where: { id },
          data: { vesselIds: [] },
        });
      }

      let deletedUser;
      if (role === 'SUPER-ADMIN') {
        deletedUser = await this.prisma.user.delete({ where: { id } });
      } else {
        deletedUser = await this.prisma.user.update({
          where: { id },
          data: { isDeleted: true },
        });
      }
      const { password, ...userWithoutPassword } = deletedUser;
      return response(
        HttpStatus.OK,
        userDeletedSuccessfully,
        userWithoutPassword,
      );
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
