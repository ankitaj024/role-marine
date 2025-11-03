import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma/prisma.service';
import { AuthModule } from './auth/auth.module';
import { RoleModule } from './role/role.module';
import { UserModule } from './user/user.module';
import { SuperAdminModule } from './superadmin/superadmin.module';
import { CompanyModule } from './company/company.module';

@Module({
  imports: [AuthModule, RoleModule, UserModule, SuperAdminModule, CompanyModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
