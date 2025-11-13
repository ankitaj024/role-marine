import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { 
  internalServerError, 
  pleaseProvideRequireFields, 
  pleaseProvideValidId, 
  companyAlreadyExists, 
  companyCreatedSuccessfully, 
  companyDeletedSuccessfully, 
  companyfoundSuccessfully, 
  companyNotFound, 
  companyUpdatedSuccessfully,
  invalidEmail 
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';
import * as bcrypt from 'bcrypt';
import { CompanyStatus } from '@prisma/client';
import * as argon2 from 'argon2';


@Injectable()
export class CompanyService {
  constructor(private readonly prisma: PrismaService) { }
  
  async create(createCompanyDto: CreateCompanyDto) {
    try {
      if (!createCompanyDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(createCompanyDto.email)) {
        throw new HttpException(invalidEmail, HttpStatus.BAD_REQUEST);
      }

      createCompanyDto.email = createCompanyDto.email.toLowerCase().trim();
      createCompanyDto.name = createCompanyDto.name.trim();

      // Check if company already exists
      const existingCompany = await this.prisma.company.findUnique({
        where: {
          email: createCompanyDto.email,
        },
      });
      if (existingCompany) {
        throw new HttpException(companyAlreadyExists, HttpStatus.BAD_REQUEST);
      }

      // Hash password
      const hashedPassword = await argon2.hash(createCompanyDto.password, {
        type: argon2.argon2id,
        memoryCost: 2 ** 16,
        timeCost: 5,
        parallelism: 1,
      });

      // Create company
      const newCompany = await this.prisma.company.create({
        data: {
          ...createCompanyDto,
          password: hashedPassword,
          status: (createCompanyDto.status as CompanyStatus) || CompanyStatus.ACTIVE,
          role: 'COMPANY',
        },
      });

      // Remove password from response
      const { password, ...companyWithoutPassword } = newCompany;

      return response(HttpStatus.CREATED, companyCreatedSuccessfully, companyWithoutPassword);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  async findAllCompanies(page: number, limit: number, search: string) {
    try {
      const companies = await this.prisma.company.findMany({
        skip: (page - 1) * limit,
        take: limit,
        where: {
          role: 'COMPANY',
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
      const companiesWithoutPasswords = companies.map(({ password, ...company }) => company);

      return response(HttpStatus.OK, companyfoundSuccessfully, companiesWithoutPasswords);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  async findCompanyById(id: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      const company = await this.prisma.company.findUnique({
        where: {
          id: id,
        },
      });
      if (!company || company.role !== 'COMPANY') {
        throw new HttpException(companyNotFound, HttpStatus.NOT_FOUND);
      }

      // Remove password from response
      const { password, ...companyWithoutPassword } = company;

      return response(HttpStatus.OK, companyfoundSuccessfully, companyWithoutPassword);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  async updateCompany(id: string, updateCompanyDto: UpdateCompanyDto) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      if (!updateCompanyDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }

      const company = await this.prisma.company.findUnique({ where: { id: id } });
      if (!company || company.role !== 'COMPANY') {
        throw new HttpException(companyNotFound, HttpStatus.NOT_FOUND);
      }

      // If email is being updated, validate and check uniqueness
      if (updateCompanyDto.email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(updateCompanyDto.email)) {
          throw new HttpException(invalidEmail, HttpStatus.BAD_REQUEST);
        }

        updateCompanyDto.email = updateCompanyDto.email.toLowerCase().trim();

        const existingCompany = await this.prisma.company.findUnique({
          where: { email: updateCompanyDto.email },
        });

        if (existingCompany && existingCompany.id !== id) {
          throw new HttpException(companyAlreadyExists, HttpStatus.BAD_REQUEST);
        }
      }

      // If password is being updated, hash it
      if (updateCompanyDto.password) {
        updateCompanyDto.password = await bcrypt.hash(updateCompanyDto.password, 10);
      }

      // Normalize name if provided
      if (updateCompanyDto.name) {
        updateCompanyDto.name = updateCompanyDto.name.trim();
      }

      // Prepare update data with proper typing
      const updateData: any = {};
      if (updateCompanyDto.name) updateData.name = updateCompanyDto.name;
      if (updateCompanyDto.email) updateData.email = updateCompanyDto.email;
      if (updateCompanyDto.password) updateData.password = updateCompanyDto.password;
      if (updateCompanyDto.status) updateData.status = updateCompanyDto.status;

      const updatedCompany = await this.prisma.company.update({
        where: { id },
        data: updateData,
      });

      // Remove password from response
      const { password, ...companyWithoutPassword } = updatedCompany;

      return response(HttpStatus.OK, companyUpdatedSuccessfully, companyWithoutPassword);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  async deleteCompany(id: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      const company = await this.prisma.company.findUnique({ where: { id: id } });
      if (!company || company.role !== 'COMPANY') {
        throw new HttpException(companyNotFound, HttpStatus.BAD_REQUEST);
      }
      const deletedCompany = await this.prisma.company.delete({ where: { id: id } });
      
      // Remove password from response
      const { password, ...companyWithoutPassword } = deletedCompany;

      return response(HttpStatus.OK, companyDeletedSuccessfully, companyWithoutPassword);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }
}

