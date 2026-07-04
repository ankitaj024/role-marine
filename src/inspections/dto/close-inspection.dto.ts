import { IsString, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class CloseInspectionDto {
  @ApiPropertyOptional({ description: 'Optional final summary report of the inspection' })
  @IsOptional()
  @IsString()
  summary?: string;

  @ApiPropertyOptional({ description: 'Condition notes for conditional closure. Empty/null means unconditional.' })
  @IsOptional()
  @IsString()
  condition?: string;
}
