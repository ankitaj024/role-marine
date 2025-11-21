import { IsNotEmpty, IsOptional, IsString, IsUUID, IsBoolean, IsDateString, IsEnum } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { DefectStatus, DefectSeverity } from "@prisma/client";

export class CreateDefectDto {
    @ApiProperty({ example: 'uuid-company-id', description: 'Company ID' })
    @IsUUID()
    @IsNotEmpty()
    companyId: string;

    @ApiProperty({ example: 'uuid-vessel-id', description: 'Vessel ID' })
    @IsUUID()
    @IsNotEmpty()
    vesselId: string;

    @ApiProperty({ example: 'Main Engine', description: 'Equipment name' })
    @IsString()
    @IsNotEmpty()
    equipmentName: string;

    @ApiProperty({ example: 'Engine overheating issue detected', description: 'Defect description', required: false })
    @IsString()
    @IsOptional()
    description?: string;

    @ApiProperty({ example: 'MEDIUM', description: 'Defect severity (LOW, MEDIUM, HIGH, CRITICAL)', required: false })
    @IsEnum(DefectSeverity)
    @IsOptional()
    severity?: DefectSeverity;

    @ApiProperty({ example: 'OPEN', description: 'Defect status (OPEN, IN_PROGRESS, PENDING_SPARES, PENDING_SHORE_ASSIST, COMPLETED, CLOSED)', required: false })
    @IsEnum(DefectStatus)
    @IsOptional()
    status?: DefectStatus;

    @ApiProperty({ example: '2025-12-31T00:00:00.000Z', description: 'Target close date', required: false })
    @IsDateString()
    @IsOptional()
    targetCloseDate?: string;

    @ApiProperty({ example: '2025-11-15T00:00:00.000Z', description: 'Actual close date', required: false })
    @IsDateString()
    @IsOptional()
    actualCloseDate?: string;

    @ApiProperty({ example: false, description: 'Spares available', required: false })
    @IsBoolean()
    @IsOptional()
    sparesAvailable?: boolean;

    @ApiProperty({ example: false, description: 'Shore assist required', required: false })
    @IsBoolean()
    @IsOptional()
    shoreAssist?: boolean;

    @ApiProperty({ example: 'Worn out bearing', description: 'Root cause', required: false })
    @IsString()
    @IsOptional()
    rootCause?: string;

    @ApiProperty({ example: 'Replace bearing and lubricate', description: 'Corrective action', required: false })
    @IsString()
    @IsOptional()
    correctiveAction?: string;

    @ApiProperty({ example: 'uuid-user-id', description: 'User ID who created the defect' })
    @IsUUID()
    @IsNotEmpty()
    createdById: string;

    @ApiProperty({ example: 'uuid-user-id', description: 'User ID assigned to fix the defect', required: false })
    @IsUUID()
    @IsOptional()
    assignedToId?: string;
}

