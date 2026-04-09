import { IsNotEmpty, IsOptional, IsString, IsObject, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateNotificationDto {
    @ApiProperty({ description: 'The ID of the user to notify' })
    @IsNotEmpty()
    @IsString()
    userId: string;

    @ApiProperty({ description: 'The title of the notification' })
    @IsNotEmpty()
    @IsString()
    title: string;

    @ApiProperty({ description: 'The message body of the notification' })
    @IsNotEmpty()
    @IsString()
    message: string;

    @ApiProperty({ description: 'The type of notification (e.g., DEFECT_ASSIGNED)' })
    @IsNotEmpty()
    @IsString()
    type: string;
    

    @ApiProperty({ description: 'Additional metadata', required: false })
    @IsOptional()
    @IsObject()
    metadata?: any;

    @ApiProperty({ description: 'Company ID', required: false })
    @IsOptional()
    @IsUUID()
    companyId?: string;
}
