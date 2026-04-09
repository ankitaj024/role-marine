import { IsOptional, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class StatsQueryDto {
    @ApiProperty({ required: false, description: 'Optional Company ID to filter stats' })
    @IsOptional()
    @IsUUID()
    companyId?: string;

    @ApiProperty({ required: false, description: 'Optional Vessel ID to filter stats' })
    @IsOptional()
    @IsUUID()
    vesselId?: string;
}
