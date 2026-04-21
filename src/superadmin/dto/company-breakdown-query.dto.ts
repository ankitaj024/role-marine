import { IsOptional, IsString, IsInt, Min, IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { CompanyStatus } from '@prisma/client';
import { IsDeletedFilter } from './stats-query.dto';

export class CompanyBreakdownQueryDto {
    @ApiProperty({ required: false, default: 1 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    @ApiProperty({ required: false, default: 20 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    limit?: number = 20;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    search?: string = '';

    @ApiProperty({ required: false, enum: IsDeletedFilter, description: 'Filter by deleted status' })
    @IsOptional()
    @IsEnum(IsDeletedFilter)
    isDeleted?: IsDeletedFilter;

    @ApiProperty({ required: false, enum: CompanyStatus, description: 'Filter by company status' })
    @IsOptional()
    @IsEnum(CompanyStatus)
    status?: CompanyStatus;
}
