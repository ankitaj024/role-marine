import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsArray,
  IsUUID,
} from 'class-validator';

export class CreateTemplateDto {
  @ApiProperty({
    example: 'Vessel Technical Inspection',
    description: 'Name of the template',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({
    example: 'TECHNICAL',
    description: 'Category of the template',
  })
  @IsString()
  @IsOptional()
  category?: string;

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
    type: [String],
    example: ['Tug', 'Barge'],
    description: 'Applicable vessel types for Harbour',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  Applicable_vessel_types_harbour?: string[];

  @ApiPropertyOptional({
    type: [String],
    example: ['AHTS', 'PSV'],
    description: 'Applicable vessel types for OSV',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  Applicable_vessel_types_OSV?: string[];

  @ApiPropertyOptional({
    type: [String],
    example: ['Self-Propelled', 'Non-Self-Propelled'],
    description: 'Applicable vessel types for JUB',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  Applicable_vessel_types_JUB?: string[];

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
