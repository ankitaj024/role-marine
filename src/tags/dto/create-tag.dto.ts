import { IsNotEmpty, IsOptional, IsString, IsUUID } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class CreateTagDto {
    @ApiProperty({ example: 'Urgent', description: 'Tag title' })
    @IsString()
    @IsNotEmpty()
    title: string;

    @ApiProperty({ example: 'uuid-of-company', description: 'Company ID', required: false })
    @IsUUID()
    @IsOptional()
    companyId?: string;
}
