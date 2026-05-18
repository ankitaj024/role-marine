import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsInt,
  IsDateString,
  IsUUID,
  IsNumber,
  IsBoolean,
  MaxLength,
  IsEnum,
  ValidateIf,
  registerDecorator,
  ValidationOptions,
  ValidationArguments,
} from 'class-validator';
import { vesselCatagory, vesselSubCatagory } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';

export class CreateVesselDto {
  @ApiProperty({ example: 'uuid-company-id', description: 'Company ID' })
  @IsUUID()
  @IsNotEmpty()
  companyId: string;

  @ApiProperty({ example: 'Ocean King', description: 'Vessel name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(25)
  vesselName: string;

  @ApiProperty({
    example: 'VSL1',
    description: 'Vessel Code (4 letters)',
    required: false,
  })
  @IsString()
  @IsOptional()
  @MaxLength(10)
  vesselCode?: string;

  @ApiProperty({ example: 98786674, description: 'Vessel IMO number' })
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
    enum: vesselCatagory,
    example: vesselCatagory.OSV,
    description: 'Vessel category',
    required: false,
  })
  @IsEnum(vesselCatagory)
  @IsOptional()
  vesselCatagory?: vesselCatagory;

  @ApiProperty({
    enum: vesselSubCatagory,
    example: vesselSubCatagory.DP_2,
    description: 'Vessel sub category',
    required: false,
  })
  @IsOptional()
  @IsEnum(vesselSubCatagory)
  @IsValidVesselSubCategory({
    message: (args: ValidationArguments) => {
      const obj = args.object as CreateVesselDto;
      const cat = obj.vesselCatagory;
      if (cat === vesselCatagory.HARBOUR)
        return `Sub category should be empty for HARBOUR`;
      if (cat === vesselCatagory.OSV)
        return `Invalid sub category for OSV. Allowed: ${OSV_SUB_CATEGORIES.join(
          ', ',
        )}`;
      if (cat === vesselCatagory.JACKUP_BARGE)
        return `Invalid sub category for JACKUP_BARGE. Allowed: ${JACKUP_SUB_CATEGORIES.join(
          ', ',
        )}`;
      return 'Invalid sub category';
    },
  })
  vesselSubCatagory?: vesselSubCatagory;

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
    example: 'true || false',
    description: 'is assigned to anybody',
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  isAssigned = false;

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
    description: 'Assigned to user ID (Superintendent)',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  assignedToId?: string;

  @ApiProperty({
    example: 'uuid-user-id',
    description: 'Master (Captain) user ID',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  masterId?: string;

  @ApiProperty({
    example: 'uuid-user-id',
    description: 'Chief Engineer user ID',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  chiefEngineerId?: string;
}

const OSV_SUB_CATEGORIES: vesselSubCatagory[] = [
  vesselSubCatagory.NON_DP,
  vesselSubCatagory.DP_1,
  vesselSubCatagory.DP_2,
  vesselSubCatagory.DP_3,
];

const JACKUP_SUB_CATEGORIES: vesselSubCatagory[] = [
  vesselSubCatagory.NON_SELF_PROPELLED,
  vesselSubCatagory.SELF_PROPELLED,
  vesselSubCatagory.OTHER,
];

export function IsValidVesselSubCategory(
  validationOptions?: ValidationOptions,
) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      name: 'isValidVesselSubCategory',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          const obj = args.object as CreateVesselDto;
          const category = obj.vesselCatagory;
          const subCategory = value as vesselSubCatagory;

          // If no category is selected, rely on other validations or ignore
          if (!category) return true;

          // 1. HARBOUR -> No sub category
          if (category === vesselCatagory.HARBOUR) {
            return !subCategory;
          }

          // 2. OSV -> NON_DP, DP_1, DP_2, DP_3
          if (category === vesselCatagory.OSV) {
            return OSV_SUB_CATEGORIES.includes(subCategory);
          }

          // 3. JACKUP_BARGE -> NON_SELF_PROPELLED, SELF_PROPELLED, OTHER
          if (category === vesselCatagory.JACKUP_BARGE) {
            return JACKUP_SUB_CATEGORIES.includes(subCategory);
          }

          return true;
        },
      },
    });
  };
}
