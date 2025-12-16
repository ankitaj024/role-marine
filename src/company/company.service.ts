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
import { CompanyStatus } from '@prisma/client';

@Injectable()
export class CompanyService {
  constructor(private readonly prisma: PrismaService) { }

  // ----------------------------------------------
  // CREATE COMPANY
  // ----------------------------------------------
  async create(createCompanyDto: CreateCompanyDto) {
    try {
      if (!createCompanyDto) {
        throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
      }

      // Validate email
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(createCompanyDto.email)) {
        throw new HttpException(invalidEmail, HttpStatus.BAD_REQUEST);
      }

      createCompanyDto.email = createCompanyDto.email.toLowerCase().trim();
      createCompanyDto.name = createCompanyDto.name.trim();

      // Check if company already exists by email
      const existingCompany = await this.prisma.company.findUnique({
        where: { email: createCompanyDto.email },
      });

      if (existingCompany) {
        throw new HttpException(companyAlreadyExists, HttpStatus.BAD_REQUEST);
      }

      const newCompany = await this.prisma.company.create({
        data: {
          ...createCompanyDto,
          status: createCompanyDto.status || CompanyStatus.ACTIVE,
        },
      });

      return response(HttpStatus.CREATED, companyCreatedSuccessfully, newCompany);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // GET ALL COMPANIES
  // ----------------------------------------------
  async findAllCompanies(page: number, limit: number, search: string) {
    try {
      const companies = await this.prisma.company.findMany({
        skip: (page - 1) * limit,
        take: limit,
        where: {
          name: { contains: search, mode: 'insensitive' },
          email: { contains: search, mode: 'insensitive' },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      return response(HttpStatus.OK, companyfoundSuccessfully, companies);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // GET COMPANY BY ID
  // ----------------------------------------------
  async findCompanyById(id: string, role: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }
      let company;
      if (role === 'SUPER-ADMIN') {
        company = await this.prisma.company.findUnique({ where: { id } });

      }
      else {
        company = await this.prisma.company.findUnique({ where: { id } });
        if (company.isDeleted === true) {
          throw new HttpException(companyNotFound, HttpStatus.NOT_FOUND);
        }
      }
      if (!company) {
        throw new HttpException(companyNotFound, HttpStatus.NOT_FOUND);
      }

      return response(HttpStatus.OK, companyfoundSuccessfully, company);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // UPDATE COMPANY
  // ----------------------------------------------
  async updateCompany(id: string, updateCompanyDto: UpdateCompanyDto, role:string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      let company;
      if (role === 'SUPER-ADMIN') {
        company = await this.prisma.company.findUnique({ where: { id } });

      }
      else {
        company = await this.prisma.company.findUnique({ where: { id } });
        if (company.isDeleted === true) {
          throw new HttpException(companyNotFound, HttpStatus.NOT_FOUND);
        }
      }

      if (!company) {
        throw new HttpException(companyNotFound, HttpStatus.NOT_FOUND);
      }

      // Email validation and uniqueness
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

      if (updateCompanyDto.name) {
        updateCompanyDto.name = updateCompanyDto.name.trim();
      }

      const updatedCompany = await this.prisma.company.update({
        where: { id },
        data: updateCompanyDto,
      });

      return response(HttpStatus.OK, companyUpdatedSuccessfully, updatedCompany);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }

  // ----------------------------------------------
  // DELETE COMPANY
  // ----------------------------------------------
  async deleteCompany(id: string) {
    try {
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      const company = await this.prisma.company.findUnique({ where: { id } });

      if (!company) {
        throw new HttpException(companyNotFound, HttpStatus.BAD_REQUEST);
      }

      const softDeletedCompany = await this.prisma.company.update({ where: { id }, data: { isDeleted: true } });

      return response(HttpStatus.OK, companyDeletedSuccessfully, softDeletedCompany);
    } catch (error) {
      return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
    }
  }
}
