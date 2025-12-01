import { IsEmail, IsNotEmpty, IsObject, IsOptional, IsString } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class CreateUserDto {
    @ApiProperty({ example: 'John Doe', description: 'User full name' })
    @IsString()
    @IsNotEmpty()
    name: string;

    @ApiProperty({ example: 'john.doe@example.com', description: 'User email address' })
    @IsEmail()
    @IsNotEmpty()
    email: string;

    @ApiProperty({ example: 'password123', description: 'User password', minLength: 6 })
    @IsString()
    @IsOptional()
    password: string;

    @ApiProperty({ example: 'uuid-role-id', description: 'Role ID' })
    @IsString()
    @IsNotEmpty()
    roleId: string;

    @ApiProperty({ example: 'uuid-company-id', description: 'Comapany ID' })
    @IsString()
    @IsNotEmpty()
    companyId: string;

    @ApiProperty({ example: 'ACTIVE', description: 'User status (ACTIVE, INACTIVE, SUSPENDED)', required: false })
    @IsString()
    status?: string;
}

