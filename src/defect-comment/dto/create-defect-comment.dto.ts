import { IsNotEmpty, IsOptional, IsString, IsUUID } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class CreateDefectCommentDto {
    @ApiProperty({ example: 'uuid-defect-id', description: 'Defect ID' })
    @IsUUID()
    @IsNotEmpty()
    defectId: string;

    @ApiProperty({ example: 'uuid-defect-id', description: 'Author ID' })
    @IsUUID()
    @IsNotEmpty()
    authorId: string;


    @ApiProperty({ example: 'This is a comment about the defect', description: 'Comment text' })
    @IsString()
    @IsNotEmpty()
    comment: string;

    @ApiProperty({ example: 's3-key-for-attachment', description: 'S3 attachment key', required: false })
    @IsString()
    @IsOptional()
    attachmentKey?: string;
}

