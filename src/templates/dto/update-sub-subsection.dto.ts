import { PartialType } from '@nestjs/swagger';
import { CreateSubSubsectionDto } from './create-sub-subsection.dto';

export class UpdateSubSubsectionDto extends PartialType(CreateSubSubsectionDto) {}
