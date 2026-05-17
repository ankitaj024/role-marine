import { IsOptional, IsUUID, IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { CompanyStatus } from '@prisma/client';

export enum IsDeletedFilter {
  TRUE = 'true',
  FALSE = 'false',
}

export class StatsQueryDto {
  @ApiProperty({
    required: false,
    description: 'Optional Company ID to filter stats',
  })
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @ApiProperty({
    required: false,
    description: 'Optional Vessel ID to filter stats',
  })
  @IsOptional()
  @IsUUID()
  vesselId?: string;

  @ApiProperty({
    required: false,
    enum: IsDeletedFilter,
    description: 'Filter by deleted status',
  })
  @IsOptional()
  @IsEnum(IsDeletedFilter)
  isDeleted?: IsDeletedFilter;

  @ApiProperty({
    required: false,
    enum: CompanyStatus,
    description: 'Filter by company status',
  })
  @IsOptional()
  @IsEnum(CompanyStatus)
  status?: CompanyStatus;
}
