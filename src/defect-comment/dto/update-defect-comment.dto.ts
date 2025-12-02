import { PartialType } from '@nestjs/mapped-types';
import { CreateDefectCommentDto } from './create-defect-comment.dto';

export class UpdateDefectCommentDto extends PartialType(CreateDefectCommentDto) {}

