import { IsNotEmpty, IsOptional, IsString, IsUUID, IsDateString, IsIn, IsArray } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class BulkReassignDto {
  @ApiProperty({ example: 'uuid-fleet-id', description: 'Fleet ID', required: false })
  @IsUUID()
  @IsOptional()
  fleetId?: string;

  @ApiProperty({ example: 'uuid-vessel-id', description: 'Vessel ID', required: false })
  @IsUUID()
  @IsOptional()
  vesselId?: string;

  @ApiProperty({ example: ['uuid-vessel-id'], description: 'Vessel IDs', required: false, type: [String] })
  @IsArray()
  @IsUUID(undefined, { each: true })
  @IsOptional()
  vesselIds?: string[];

  @ApiProperty({
    example: 'Technical Superintendent',
    description: 'Role name to reassign',
    enum: ['Technical Superintendent', 'Marine Superintendent', 'HSE Superintendent', 'DPA', 'Vessel Staff', 'Fleet Manager', 'Master', 'Chief Engineer', '2nd Engineer', 'Second Engineer', 'Chief Officer', 'ETO'],
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(['Technical Superintendent', 'Marine Superintendent', 'HSE Superintendent', 'DPA', 'Vessel Staff', 'Fleet Manager', 'Master', 'Chief Engineer', '2nd Engineer', 'Second Engineer', 'Chief Officer', 'ETO'])
  roleToReassign: string;

  @ApiProperty({ example: 'uuid-replace-user-id', description: 'User ID to replace' })
  @IsUUID()
  @IsNotEmpty()
  replaceUserId: string;

  @ApiProperty({ example: 'uuid-with-user-id', description: 'User ID to assign in place, or null to clear', nullable: true, required: false })
  @IsUUID()
  @IsOptional()
  withUserId?: string | null;

  @ApiProperty({ example: '2026-06-09T00:00:00.000Z', description: 'Effective date of reassignment', required: false })
  @IsDateString()
  @IsOptional()
  effectiveFrom?: string;

  @ApiProperty({ example: 'Resignation', description: 'Reason for change', required: false })
  @IsString()
  @IsOptional()
  reasonForChange?: string;

  @ApiProperty({ example: 'Assigning to new technical lead', description: 'Notes', required: false })
  @IsString()
  @IsOptional()
  notes?: string;
}
