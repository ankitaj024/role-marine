import { Module } from '@nestjs/common';
import { SuperAdminService } from './superadmin.service';
import { SuperAdminController } from './superadmin.controller';
import { PrismaService } from '../prisma/prisma.service';
import { RoleModule } from '../role/role.module';
import { CompanyModule } from '../company/company.module';
import { RoleService } from '../role/role.service';
import { CompanyService } from '../company/company.service';

@Module({
  imports: [RoleModule, CompanyModule],
  controllers: [SuperAdminController],
  providers: [SuperAdminService, PrismaService, RoleService, CompanyService],
})
export class SuperAdminModule {}

