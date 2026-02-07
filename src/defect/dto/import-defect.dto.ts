import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class ImportDefectDto {
    @ApiProperty({ type: 'string', format: 'binary', description: 'CSV File' })
    file: any;

    @ApiProperty({ description: 'Company ID', example: 'uuid-string' })
    @IsUUID()
    @IsNotEmpty()
    companyId: string;

    @ApiProperty({ description: 'Vessel ID', example: 'uuid-string' })
    @IsUUID()
    @IsNotEmpty()
    vesselId: string;
}
