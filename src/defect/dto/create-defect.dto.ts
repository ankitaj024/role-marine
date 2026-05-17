import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  IsDateString,
  IsEnum,
  IsArray,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import {
  DefectStatus,
  WorkflowStatus,
  DefectSeverity,
  EquipmentCategory,
  Rank,
  Department,
  DefectCategory,
  ShoreAssistRequired,
  SparesAvailability,
  ImpactOnOperation,
  PlannedMaintenanceStatus,
} from '@prisma/client';
import { MaxLength } from 'class-validator';

export class CreateDefectDto {
  @ApiProperty({ example: 'uuid-company-id', description: 'Company ID' })
  @IsUUID()
  @IsNotEmpty()
  companyId: string;

  @ApiProperty({ example: 'uuid-vessel-id', description: 'Vessel ID' })
  @IsUUID()
  @IsNotEmpty()
  vesselId: string;

  @ApiProperty({
    example: 'Engine Overheating Issue',
    description: 'Defect title',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(75)
  title: string;

  @ApiProperty({
    example: 'Vessel Name',
    description: 'Vessel name',
    required: false,
  })
  @IsString()
  @IsOptional()
  vesselName?: string;

  @ApiProperty({
    example: 'MAIN_ENGINES',
    description: 'Equipment category',
    enum: EquipmentCategory,
  })
  @IsEnum(EquipmentCategory)
  @IsNotEmpty()
  equipmentCategory: EquipmentCategory;

  @ApiProperty({
    example: 'Subcategory Name',
    description: 'Equipment subcategory',
    required: false,
  })
  @IsString()
  @IsOptional()
  equipmentSubcatagory?: string;

  @ApiProperty({
    example: 'Main Engine No. 1',
    description: 'Equipment name',
    required: false,
  })
  @IsString()
  @IsOptional()
  equipmentName?: string;

  @ApiProperty({
    example: ['TAG-001'],
    description: 'Equipment tags',
    required: false,
    isArray: true,
    type: String,
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  equipmentTags?: string[];

  @ApiProperty({
    example: 'MEDIUM',
    description: 'Defect severity',
    enum: DefectSeverity,
    required: false,
  })
  @IsEnum(DefectSeverity)
  @IsOptional()
  severity?: DefectSeverity;

  @ApiProperty({
    example: 'John Doe',
    description: 'Reported by name',
    required: false,
  })
  @IsString()
  @IsOptional()
  reportedByName?: string;

  @ApiProperty({
    example: 'CHIEF_ENGINEER',
    description: 'Rank of reporter',
    enum: Rank,
    required: false,
  })
  @IsEnum(Rank)
  @IsOptional()
  rank?: Rank;

  @ApiProperty({
    example: 'OPEN',
    description: 'Defect status',
    enum: DefectStatus,
    required: false,
  })
  @IsEnum(DefectStatus)
  @IsOptional()
  status?: DefectStatus;

  @ApiProperty({
    example: 'IN_PROGRESS',
    description: 'Workflow status',
    enum: WorkflowStatus,
    required: false,
  })
  @IsEnum(WorkflowStatus)
  @IsOptional()
  workflowStatus?: WorkflowStatus;

  @ApiProperty({
    example: 'Client ABC Corp',
    description: 'Client name',
    required: false,
  })
  @IsString()
  @IsOptional()
  clientName?: string;

  @ApiProperty({
    example: 'Superintendent Name',
    description: 'Superintendent name',
    required: false,
  })
  @IsString()
  @IsOptional()
  superintendentName?: string;

  @ApiProperty({
    example: 'Master Name',
    description: 'Master name',
    required: false,
  })
  @IsString()
  @IsOptional()
  masterName?: string;

  @ApiProperty({
    example: 'Chief Engineer Name',
    description: 'Chief engineer name',
    required: false,
  })
  @IsString()
  @IsOptional()
  chiefEngineerName?: string;

  @ApiProperty({
    example: 'TECHNICAL',
    description: 'Department',
    enum: Department,
    required: false,
  })
  @IsEnum(Department)
  @IsOptional()
  department?: Department;

  @ApiProperty({
    example: 'Fleet ID',
    description: 'Fleet ID',
    required: false,
  })
  @IsString()
  @IsOptional()
  fleetId?: string;

  @ApiProperty({
    example: 'TECHNICAL_ISSUE',
    description: 'Defect category',
    enum: DefectCategory,
    required: false,
  })
  @IsEnum(DefectCategory)
  @IsOptional()
  defectCategory?: DefectCategory;

  @ApiProperty({
    example: 'NO_ASSISTANCE',
    description: 'Shore assistance required',
    enum: ShoreAssistRequired,
    required: false,
  })
  @IsEnum(ShoreAssistRequired)
  @IsOptional()
  shoreAssistRequired?: ShoreAssistRequired;

  @ApiProperty({
    example: 'AVAILABLE',
    description: 'Spares availability onboard',
    enum: SparesAvailability,
    required: false,
  })
  @IsEnum(SparesAvailability)
  @IsOptional()
  sparesAvailableOnboard?: SparesAvailability;

  @ApiProperty({
    example: 'NO_IMPACT',
    description: 'Impact on operation',
    enum: ImpactOnOperation,
    required: false,
  })
  @IsEnum(ImpactOnOperation)
  @IsOptional()
  impactOnOperation?: ImpactOnOperation;

  @ApiProperty({
    example: 'YES',
    description: 'Planned maintenance status',
    enum: PlannedMaintenanceStatus,
    required: false,
  })
  @IsEnum(PlannedMaintenanceStatus)
  @IsOptional()
  plannedMaintenance?: PlannedMaintenanceStatus;

  @ApiProperty({
    example: 'VRN-12345',
    description: 'VRN number',
    required: false,
  })
  @IsString()
  @IsOptional()
  vrnNumber?: string;

  @ApiProperty({
    example: '2025-01-15T00:00:00.000Z',
    description: 'Reported at date',
  })
  @IsDateString()
  @IsNotEmpty()
  reportedAt: string;

  @ApiProperty({
    example: '2025-01-14T00:00:00.000Z',
    description: 'Defect actual date',
    required: false,
  })
  @IsDateString()
  @IsOptional()
  defectActualDate?: string;

  @ApiProperty({
    example: '2025-12-31T00:00:00.000Z',
    description: 'Target close date',
    required: false,
  })
  @IsDateString()
  @IsOptional()
  targetCloseDate?: string;

  @ApiProperty({
    example: '2025-11-15T00:00:00.000Z',
    description: 'Actual close date',
    required: false,
  })
  @IsDateString()
  @IsOptional()
  actualCloseDate?: string;

  @ApiProperty({
    example: 'Engine overheating issue detected',
    description: 'Description of defect',
    required: false,
  })
  @IsString()
  @IsOptional()
  descriptionOfDefect?: string;

  @ApiProperty({
    example: 'Replace cooling system components',
    description: 'Scope of repair',
    required: false,
  })
  @IsString()
  @IsOptional()
  scopeOfRepair?: string;

  @ApiProperty({
    example: 'Shut down engine and allow cooling',
    description: 'Immediate action taken',
    required: false,
  })
  @IsString()
  @IsOptional()
  immediateActionTaken?: string;

  @ApiProperty({
    example: 'Worn out bearing causing overheating',
    description: 'Root cause analysis',
    required: false,
  })
  @IsString()
  @IsOptional()
  rootCauseAnalysis?: string;

  @ApiProperty({
    example: 'Replace bearing and implement regular maintenance schedule',
    description: 'Action to prevent recurrence',
    required: false,
  })
  @IsString()
  @IsOptional()
  actionToPreventRecurrence?: string;

  @ApiProperty({
    example: 'Shore team to provide technical support',
    description: 'Shore remarks',
    required: false,
  })
  @IsString()
  @IsOptional()
  shoreRemarks?: string;

  @ApiProperty({
    example: 'uuid-user-id',
    description: 'User ID who created the defect',
  })
  @IsUUID()
  @IsNotEmpty()
  createdById: string;

  @ApiProperty({
    example: 'uuid-user-id',
    description: 'User ID assigned to fix the defect',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  assignedToId?: string;

  @ApiProperty({
    example: 'Engine overheating issue detected',
    description: 'Description of defect',
    required: false,
  })
  @IsString()
  @IsOptional()
  vesselReport?: string;

  @ApiProperty({
    example: 'Engine overheating issue detected',
    description: 'Description of defect',
    required: false,
  })
  @IsString()
  @IsOptional()
  superintendentReport?: string;

  @ApiProperty({
    example: 'DP 1',
    description: 'Vessel OSV DP Type',
    required: false,
  })
  @IsString()
  @IsOptional()
  vesselOSVDPType?: string;
}
