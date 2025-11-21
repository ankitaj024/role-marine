import { Module } from '@nestjs/common';
import { DefectService } from './defect.service';
import { DefectController } from './defect.controller';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  controllers: [DefectController],
  providers: [DefectService, PrismaService],
  exports: [DefectService],
})
export class DefectModule {}

