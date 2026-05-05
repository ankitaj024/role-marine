import { ApiProperty, OmitType } from '@nestjs/swagger';
import { CreateDefectDto } from './create-defect.dto';
import { IsNotEmpty, IsOptional, IsUUID, IsString, IsEnum, MaxLength } from 'class-validator';
import {
  DefectStatus,
  DefectSeverity,
  EquipmentCategory,
  Department,
  DefectCategory,
} from "@prisma/client";

export class CreateDefectCsvRowDto extends OmitType(CreateDefectDto, ['createdById', 'reportedAt', 'defectActualDate', 'targetCloseDate', 'actualCloseDate'] as const) {
    @IsOptional()
    @IsUUID()
    createdById?: string;

    // Redefining required fields for import
    @IsString()
    @IsNotEmpty()
    @MaxLength(75)
    title: string;

    @IsString()
    @IsNotEmpty()
    equipmentName: string;

    @IsEnum(EquipmentCategory)
    @IsNotEmpty()
    equipmentCategory: EquipmentCategory;

    @IsString()
    @IsNotEmpty()
    equipmentSubcatagory: string;

    @IsEnum(Department)
    @IsNotEmpty()
    department: Department;

    @IsString()
    @IsNotEmpty()
    fleetId: string;

    @IsString()
    @IsNotEmpty()
    descriptionOfDefect: string;

    @IsString()
    @IsNotEmpty()
    scopeOfRepair: string;

    @IsString()
    @IsNotEmpty()
    immediateActionTaken: string;

    @IsEnum(DefectSeverity)
    @IsNotEmpty()
    severity: DefectSeverity;

    @IsEnum(DefectStatus)
    @IsNotEmpty()
    status: DefectStatus;

    @IsEnum(DefectCategory)
    @IsNotEmpty()
    defectCategory: DefectCategory;

    // Date strings (can be DD-MM-YYYY)
    @IsString()
    @IsNotEmpty()
    reportedAt: string;

    @IsString()
    @IsNotEmpty()
    defectActualDate: string;

    @IsString()
    @IsNotEmpty()
    targetCloseDate: string;

    @IsString()
    @IsOptional()
    actualCloseDate?: string;
}
