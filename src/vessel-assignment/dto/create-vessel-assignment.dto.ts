import { IsNotEmpty, IsOptional, IsString, IsUUID, IsDateString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateVesselAssignmentDto {
  @ApiProperty({ example: 'uuid-vessel-id', description: 'Vessel ID' })
  @IsUUID()
  @IsNotEmpty()
  vesselId: string;

  @ApiProperty({ example: 'PSV', description: 'Vessel or assignment type', required: false })
  @IsString()
  @IsOptional()
  type?: string;

  @ApiProperty({ example: 'uuid-company-id', description: 'Company ID' })
  @IsUUID()
  @IsNotEmpty()
  companyId: string;

  @ApiProperty({ example: 'uuid-fleet-id', description: 'Fleet ID', required: false })
  @IsUUID()
  @IsOptional()
  fleetId?: string;

  @ApiProperty({ example: 'uuid-user-id', description: 'Technical Superintendent User ID', required: false })
  @IsUUID()
  @IsOptional()
  techSupId?: string;

  @ApiProperty({ example: 'uuid-user-id', description: 'Marine Superintendent User ID', required: false })
  @IsUUID()
  @IsOptional()
  marineSupId?: string;

  @ApiProperty({ example: 'uuid-user-id', description: 'HSE Superintendent User ID', required: false })
  @IsUUID()
  @IsOptional()
  hseSupId?: string;

  @ApiProperty({ example: 'uuid-user-id', description: 'Vessel Staff User ID (previously staffId)', required: false })
  @IsUUID()
  @IsOptional()
  vesselStaffId?: string;

  @ApiProperty({ example: 'Chief Engineer', description: 'Vessel Staff Rank', required: false })
  @IsString()
  @IsOptional()
  vesselStaffRank?: string;

  @ApiProperty({ example: 'uuid-user-id', description: 'Master User ID', required: false })
  @IsUUID()
  @IsOptional()
  masterId?: string;

  @ApiProperty({ example: 'uuid-user-id', description: 'Chief Engineer User ID', required: false })
  @IsUUID()
  @IsOptional()
  chiefEngineerId?: string;

  @ApiProperty({ example: 'uuid-user-id', description: '2nd Engineer User ID', required: false })
  @IsUUID()
  @IsOptional()
  secondEngineerId?: string;

  @ApiProperty({ example: 'uuid-user-id', description: 'Chief Officer User ID', required: false })
  @IsUUID()
  @IsOptional()
  chiefOfficerId?: string;

  @ApiProperty({ example: 'uuid-user-id', description: 'ETO User ID', required: false })
  @IsUUID()
  @IsOptional()
  etoId?: string;

  @ApiProperty({ example: 'uuid-user-id', description: 'Fleet Manager User ID', required: false })
  @IsUUID()
  @IsOptional()
  fleetManagerId?: string;

  @ApiProperty({ example: 'uuid-user-id', description: 'DPA User ID', required: false })
  @IsUUID()
  @IsOptional()
  dpaId?: string;

  @ApiProperty({ example: 'ACTIVE', description: 'Assignment status (ACTIVE, INACTIVE, ON_ASSIGNMENT)', required: false })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiProperty({ example: 'COMPLETE', description: 'Responsibility status (COMPLETE, INCOMPLETE)', required: false })
  @IsString()
  @IsOptional()
  responsibility?: string;

  @ApiProperty({ example: '2026-06-04T00:00:00.000Z', description: 'Effective date of assignment', required: false })
  @IsDateString()
  @IsOptional()
  effectiveFrom?: string;

  @ApiProperty({ example: 'New assignment roster', description: 'Reason for assignment change', required: false })
  @IsString()
  @IsOptional()
  reasonForChange?: string;

  @ApiProperty({ example: 'Additional notes about this assignment', description: 'Assignment notes', required: false })
  @IsString()
  @IsOptional()
  notes?: string;
}
