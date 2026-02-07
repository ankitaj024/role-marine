import { PartialType } from '@nestjs/swagger';
import { CreateChartererDto } from './create-charterer.dto';

export class UpdateChartererDto extends PartialType(CreateChartererDto) {}

