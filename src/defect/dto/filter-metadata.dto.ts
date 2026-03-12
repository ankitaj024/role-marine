import { ApiProperty } from '@nestjs/swagger';
import { DefectStatus, DefectSeverity, EquipmentCategory, WorkflowStatus } from '@prisma/client';

class IdNameDto {
    @ApiProperty()
    id: string;

    @ApiProperty()
    name: string;
}

export class FilterMetadataDto {
    @ApiProperty({ type: [IdNameDto] })
    vessels: IdNameDto[];

    @ApiProperty({ type: [IdNameDto] })
    fleets: IdNameDto[];

    @ApiProperty({ enum: DefectStatus, isArray: true })
    statuses: DefectStatus[];

    @ApiProperty({ enum: DefectSeverity, isArray: true })
    severities: DefectSeverity[];

    @ApiProperty({ enum: EquipmentCategory, isArray: true })
    categories: EquipmentCategory[];

    @ApiProperty({ enum: WorkflowStatus, isArray: true })
    workflowStatuses: WorkflowStatus[];
}
