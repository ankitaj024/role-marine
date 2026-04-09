import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class AdvanceDefectStatusDto {
  @ApiProperty({
    example: 'Repair completed, all systems checked.',
    description: 'Optional message or note for this status advancement',
    required: false,
  })
  @IsString()
  @IsOptional()
  message?: string;
}
