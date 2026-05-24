import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class PublishTemplateDto {
  @ApiPropertyOptional({
    example: '2.0',
    description: 'Version number to apply upon publishing (e.g. if starting a major version)',
  })
  @IsString()
  @IsOptional()
  version?: string;
}
