import { OmitType } from '@nestjs/swagger';
import { CreateDefectDto } from './create-defect.dto';
import { IsOptional, IsUUID } from 'class-validator';

export class CreateDefectCsvRowDto extends OmitType(CreateDefectDto, ['createdById'] as const) {
    @IsOptional()
    @IsUUID()
    createdById?: string;
}
