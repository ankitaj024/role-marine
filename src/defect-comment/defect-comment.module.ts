import { Module } from '@nestjs/common';
import { DefectCommentService } from './defect-comment.service';
import { DefectCommentController } from './defect-comment.controller';
import { PrismaService } from '../prisma/prisma.service';

import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [NotificationModule],
  controllers: [DefectCommentController],
  providers: [DefectCommentService, PrismaService],
  exports: [DefectCommentService],
})
export class DefectCommentModule { }

