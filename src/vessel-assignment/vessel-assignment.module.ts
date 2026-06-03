import { Module } from '@nestjs/common';
import { VesselAssignmentService } from './vessel-assignment.service';
import { VesselAssignmentController } from './vessel-assignment.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [VesselAssignmentController],
  providers: [VesselAssignmentService],
  exports: [VesselAssignmentService],
})
export class VesselAssignmentModule {}
