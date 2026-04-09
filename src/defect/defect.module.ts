import { Module } from '@nestjs/common';
import { DefectService } from './defect.service';
import { DefectController } from './defect.controller';
import { PrismaService } from '../prisma/prisma.service';

import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [NotificationModule],
  controllers: [DefectController],
  providers: [DefectService, PrismaService],
  exports: [DefectService],
})
export class DefectModule { }

