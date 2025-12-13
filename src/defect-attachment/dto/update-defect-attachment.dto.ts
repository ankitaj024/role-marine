import { PartialType } from '@nestjs/mapped-types';
import { CreateDefectAttachmentDto } from './create-defect-attachment.dto';

export class UpdateDefectAttachmentDto extends PartialType(CreateDefectAttachmentDto) {}

