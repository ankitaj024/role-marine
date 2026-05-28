import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateReminderDto {
  @ApiProperty({ example: 'defect_overdue', description: 'Reminder type' })
  @IsString()
  @IsNotEmpty()
  type: string;

  @ApiProperty({ example: 7, description: 'Lead days for notification', default: 7 })
  @IsInt()
  @IsOptional()
  leadDays?: number;

  @ApiProperty({ example: 'BOTH', description: 'Notification channel (EMAIL, IN_APP, BOTH)', default: 'BOTH' })
  @IsString()
  @IsOptional()
  channel?: string;

  @ApiProperty({ example: true, description: 'Is the reminder enabled', default: true })
  @IsBoolean()
  @IsOptional()
  isEnabled?: boolean;

  @ApiProperty({ example: false, description: 'Is the reminder a custom defined schedule', default: false })
  @IsBoolean()
  @IsOptional()
  isCustom?: boolean;

  @ApiProperty({ example: 'Weekly Overdue Alert', description: 'User descriptive label', required: false })
  @IsString()
  @IsOptional()
  label?: string;

  @ApiProperty({ example: '0 8 * * 1', description: 'Custom cron expression schedule', required: false })
  @IsString()
  @IsOptional()
  scheduleExpr?: string;
}
