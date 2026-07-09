import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { RlsUserContext } from '../common/interfaces/rls-user-context.interface';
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
  passwordCannotBeUpdated,
  notificationPreferencesUpdatedSuccessfully,
  dataExportGeneratedSuccessfully,
  userPersonalDataErasedSuccessfully,
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import * as bcrypt from 'bcrypt';
import * as argon2 from 'argon2';
import { UserStatus } from '@prisma/client';
import * as crypto from 'crypto';
import { EmailService } from 'src/email/email.service';
import { JwtService } from '@nestjs/jwt';
import { ROLES, isSuperintendentOrDpa } from '../utils/roles.constant';

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly jwtService: JwtService,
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

      const { vesselIds, vesselId, vesselStaffRank, ...userData } = createUserDto;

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
        const roleFieldMap: Record<string, string> = {
          'Technical Superintendent': 'techSupId',
          'Marine Superintendent': 'marineSupId',
          'HSE Superintendent': 'hseSupId',
          'DPA': 'dpaId',
          'HSSEQ Manager / DPA': 'dpaId',
          'vessel staff': 'vesselStaffId',
          'Vessel Staff': 'vesselStaffId',
        };
        const roleField = roleFieldMap[newUser.role?.name];

        for (const vId of createUserDto.vesselIds) {
          const existingAssignment = await this.prisma.vesselAssignment.findFirst({
            where: { vesselId: vId, companyId: createUserDto.companyId, isDeleted: false },
          });

          if (existingAssignment) {
            await this.prisma.vesselAssignment.update({
              where: { id: existingAssignment.id },
              data: {
                ...(roleField ? { [roleField]: newUser.id } : {}),
                status: 'ACTIVE',
              },
            });
          } else {
            await this.prisma.vesselAssignment.create({
              data: {
                vesselId: vId,
                companyId: createUserDto.companyId,
                ...(roleField ? { [roleField]: newUser.id } : {}),
                status: 'ACTIVE',
              },
            });
          }
        }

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

      // Assign to vessel assignment table if role is Vessel Staff
      if (newUser.role?.name === 'Vessel Staff' && createUserDto.vesselId) {
        const rankToFieldMap: Record<string, string> = {
          'Master': 'masterId',
          'Chief Engineer': 'chiefEngineerId',
          '2nd Engineer': 'secondEngineerId',
          'Second Engineer': 'secondEngineerId',
          'Chief Officer': 'chiefOfficerId',
          'ETO': 'etoId',
        };
        const rankField = rankToFieldMap[createUserDto.vesselStaffRank || ''] || null;

        const existingAssignment = await this.prisma.vesselAssignment.findFirst({
          where: { 
            vesselId: createUserDto.vesselId, 
            companyId: createUserDto.companyId,
            isDeleted: false 
          }
        });

        const assignmentData: any = {
          vesselStaffId: newUser.id,
          vesselStaffRank: createUserDto.vesselStaffRank || null,
        };
        if (rankField) {
          assignmentData[rankField] = newUser.id;
        }

        if (existingAssignment) {
          await this.prisma.vesselAssignment.update({
            where: { id: existingAssignment.id },
            data: assignmentData
          });
        } else {
          await this.prisma.vesselAssignment.create({
            data: {
              vesselId: createUserDto.vesselId,
              companyId: createUserDto.companyId,
              status: 'ACTIVE',
              ...assignmentData
            }
          });
        }
      }

      // Assign to vessel assignment table if role is Fleet Manager
      if (newUser.role?.name === 'fleet manager') {
        const targetFleetUuid = createUserDto.fleetId || (createUserDto.fleetName && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(createUserDto.fleetName) ? createUserDto.fleetName : null);
        if (targetFleetUuid) {
          // 1. Set user.fleetId to fleet UUID to keep it clean
          await this.prisma.user.update({
            where: { id: newUser.id },
            data: { fleetId: targetFleetUuid },
          });

          // 3. Assign user to all vesselAssignments in that fleet
          const vessels = await this.prisma.vessel.findMany({
            where: { fleetId: targetFleetUuid, companyId: createUserDto.companyId, isDeleted: false },
          });

          for (const vessel of vessels) {
            const existingAssignment = await this.prisma.vesselAssignment.findFirst({
              where: { vesselId: vessel.id, companyId: createUserDto.companyId, isDeleted: false },
            });

            if (existingAssignment) {
              await this.prisma.vesselAssignment.update({
                where: { id: existingAssignment.id },
                data: { fleetManagerId: newUser.id },
              });
            } else {
              await this.prisma.vesselAssignment.create({
                data: {
                  vesselId: vessel.id,
                  companyId: createUserDto.companyId,
                  fleetId: targetFleetUuid,
                  fleetManagerId: newUser.id,
                  status: 'ACTIVE',
                },
              });
            }
          }
        }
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

      if (role !== ROLES.SUPER_ADMIN) {
        where.isDeleted = false;
      }

      const [users, total] = await Promise.all([
        this.prisma.user.findMany({
          skip: (page - 1) * limit,
          take: limit,
          where,
          include: {
            role: true,
            ...(role === ROLES.SUPER_ADMIN && {
              company: { select: { name: true } },
            }),
          },
          orderBy: {
            name: sortByName,
          },
        }),
        this.prisma.user.count({ where }),
      ]);

      const userIds = users.map((u) => u.id);
      const allAssignments = await this.prisma.vesselAssignment.findMany({
        where: {
          OR: [
            { fleetManagerId: { in: userIds } },
            { techSupId: { in: userIds } },
            { marineSupId: { in: userIds } },
            { hseSupId: { in: userIds } },
            { dpaId: { in: userIds } },
            { vesselStaffId: { in: userIds } },
            { masterId: { in: userIds } },
            { chiefEngineerId: { in: userIds } },
            { secondEngineerId: { in: userIds } },
            { chiefOfficerId: { in: userIds } },
            { etoId: { in: userIds } },
          ],
          isDeleted: false,
          status: 'ACTIVE',
        },
        include: { vessel: { select: { id: true, vesselName: true } }, fleet: { select: { id: true, name: true } } },
      });

      const userVesselsMap = new Map<string, Array<{ id: string; name: string }>>();
      const userFleetMap = new Map<string, { id: string; name: string }>();
      for (const assignment of allAssignments) {
        if (!assignment.vessel) continue;
        const vesselInfo = { id: assignment.vessel.id, name: assignment.vessel.vesselName };
        const uids = [
          assignment.fleetManagerId,
          assignment.techSupId,
          assignment.marineSupId,
          assignment.hseSupId,
          assignment.dpaId,
          assignment.vesselStaffId,
          assignment.masterId,
          assignment.chiefEngineerId,
          assignment.secondEngineerId,
          assignment.chiefOfficerId,
          assignment.etoId,
        ].filter(Boolean) as string[];

        for (const uid of uids) {
          if (!userVesselsMap.has(uid)) {
            userVesselsMap.set(uid, []);
          }
          const list = userVesselsMap.get(uid)!;
          if (!list.some(v => v.id === vesselInfo.id)) {
            list.push(vesselInfo);
          }
        }

        if (assignment.fleetManagerId && assignment.fleet && !userFleetMap.has(assignment.fleetManagerId)) {
          userFleetMap.set(assignment.fleetManagerId, { id: assignment.fleet.id, name: assignment.fleet.name });
        }
      }

      // Remove passwords and enrich with fleet and vessel details
      const usersWithoutPasswords = users.map(({ password, ...user }) => {
        const userVessels = userVesselsMap.get(user.id) || [];
        const userFleet = userFleetMap.get(user.id) || null;

        return {
          ...user,
          vessels: userVessels,
          ...(user.role?.name === ROLES.FLEET_MANAGER && userFleet ? { fleet: userFleet } : {}),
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
      if (role === ROLES.SUPER_ADMIN) {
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

      if (userVesselIds.length > 0) {
        vesselWhereClauses.push({ id: { in: userVesselIds } });
      }

      if (user.role?.name === ROLES.FLEET_MANAGER) {
        const fleetAssignments = await this.prisma.vesselAssignment.findMany({
          where: {
            fleetManagerId: user.id,
            isDeleted: false,
            status: 'ACTIVE',
          },
          select: { vesselId: true },
        });
        const fleetVesselIds = fleetAssignments.map((a) => a.vesselId);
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
          };
        });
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
      if (role !== ROLES.SUPER_ADMIN && updateUserDto.isDeleted !== false) {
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
          passwordCannotBeUpdated,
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

      if (updateUserDto.phoneNumber)
        updateData.phoneNumber = updateUserDto.phoneNumber;
      if (updateUserDto.fleetId !== undefined)
        updateData.fleetId = updateUserDto.fleetId;
      if (updateUserDto.fleetName !== undefined)
        updateData.fleetName = updateUserDto.fleetName;
      if (updateUserDto.superintendentType !== undefined)
        updateData.superintendentType = updateUserDto.superintendentType;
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
      // Handle vessel assignment updates dynamically
      if (updateUserDto.vesselIds) {
        const roleFieldMap: Record<string, string> = {
          'Technical Superintendent': 'techSupId',
          'Marine Superintendent': 'marineSupId',
          'HSE Superintendent': 'hseSupId',
          'DPA': 'dpaId',
          'HSSEQ Manager / DPA': 'dpaId',
          'vessel staff': 'vesselStaffId',
          'Vessel Staff': 'vesselStaffId',
        };
        const roleField = roleFieldMap[updatedUser.role?.name];

        if (roleField) {
          // 1. Unassign user from any vessels they were previously assigned to (that are NOT in the new list)
          await this.prisma.vesselAssignment.updateMany({
            where: {
              [roleField]: id,
              companyId: updatedUser.companyId,
              isDeleted: false,
              NOT: {
                vesselId: { in: updateUserDto.vesselIds },
              },
            },
            data: {
              [roleField]: null,
            },
          });

          // 2. Assign the user to the new vessels
          for (const vId of updateUserDto.vesselIds) {
            const existingAssignment = await this.prisma.vesselAssignment.findFirst({
              where: { vesselId: vId, companyId: updatedUser.companyId, isDeleted: false },
            });

            if (existingAssignment) {
              await this.prisma.vesselAssignment.update({
                where: { id: existingAssignment.id },
                data: {
                  [roleField]: id,
                  status: 'ACTIVE',
                },
              });
            } else {
              await this.prisma.vesselAssignment.create({
                data: {
                  vesselId: vId,
                  companyId: updatedUser.companyId,
                  [roleField]: id,
                  status: 'ACTIVE',
                },
              });
            }
          }
        }
      }

      // Handle updates to Vessel Staff assignments
      if (updatedUser.role?.name === 'Vessel Staff') {
        const vId = updateUserDto.vesselId;
        const vRank = updateUserDto.vesselStaffRank;

        if (vId !== undefined || vRank !== undefined) {
          const currentAssignment = await this.prisma.vesselAssignment.findFirst({
            where: { vesselStaffId: id, isDeleted: false }
          });

          const targetVesselId = vId !== undefined ? vId : (currentAssignment?.vesselId || null);

          const rankToFieldMap: Record<string, string> = {
            'Master': 'masterId',
            'Chief Engineer': 'chiefEngineerId',
            '2nd Engineer': 'secondEngineerId',
            'Second Engineer': 'secondEngineerId',
            'Chief Officer': 'chiefOfficerId',
            'ETO': 'etoId',
          };

          if (currentAssignment && currentAssignment.vesselId !== targetVesselId) {
            const prevRankField = rankToFieldMap[currentAssignment.vesselStaffRank || ''] || null;
            await this.prisma.vesselAssignment.update({
              where: { id: currentAssignment.id },
              data: { 
                vesselStaffId: null, 
                vesselStaffRank: null,
                ...(prevRankField ? { [prevRankField]: null } : {}),
              }
            });
          }

          if (targetVesselId) {
            const targetAssignment = await this.prisma.vesselAssignment.findFirst({
              where: { vesselId: targetVesselId, companyId: updatedUser.companyId, isDeleted: false }
            });

            const resolvedRank = vRank !== undefined ? vRank : (currentAssignment?.vesselStaffRank || null);
            const rankField = rankToFieldMap[resolvedRank || ''] || null;

            const assignmentData: any = {
              vesselStaffId: id,
              vesselStaffRank: resolvedRank,
            };
            if (rankField) {
              assignmentData[rankField] = id;
            }

            if (targetAssignment) {
              await this.prisma.vesselAssignment.update({
                where: { id: targetAssignment.id },
                data: assignmentData
              });
            } else {
              await this.prisma.vesselAssignment.create({
                data: {
                  vesselId: targetVesselId,
                  companyId: updatedUser.companyId,
                  status: 'ACTIVE',
                  ...assignmentData
                }
              });
            }
          }
        }
      }

      // Handle updates to Fleet Manager assignments
      if (updatedUser.role?.name === 'fleet manager') {
        const targetFleetUuid = updateUserDto.fleetId || (updateUserDto.fleetName && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(updateUserDto.fleetName) ? updateUserDto.fleetName : null);
        
        if (targetFleetUuid !== undefined) {
          // 1. Remove user as fleetManagerId from any vessel assignments they were previously assigned to
          await this.prisma.vesselAssignment.updateMany({
            where: { fleetManagerId: id, companyId: updatedUser.companyId },
            data: { fleetManagerId: null },
          });

          if (targetFleetUuid) {

            // 4. Assign user as fleetManagerId to all vessels in the new fleet
            const vessels = await this.prisma.vessel.findMany({
              where: { fleetId: targetFleetUuid, companyId: updatedUser.companyId, isDeleted: false },
            });

            for (const vessel of vessels) {
              const existingAssignment = await this.prisma.vesselAssignment.findFirst({
                where: { vesselId: vessel.id, companyId: updatedUser.companyId, isDeleted: false },
              });

              if (existingAssignment) {
                await this.prisma.vesselAssignment.update({
                  where: { id: existingAssignment.id },
                  data: { fleetManagerId: id },
                });
              } else {
                await this.prisma.vesselAssignment.create({
                  data: {
                    vesselId: vessel.id,
                    companyId: updatedUser.companyId,
                    fleetId: targetFleetUuid,
                    fleetManagerId: id,
                    status: 'ACTIVE',
                  },
                });
              }
            }
          }
        }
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

      // Unassign user from vessels in vessel table
      if (isSuperintendentOrDpa(user.role?.name)) {
        await this.prisma.vessel.updateMany({
          where: { assignedToId: id },
          data: {
            assignedToId: null,
            isAssigned: false,
          },
        });
      }

      // Unassign user from vesselAssignments dynamically
      const roleFieldMap: Record<string, string> = {
        'Technical Superintendent': 'techSupId',
        'Marine Superintendent': 'marineSupId',
        'HSE Superintendent': 'hseSupId',
        'DPA': 'dpaId',
        'HSSEQ Manager / DPA': 'dpaId',
        'vessel staff': 'vesselStaffId',
        'Vessel Staff': 'vesselStaffId',
      };
      const roleField = roleFieldMap[user.role?.name];
      if (roleField) {
        if (roleField === 'vesselStaffId') {
          await this.prisma.vesselAssignment.updateMany({
            where: { vesselStaffId: id, isDeleted: false },
            data: { vesselStaffId: null, vesselStaffRank: null }
          });
          await this.prisma.vesselAssignment.updateMany({
            where: { masterId: id, isDeleted: false },
            data: { masterId: null }
          });
          await this.prisma.vesselAssignment.updateMany({
            where: { chiefEngineerId: id, isDeleted: false },
            data: { chiefEngineerId: null }
          });
          await this.prisma.vesselAssignment.updateMany({
            where: { secondEngineerId: id, isDeleted: false },
            data: { secondEngineerId: null }
          });
          await this.prisma.vesselAssignment.updateMany({
            where: { chiefOfficerId: id, isDeleted: false },
            data: { chiefOfficerId: null }
          });
          await this.prisma.vesselAssignment.updateMany({
            where: { etoId: id, isDeleted: false },
            data: { etoId: null }
          });
        } else {
          await this.prisma.vesselAssignment.updateMany({
            where: { [roleField]: id, isDeleted: false },
            data: { [roleField]: null },
          });
        }
      }

      let deletedUser;
      if (role === ROLES.SUPER_ADMIN) {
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

  async findProfile(userCtx: RlsUserContext, userId: string) {
    try {
      return await this.prisma.withRLS(userCtx, async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: userId },
          include: {
            role: { select: { id: true, name: true } },
            company: { select: { id: true, name: true } },
          },
        });
        if (!user) {
          throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
        }
        const { password, ...userWithoutPassword } = user;
        return response(HttpStatus.OK, 'Profile retrieved successfully', userWithoutPassword);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async updateProfile(userCtx: RlsUserContext, userId: string, updateDto: any) {
    try {
      return await this.prisma.withRLS(userCtx, async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: userId },
        });
        if (!user) {
          throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
        }

        const updateData: any = {};
        if (updateDto.name !== undefined) updateData.name = updateDto.name.trim();
        if (updateDto.phoneNumber !== undefined) updateData.phoneNumber = updateDto.phoneNumber;
        if (updateDto.timezone !== undefined) updateData.timezone = updateDto.timezone;
        if (updateDto.language !== undefined) updateData.language = updateDto.language;
        if (updateDto.dateFormat !== undefined) updateData.dateFormat = updateDto.dateFormat;
        if (updateDto.profileImage !== undefined) updateData.profileImage = updateDto.profileImage;

        const updated = await tx.user.update({
          where: { id: userId },
          data: updateData,
        });

        const { password, ...userWithoutPassword } = updated;
        return response(HttpStatus.OK, 'Profile updated successfully', userWithoutPassword);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async updatePreferences(userCtx: RlsUserContext, userId: string, preferences: any) {
    try {
      return await this.prisma.withRLS(userCtx, async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: userId },
        });
        if (!user) {
          throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
        }

        const updated = await tx.user.update({
          where: { id: userId },
          data: {
            notifPreferences: preferences || {},
          },
        });

        const { password, ...userWithoutPassword } = updated;
        return response(HttpStatus.OK, notificationPreferencesUpdatedSuccessfully, userWithoutPassword);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async exportMyData(userCtx: RlsUserContext, userId: string, companyId: string) {
    try {
      return await this.prisma.withRLS(userCtx, async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: userId },
          include: {
            role: { select: { name: true } },
            company: { select: { name: true } },
          },
        });
        if (!user) {
          throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
        }

        const comments = await tx.defectComment.findMany({
          where: { authorId: userId },
          select: { id: true, comment: true, createdAt: true, defectId: true },
        });

        const defects = await tx.defect.findMany({
          where: { assignedToId: userId },
          select: { id: true, defectNumber: true, title: true, status: true, severity: true, createdAt: true },
        });

        const history = await tx.defectStatusHistory.findMany({
          where: { changedBy: userId },
          select: { id: true, defectId: true, status: true, workflowStatus: true, changedAt: true },
        });

        const data = {
          profile: {
             id: user.id,
             name: user.name,
             email: user.email,
             phoneNumber: user.phoneNumber,
             role: user.role?.name,
             company: user.company?.name,
             timezone: user.timezone,
             language: user.language,
             dateFormat: user.dateFormat,
             createdAt: user.createdAt,
          },
          activity: {
             commentsCount: comments.length,
             defectsCount: defects.length,
             historyCount: history.length,
          },
          comments,
          defects,
          history,
        };

        return response(HttpStatus.OK, dataExportGeneratedSuccessfully, data);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async requestErasure(userCtx: RlsUserContext, id: string) {
    try {
      return await this.prisma.withRLS(userCtx, async (tx) => {
        const user = await tx.user.findUnique({
          where: { id },
          include: { role: true },
        });
        if (!user) {
          throw new HttpException(userNotFound, HttpStatus.NOT_FOUND);
        }

        if (isSuperintendentOrDpa(user.role?.name)) {
          await tx.vessel.updateMany({
            where: { assignedToId: id },
            data: {
              assignedToId: null,
              isAssigned: false,
            },
          });
        }

        const roleFieldMap: Record<string, string> = {
          'Technical Superintendent': 'techSupId',
          'Marine Superintendent': 'marineSupId',
          'HSE Superintendent': 'hseSupId',
          'DPA': 'dpaId',
          'HSSEQ Manager / DPA': 'dpaId',
          'vessel staff': 'vesselStaffId',
          'Vessel Staff': 'vesselStaffId',
        };
        const roleField = roleFieldMap[user.role?.name];
        if (roleField) {
          await tx.vesselAssignment.updateMany({
            where: { [roleField]: id, isDeleted: false },
            data: { [roleField]: null },
          });
        }

        const anonymizedEmail = `deleted_${id.substring(0, 8)}@anonymized.local`;
        const updated = await tx.user.update({
          where: { id },
          data: {
            name: 'Anonymized User',
            email: anonymizedEmail,
            phoneNumber: '0000000000',
            password: null,
            profileImage: null,
            otp: null,
            otpExpiry: null,
            status: UserStatus.INACTIVE,
            isDeleted: true,
            vesselIds: [],
          },
        });

        const { password, ...userWithoutPassword } = updated;
        return response(
          HttpStatus.OK,
          userPersonalDataErasedSuccessfully,
          userWithoutPassword,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
