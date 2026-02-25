import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateDefectDto } from './create-defect.dto';
export class UpdateDefectDto extends PartialType(OmitType(CreateDefectDto, ['vesselId', 'status', 'workflowStatus'])) {}