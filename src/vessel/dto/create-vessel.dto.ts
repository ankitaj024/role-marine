import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsInt,
  IsDateString,
  IsUUID,
  IsNumber,
  IsBoolean,
  MaxLength
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateVesselDto {
  @ApiProperty({ example: 'uuid-company-id', description: 'Company ID' })
  @IsUUID()
  @IsNotEmpty()
  companyId: string;

  @ApiProperty({ example: 'Ocean King', description: 'Vessel name' })
  @IsString()
  @IsNotEmpty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(25)
  vesselName: string;

  @ApiProperty({ example: 98786674, description: 'Vessel IMO number' })
  @IsString()
  @IsNotEmpty()
  imoNumber: number;

  @ApiProperty({
    example: 'Bulk Carrier',
    description: 'Vessel type',
    required: false,
  })
  @IsString()
  @IsOptional()
  vesselType?: string;

  @ApiProperty({
    example: 'Cargo',
    description: 'Vessel category',
    required: false,
  })
  @IsString()
  @IsOptional()
  vesselCatagory?: string;

  @ApiProperty({
    example: 'Panama',
    description: 'Vessel flag',
    required: false,
  })
  @IsString()
  @IsOptional()
  vesselFlag?: string;

  @ApiProperty({
    example: '123456789',
    description: 'Local mobile number',
    required: false,
  })
  @IsString()
  @IsOptional()
  localMobileNumber?: string;

  @ApiProperty({
    example: '987654321',
    description: 'Satellite phone number',
    required: false,
  })
  @IsString()
  @IsOptional()
  satellitePhoneNumber?: string;

  @ApiProperty({
    example: '2025-11-06T00:00:00.000Z',
    description: 'Report stat date',
  })
  @IsString()
  @IsOptional()
  reportStatDate: string;

  @ApiProperty({ example: 2005, description: 'Year of build', required: false })
  @IsInt()
  @IsOptional()
  yearOfBuild?: number;

  @ApiProperty({
    example: 'Lloyds Register',
    description: 'Classification society',
    required: false,
  })
  @IsString()
  @IsOptional()
  vesselClassificationSociety?: string;

  @ApiProperty({
    example: 23500,
    description: 'Gross register tonnage',
    required: false,
  })
  @IsInt()
  @IsOptional()
  grossRegisterTonnage?: number;

  @ApiProperty({
    example: 13400,
    description: 'Net register tonnage',
    required: false,
  })
  @IsInt()
  @IsOptional()
  netRegisterTonnage?: number;

  @ApiProperty({ example: 55000, description: 'Deadweight', required: false })
  @IsInt()
  @IsOptional()
  deadWeight?: number;

  @ApiProperty({
    example: 199.8,
    description: 'Length overall (m)',
    required: false,
  })
  @IsNumber()
  @IsOptional()
  lengthOverall?: number;

  @ApiProperty({
    example: 34.3,
    description: 'Length Between Perpendiculars',
    required: false,
  })
  @IsNumber()
  @IsOptional()
  lengthBetweenPerpendiculars?: number;

  @ApiProperty({
    example: 35.3,
    description: 'Depth moulded (m)',
    required: false,
  })
  @IsNumber()
  @IsOptional()
  depthMoulded?: number;

  @ApiProperty({
    example: 32.3,
    description: 'Breadth moulded (m)',
    required: false,
  })
  @IsNumber()
  @IsOptional()
  breadthMoulded?: number;

  @ApiProperty({
    example: 12.5,
    description: 'Summer draft (m)',
    required: false,
  })
  @IsNumber()
  @IsOptional()
  summerDraft?: number;

  @ApiProperty({
    example: 'ACTIVE',
    description: 'Vessel status (ACTIVE, INACTIVE)',
    required: false,
  })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiProperty({
    example: 'https://example.com/attachment-key',
    description: 'Attachment key for vessel documents',
    required: false,
  })
  @IsString()
  @IsOptional()
  attachmentKey?: string;

  @ApiProperty({
    example: "true || false",
    description: 'is assigned to anybody',
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  isAssigned: boolean = false;

  @ApiProperty({
    example: 'FLEET_A',
    description: 'Fleet number',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  fleetId?: string;

  @ApiProperty({
    example: 'uuid-user-id',
    description: 'Assigned to user ID',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  assignedToId?: string;
}

