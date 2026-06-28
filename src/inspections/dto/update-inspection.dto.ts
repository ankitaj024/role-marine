import { PartialType } from '@nestjs/swagger';
import { CreateInspectionDto } from './create-inspection.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class UpdateInspectionDto extends PartialType(CreateInspectionDto) {
  @ApiPropertyOptional({ description: 'Summary report of the inspection' })
  @IsOptional()
  @IsString()
  summary?: string;
}
