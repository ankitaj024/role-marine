import { PartialType } from '@nestjs/swagger';
import { CreateDefectCommentDto } from './create-defect-comment.dto';

export class UpdateDefectCommentDto extends PartialType(
  CreateDefectCommentDto,
) {}
