import { ApiProperty } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { FleetStatus } from '@prisma/client';

export class CreateFleetDto {
  @ApiProperty({ example: 'Fleet A', description: 'Name of the fleet' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'uuid-company-id', description: 'Company ID' })
  @IsUUID()
  @IsNotEmpty()
  companyId: string;

  @ApiProperty({
    example: 'uuid-user-id',
    description: 'Fleet Manager user ID',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  fleetManagerId?: string;

  @ApiProperty({
    example: 'ACTIVE',
    description: 'Status of the fleet',
    enum: FleetStatus,
    required: false,
  })
  @IsEnum(FleetStatus)
  @IsOptional()
  status?: FleetStatus;
}
