import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, SKIP_ROLE_CHECK_KEY } from '../decorator/roles.decorator';

import { ROLES, isSuperintendentOrDpa } from '../../utils/roles.constant';
import { userRoleMissing, accessDeniedForRole } from '../../utils/constant';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    const skipRoleCheck = this.reflector.getAllAndOverride<boolean>(
      SKIP_ROLE_CHECK_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (skipRoleCheck) return true;

    if (!requiredRoles) return true; // No role restriction

    const { user } = context.switchToHttp().getRequest();

    if (!user || !user.role?.name) {
      throw new ForbiddenException(userRoleMissing);
    }

    // Get user role name (normalized structure from JWT strategy)
    const userRole = user.role.name;

    // SUPER-ADMIN bypasses all role restrictions
    if (userRole === ROLES.SUPER_ADMIN) return true;

    // Check if user role matches any of the required roles (case-insensitive)
    const hasRequiredRole = requiredRoles.some((requiredRole) => {
      if (requiredRole === ROLES.SUPERINTENDENT) {
        return isSuperintendentOrDpa(userRole);
      }
      return requiredRole === userRole;
    });

    if (!hasRequiredRole) {
      throw new ForbiddenException(accessDeniedForRole);
    }

    return true;
  }
}
