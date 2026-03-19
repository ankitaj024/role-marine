import { Module } from '@nestjs/common';
import { DefectAttachmentService } from './defect-attachment.service';
import { DefectAttachmentController } from './defect-attachment.controller';
import { PrismaService } from '../prisma/prisma.service';
import { UploadModule } from '../upload/upload.module';

@Module({
  imports: [UploadModule],
  controllers: [DefectAttachmentController],
  providers: [DefectAttachmentService, PrismaService],
  exports: [DefectAttachmentService],
})
export class DefectAttachmentModule {}

