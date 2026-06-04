import { PartialType } from '@nestjs/swagger';
import { CreateVesselAssignmentDto } from './create-vessel-assignment.dto';

export class UpdateVesselAssignmentDto extends PartialType(CreateVesselAssignmentDto) {}
