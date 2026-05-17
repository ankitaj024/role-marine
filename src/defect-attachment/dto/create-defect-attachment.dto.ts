import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateDefectAttachmentDto {
  @ApiProperty({ example: 'uuid-defect-id', description: 'Defect ID' })
  @IsUUID()
  @IsNotEmpty()
  defectId: string;

  @ApiProperty({
    example: 'https://example.com/file.pdf',
    description: 'File URL',
  })
  @IsString()
  @IsNotEmpty()
  fileUrl: string;

  @ApiProperty({
    example: 'uuid-user-id',
    description: 'Uploaded By User ID',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  uploadedBy?: string;

  @ApiProperty({
    example: 'uuid-company-id',
    description: 'Company ID',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  companyId?: string;
}
