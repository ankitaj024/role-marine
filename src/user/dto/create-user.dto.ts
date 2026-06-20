import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateUserDto {
  @ApiProperty({ example: 'John Doe', description: 'User full name' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    example: 'john.doe@example.com',
    description: 'User email address',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: '+1234567890',
    description: 'User phone number',
    required: false,
  })
  @IsString()
  @IsOptional()
  phoneNumber: string;

  @IsString()
  @IsOptional()
  password: string;

  @ApiProperty({ example: 'uuid-role-id', description: 'Role ID' })
  @IsString()
  @IsNotEmpty()
  roleId: string;

  @ApiProperty({ example: 'uuid-company-id', description: 'Comapany ID' })
  @IsString()
  @IsNotEmpty()
  companyId: string;

  @ApiProperty({
    example: 'ACTIVE',
    description: 'User status (ACTIVE, INACTIVE, SUSPENDED)',
    required: false,
  })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiProperty({
    example: 'fleet Name',
    description: 'Fleet name of user',
    required: false,
  })
  @IsString()
  @IsOptional()
  fleetName: string;

  @ApiProperty({
    example: 'uuid-fleet-id',
    description: 'Fleet ID (FK) for fleet manager association',
    required: false,
  })
  @IsString()
  @IsOptional()
  fleetId?: string;

  @ApiProperty({
    example: ['uuid-vessel-1', 'uuid-vessel-2'],
    description: 'Array of Vessel IDs to assign',
    required: false,
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  vesselIds: string[];

  @ApiProperty({
    example: 'uuid-vessel-id',
    description: 'Vessel ID (for Vessel Staff assignment)',
    required: false,
  })
  @IsString()
  @IsOptional()
  vesselId?: string;

  @ApiProperty({
    example: 'Chief Engineer',
    description: 'Rank of the Vessel Staff member',
    required: false,
  })
  @IsString()
  @IsOptional()
  vesselStaffRank?: string;

  @ApiProperty({
    example: false,
    description: 'User deleted status',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isDeleted?: boolean;

  @ApiProperty({
    example: 'UTC',
    description: 'User timezone preference',
    required: false,
  })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiProperty({
    example: 'en-GB',
    description: 'User language / locale preference',
    required: false,
  })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiProperty({
    example: 'DD-MM-YYYY',
    description: 'User date format preference',
    required: false,
  })
  @IsOptional()
  @IsString()
  dateFormat?: string;

  @ApiProperty({
    example: 'https://example.com/avatar.png',
    description: 'User avatar / profile image URL',
    required: false,
  })
  @IsOptional()
  @IsString()
  profileImage?: string;

  @ApiProperty({
    example: 'TECHNICAL',
    description: 'Superintendent type if user is a superintendent',
    required: false,
  })
  @IsOptional()
  @IsString()
  superintendentType?: string;

  @ApiProperty({
    example: { email: true, in_app: true },
    description: 'User notification preferences matrix',
    required: false,
  })
  @IsOptional()
  @IsObject()
  notifPreferences?: any;
}
