import { IsString, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ChecklistAnswerValue } from '@prisma/client';

export class SaveChecklistAnswerDto {
  @ApiProperty({ description: 'ID of the template question being answered' })
  @IsUUID()
  questionId: string;

  @ApiPropertyOptional({ enum: ChecklistAnswerValue, description: 'Answer value' })
  @IsOptional()
  @IsEnum(ChecklistAnswerValue)
  answer?: ChecklistAnswerValue;

  @ApiPropertyOptional({ description: 'Optional text note/finding description' })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ description: 'Optional linked defect reference number' })
  @IsOptional()
  @IsString()
  defectRef?: string;

  @ApiPropertyOptional({ description: 'Optional image/photo evidence URL' })
  @IsOptional()
  @IsString()
  imageUrl?: string;
}
