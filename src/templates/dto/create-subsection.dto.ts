import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsInt, Min, IsUUID } from 'class-validator';

export class CreateSubsectionDto {
  @ApiProperty({
    example: 'd3b07384-d113-49cd-a5d6-8488e07823e5',
    description: 'Parent section ID (UUID)',
  })
  @IsUUID()
  @IsNotEmpty()
  sectionId: string;

  @ApiProperty({
    example: 'SUB-A1',
    description: 'Unique subsection code per section',
  })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({
    example: 'Main Propulsion Engines',
    description: 'Subsection title',
  })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional({
    example: 0,
    description: 'Sorting order rank of the subsection',
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  sortOrder?: number;
}
