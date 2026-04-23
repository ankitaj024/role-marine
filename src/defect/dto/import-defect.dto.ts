import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class ImportDefectDto {
    @ApiProperty({ type: 'string', format: 'binary', description: 'CSV File' })
    file: any;

}
