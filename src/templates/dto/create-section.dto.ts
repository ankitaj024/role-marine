import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsInt, Min } from 'class-validator';

export class CreateSectionDto {
  @ApiProperty({
    example: 'SEC-A',
    description: 'Unique section code per template',
  })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({
    example: 'BRIDGE & NAVIGATION',
    description: 'Section title',
  })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional({
    example: 0,
    description: 'Sorting order rank of the section',
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  sortOrder?: number;
}
