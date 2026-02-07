import { ApiProperty } from '@nestjs/swagger';

export class NotificationResponseDto {
    @ApiProperty()
    id: string;

    @ApiProperty()
    userId: string;

    @ApiProperty()
    title: string;

    @ApiProperty()
    message: string;

    @ApiProperty()
    type: string;

    @ApiProperty()
    isRead: boolean;

    @ApiProperty({ required: false })
    metadata?: any;

    @ApiProperty()
    createdAt: Date;

    @ApiProperty()
    updatedAt: Date;
}
