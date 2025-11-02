import { IsEmail, IsNotEmpty, IsString } from "class-validator"
import { ApiProperty } from "@nestjs/swagger"

export class CreateAuthSuperAdminDto {
    @ApiProperty({ example: 'superadmin@example.com', description: 'Super admin email address' })
    @IsEmail()
    @IsNotEmpty()
    email:string

    @ApiProperty({ example: 'password123', description: 'Super admin password', minLength: 6 })
    @IsString()
    @IsNotEmpty()
    password:string
}
export class CreateAuthCompanyDto {
    @ApiProperty({ example: 'company@example.com', description: 'Company email address' })
    @IsEmail()
    @IsNotEmpty()
    email:string

    @ApiProperty({ example: 'password123', description: 'Company password', minLength: 6 })
    @IsString()
    @IsNotEmpty()
    password:string
}
export class CreateAuthUserDto {
    @ApiProperty({ example: 'user@example.com', description: 'User email address' })
    @IsEmail()
    @IsNotEmpty()
    email:string

    @ApiProperty({ example: 'password123', description: 'User password', minLength: 6 })
    @IsString()
    @IsNotEmpty()
    password:string
}
