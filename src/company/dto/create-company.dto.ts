import { IsEmail, IsNotEmpty, IsString } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class CreateCompanyDto {
    @ApiProperty({ example: 'Acme Corporation', description: 'Company name' })
    @IsString()
    @IsNotEmpty()
    name: string;

    @ApiProperty({ example: 'company@example.com', description: 'Company email address' })
    @IsEmail()
    @IsNotEmpty()
    email: string;

    @ApiProperty({ example: 'password123', description: 'Company password', minLength: 6 })
    @IsString()
    @IsNotEmpty()
    password: string;

    @ApiProperty({ example: 'ACTIVE', description: 'Company status (ACTIVE, INACTIVE, SUSPENDED)', required: false })
    @IsString()
    status?: string;
}

