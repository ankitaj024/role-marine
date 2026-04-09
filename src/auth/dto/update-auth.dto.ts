import { PartialType } from '@nestjs/swagger';
import { CreateAuthUserDto } from './create-auth.dto';

export class UpdateAuthDto extends PartialType(CreateAuthUserDto) {}
