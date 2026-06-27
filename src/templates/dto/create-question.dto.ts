import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsBoolean,
  IsInt,
  Min,
  IsUUID,
  IsArray,
} from 'class-validator';
import { QuestionResponseType, DefectSeverity } from '@prisma/client';

export class CreateQuestionDto {
  @ApiPropertyOptional({ example: 'ME-01-002', description: 'Unique question code (auto-generated if omitted)' })
  @IsString()
  @IsOptional()
  code?: string;

  @ApiProperty({
    example: 'section-uuid-here',
    description: 'Target Section ID',
  })
  @IsUUID()
  @IsNotEmpty()
  sectionId: string;

  @ApiPropertyOptional({
    example: 'subsection-uuid-here',
    description: 'Target Subsection ID',
  })
  @IsUUID()
  @IsOptional()
  subsectionId?: string;

  @ApiPropertyOptional({
    example: 'sub-subsection-uuid-here',
    description: 'Target Sub-subsection ID',
  })
  @IsUUID()
  @IsOptional()
  subSubsectionId?: string;

  @ApiProperty({
    example: 'Are all main engine parameter alarms functional?',
    description: 'Question text',
  })
  @IsString()
  @IsNotEmpty()
  text: string;

  @ApiPropertyOptional({
    example: 'Refer to Maker manual Section 4 for details',
    description: 'Guidance notes for inspectors',
  })
  @IsString()
  @IsOptional()
  guidanceNote?: string;

  @ApiPropertyOptional({
    example: 'Upload a picture of the console testing sheet',
    description: 'Evidence guidance',
  })
  @IsString()
  @IsOptional()
  evidenceNote?: string;

  @ApiProperty({
    enum: QuestionResponseType,
    example: 'OK_NOTOK',
    description: 'Expected response structure',
  })
  @IsEnum(QuestionResponseType)
  @IsNotEmpty()
  responseType: QuestionResponseType;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether the answer is mandatory',
  })
  @IsBoolean()
  @IsOptional()
  isMandatory?: boolean;

  @ApiPropertyOptional({
    enum: DefectSeverity,
    example: 'HIGH',
    description: 'Default finding severity if NOT OK',
  })
  @IsEnum(DefectSeverity)
  @IsOptional()
  defaultSeverity?: DefectSeverity;

  @ApiPropertyOptional({
    example: 'TECHNICAL',
    description: 'Default department responsible',
  })
  @IsString()
  @IsOptional()
  defaultDept?: string;

  @ApiPropertyOptional({
    example: false,
    description: 'Whether evidence is mandatory on failure',
  })
  @IsBoolean()
  @IsOptional()
  requiresEvidenceIfFail?: boolean;

  @ApiPropertyOptional({
    type: [String],
    example: ['ALL'],
    description: 'Vessel types that this question is applicable to',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  applicableVesselTypes?: string[];

  @ApiPropertyOptional({
    example: 0,
    description: 'Ordering rank of the question',
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  sortOrder?: number;
}
