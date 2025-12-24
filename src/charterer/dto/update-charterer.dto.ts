import { PartialType } from '@nestjs/mapped-types';
import { CreateChartererDto } from './create-charterer.dto';

export class UpdateChartererDto extends PartialType(CreateChartererDto) {}

