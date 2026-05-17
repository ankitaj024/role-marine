import { PartialType } from '@nestjs/swagger';
import { CreateDefectAttachmentDto } from './create-defect-attachment.dto';

export class UpdateDefectAttachmentDto extends PartialType(
  CreateDefectAttachmentDto,
) {}
