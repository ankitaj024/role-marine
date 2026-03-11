import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { internalServerError, pleaseProvideRequireFields, pleaseProvideValidId, roleAlreadyExists, roleCreatedSuccessfully, roleDeletedSuccessfully, rolefoundSuccessfully, roleNotFound, roleUpdatedSuccessfully } from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
@Injectable()
export class RoleService {
  constructor(private readonly prisma: PrismaService) { }
  async create(createRoleDto: CreateRoleDto) {
    try {
      if (!createRoleDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }
      createRoleDto.name = createRoleDto.name.toLocaleLowerCase().trim();
      const role = await this.prisma.role.findFirst({
        where: {
          name: createRoleDto.name,
        },
      });
      if (role) {
        throw new HttpException(roleAlreadyExists, HttpStatus.BAD_REQUEST);
      }
      const newRole = await this.prisma.role.create({
        data: createRoleDto,
      });
      return response(HttpStatus.CREATED, roleCreatedSuccessfully, newRole);
    }
    catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  async findAllRoles(page: number, limit: number, search: string) {
    try {
      const where = {
        name: {
          contains: search,
          mode: 'insensitive' as any,
        },
      };

      const [roles, total] = await Promise.all([
        this.prisma.role.findMany({
          skip: (page - 1) * limit,
          take: limit,
          where,
          orderBy: {
            createdAt: 'desc',
          },
        }),
        this.prisma.role.count({ where }),
      ]);

      return response(HttpStatus.OK, rolefoundSuccessfully, {
        role: roles,
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      });
    }
    catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }


  async findRoleById(id: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      const role = await this.prisma.role.findUnique({
        where: {
          id: id,
        },
      });
      if (!role) {
        throw new HttpException(roleNotFound, HttpStatus.NOT_FOUND);
      }
      return response(HttpStatus.OK, rolefoundSuccessfully, role);
    }
    catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  async updateRole(id: string, updateRoleDto: UpdateRoleDto) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      if (!updateRoleDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST)
      }
      updateRoleDto.name = updateRoleDto.name.toLocaleLowerCase().trim()
      const role = await this.prisma.role.findUnique({ where: { id: id } })
      if (!role) {
        throw new HttpException(roleNotFound, HttpStatus.NOT_FOUND)
      }
      const updateRole = await this.prisma.role.update({
        where: { id },
        data: { ...updateRoleDto },
      });
      return response(HttpStatus.OK, roleUpdatedSuccessfully, updateRole)
    }
    catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  async deleteRole(id: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      const role = await this.prisma.role.findUnique({ where: { id: id } })
      if (!role) {
        throw new HttpException(roleNotFound, HttpStatus.BAD_REQUEST)
      }
      const deletedRole = await this.prisma.role.delete({ where: { id: id } })
      return response(HttpStatus.OK, roleDeletedSuccessfully, deletedRole)
    }
    catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }
}
