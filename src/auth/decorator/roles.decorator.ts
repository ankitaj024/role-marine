import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

export const SKIP_ROLE_CHECK_KEY = 'skipRoleCheck';
export const SkipRoleCheck = () => SetMetadata(SKIP_ROLE_CHECK_KEY, true);
