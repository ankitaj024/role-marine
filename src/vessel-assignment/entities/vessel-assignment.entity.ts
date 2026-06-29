import { ApiProperty } from '@nestjs/swagger';

export class VesselAssignment {
  @ApiProperty({ example: 'uuid-vessel-assignment-id', description: 'Unique identifier for assignment' })
  id: string;

  @ApiProperty({ example: 'uuid-vessel-id', description: 'Vessel ID' })
  vesselId: string;

  @ApiProperty({ example: 'PSV', description: 'Vessel or assignment type', nullable: true })
  type: string | null;

  @ApiProperty({ example: 'uuid-company-id', description: 'Company ID' })
  companyId: string;

  @ApiProperty({ example: 'uuid-fleet-id', description: 'Fleet ID', nullable: true })
  fleetId: string | null;

  @ApiProperty({ example: 'uuid-user-id', description: 'Technical Superintendent ID', nullable: true })
  techSupId: string | null;

  @ApiProperty({ example: 'uuid-user-id', description: 'Marine Superintendent ID', nullable: true })
  marineSupId: string | null;

  @ApiProperty({ example: 'uuid-user-id', description: 'HSE Superintendent ID', nullable: true })
  hseSupId: string | null;

  @ApiProperty({ example: 'uuid-user-id', description: 'Vessel Staff User ID (previously staffId)', nullable: true })
  vesselStaffId: string | null;

  @ApiProperty({ example: 'Chief Engineer', description: 'Vessel Staff Rank', nullable: true })
  vesselStaffRank: string | null;

  @ApiProperty({ example: 'uuid-user-id', description: 'Master User ID', nullable: true })
  masterId: string | null;

  @ApiProperty({ example: 'uuid-user-id', description: 'Chief Engineer User ID', nullable: true })
  chiefEngineerId: string | null;

  @ApiProperty({ example: 'uuid-user-id', description: '2nd Engineer User ID', nullable: true })
  secondEngineerId: string | null;

  @ApiProperty({ example: 'uuid-user-id', description: 'Chief Officer User ID', nullable: true })
  chiefOfficerId: string | null;

  @ApiProperty({ example: 'uuid-user-id', description: 'ETO User ID', nullable: true })
  etoId: string | null;

  @ApiProperty({ example: 'uuid-user-id', description: 'DPA User ID', nullable: true })
  dpaId: string | null;

  @ApiProperty({ example: 'ACTIVE', description: 'Assignment status' })
  status: string;

  @ApiProperty({ example: 'COMPLETE', description: 'Responsibility status' })
  responsibility: string;

  @ApiProperty({ example: '2026-06-04T00:00:00.000Z', description: 'Effective date of assignment', nullable: true })
  effectiveFrom: Date | null;

  @ApiProperty({ example: 'New assignment roster', description: 'Reason for assignment change', nullable: true })
  reasonForChange: string | null;

  @ApiProperty({ example: 'Additional notes', nullable: true })
  notes: string | null;

  @ApiProperty({ example: false, description: 'Soft deletion status' })
  isDeleted: boolean;

  @ApiProperty({ example: '2026-06-04T00:00:00.000Z', description: 'Record creation timestamp' })
  createdAt: Date;

  @ApiProperty({ example: '2026-06-04T00:00:00.000Z', description: 'Record update timestamp' })
  updatedAt: Date;
}
