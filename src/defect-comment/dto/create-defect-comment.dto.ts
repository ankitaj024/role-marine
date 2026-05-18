import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { CommentType } from '@prisma/client';

export class CreateDefectCommentDto {
  @ApiProperty({ example: 'uuid-defect-id', description: 'Defect ID' })
  @IsUUID()
  @IsNotEmpty()
  defectId: string;

  @ApiProperty({ example: 'uuid-defect-id', description: 'Author ID' })
  @IsUUID()
  @IsNotEmpty()
  authorId: string;

  @ApiProperty({
    example: 'This is a comment about the defect',
    description: 'Comment text',
  })
  @IsString()
  @IsNotEmpty()
  comment: string;

  @ApiProperty({
    example: 's3-key-for-attachment',
    description: 'S3 attachment key',
    required: false,
  })
  @IsString()
  @IsOptional()
  attachmentKey?: string;

  @ApiProperty({
    example: 'INTERNAL',
    description: 'Comment type',
    required: false,
  })
  @IsEnum(CommentType)
  @IsOptional()
  commentType?: CommentType;

  @ApiProperty({
    example: 'uuid-company-id',
    description: 'Company ID',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  companyId?: string;
}
