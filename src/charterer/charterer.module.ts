import { Module } from '@nestjs/common';
import { ChartererService } from './charterer.service';
import { ChartererController } from './charterer.controller';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  controllers: [ChartererController],
  providers: [ChartererService, PrismaService],
})
export class ChartererModule {}

