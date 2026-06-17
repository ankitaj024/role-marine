import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsArray,
  IsUUID,
} from 'class-validator';
import { TemplateCategory } from '@prisma/client';

export class CreateTemplateDto {
  @ApiProperty({
    example: 'Vessel Technical Inspection',
    description: 'Name of the template',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    enum: TemplateCategory,
    example: 'TECHNICAL',
    description: 'Category of the template',
  })
  @IsEnum(TemplateCategory)
  @IsNotEmpty()
  category: TemplateCategory;

  @ApiProperty({
    example: '1.0',
    description: 'Version of the template',
    default: '1.0',
  })
  @IsString()
  @IsNotEmpty()
  version: string;

  @ApiPropertyOptional({
    example: 'Standard checklist for technical vessel audits',
    description: 'Detailed description',
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['HARBOUR', 'OSV'],
    description: 'Applicable vessel types',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  applicableTypes?: string[];

  @ApiPropertyOptional({
    example: 'system-xlsx',
    description: 'Source system imported from',
  })
  @IsString()
  @IsOptional()
  importedFrom?: string;

  @ApiPropertyOptional({
    example: 'd3b07384-d113-49cd-a5d6-8488e07823e5',
    description: 'Associated Role ID',
  })
  @IsUUID()
  @IsOptional()
  roleId?: string;

  @ApiPropertyOptional({
    enum: ['INTERNAL', 'EXTERNAL'],
    example: 'INTERNAL',
    description: 'Type of inspection',
  })
  @IsEnum(['INTERNAL', 'EXTERNAL'])
  @IsOptional()
  inspectionType?: 'INTERNAL' | 'EXTERNAL';
}
