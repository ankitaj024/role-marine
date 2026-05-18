import { IsNotEmpty, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateChartererDto {
  @ApiProperty({ example: 'uuid-company-id', description: 'Company ID' })
  @IsUUID()
  @IsNotEmpty()
  companyId: string;

  @ApiProperty({
    example: 'ABC Shipping Company',
    description: 'Charterer name',
  })
  @IsString()
  @IsNotEmpty()
  name: string;
}
