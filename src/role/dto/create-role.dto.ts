import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateRoleDto {
  @ApiProperty({
    example: 'ADMIN',
    description: 'Role name (e.g., ADMIN, USER, MANAGER)',
  })
  @IsString()
  @IsNotEmpty()
  name: string;
}
