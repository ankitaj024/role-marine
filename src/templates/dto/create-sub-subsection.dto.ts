import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsInt, Min, IsUUID } from 'class-validator';

export class CreateSubSubsectionDto {
  @ApiProperty({
    example: 'd3b07384-d113-49cd-a5d6-8488e07823e5',
    description: 'Parent subsection ID (UUID)',
  })
  @IsUUID()
  @IsNotEmpty()
  subsectionId: string;

  @ApiProperty({
    example: 'Auxiliary Machinery Parts',
    description: 'Sub-subsection title',
  })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional({
    example: 0,
    description: 'Sorting order rank of the sub-subsection',
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  sortOrder?: number;
}
