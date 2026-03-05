import { PartialType, OmitType, ApiProperty } from '@nestjs/swagger';
import { CreateDefectDto } from './create-defect.dto';
import { DefectStatus } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class UpdateDefectDto extends PartialType(OmitType(CreateDefectDto, ['vesselId', 'status', 'workflowStatus'])) {
    @ApiProperty({
        enum: [DefectStatus.CANCELLED, DefectStatus.DEFERRED],
        description: 'Defect status can only be updated to CANCELLED or DEFERRED via this API',
        required: false,
    })
    @IsOptional()
    @IsEnum([DefectStatus.CANCELLED, DefectStatus.DEFERRED])
    status?: DefectStatus;
}