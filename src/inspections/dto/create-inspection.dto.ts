import {
  IsString,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsUUID,
  IsDateString,
  IsArray,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InspectionType } from '@prisma/client';


export class CreateInspectionDto {
  @ApiProperty({ description: 'Vessel ID' })
  @IsUUID()
  vesselId: string;

  @ApiPropertyOptional({ description: 'Optional Template ID' })
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @ApiProperty({ enum: InspectionType, description: 'Inspection type' })
  @IsEnum(InspectionType)
  type: InspectionType;

  @ApiProperty({ description: 'Port where inspection takes place' })
  @IsString()
  port: string;

  @ApiProperty({ description: 'Date of the inspection' })
  @IsDateString()
  inspectionDate: string;

  @ApiPropertyOptional({ description: 'Inspector name' })
  @IsOptional()
  @IsString()
  inspectorName?: string;

  @ApiPropertyOptional({ description: 'Inspector company' })
  @IsOptional()
  @IsString()
  inspectorCompany?: string;

  @ApiPropertyOptional({ description: 'Start time (HH:MM)' })
  @IsOptional()
  @IsString()
  startTime?: string;

  @ApiPropertyOptional({ description: 'End time (HH:MM)' })
  @IsOptional()
  @IsString()
  endTime?: string;

  @ApiPropertyOptional({ type: [String], description: 'Attendees list' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attendees?: string[];

  @ApiPropertyOptional({ description: 'Is external inspection?' })
  @IsOptional()
  @IsBoolean()
  isExternal?: boolean;

  @ApiPropertyOptional({ description: 'External reference code' })
  @IsOptional()
  @IsString()
  externalRef?: string;

  // Set by controller from request context if not provided
  companyId?: string;
  createdById?: string;
  inspectorId?: string;
}
