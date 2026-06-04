import { ROLES } from '../../utils/roles.constant';

/**
 * Shape of the authenticated user context passed to withRLS().
 * Matches the object returned by JwtStrategy.validate() and stored in req.user.
 */
export interface RlsUserContext {
  id: string;
  companyId?: string | null;
  vesselIds?: string[];
  role: { name: string };
  userType: 'admin' | 'user';
  isImpersonation?: boolean;
}

/**
 * Returns the role name that will be stored in the `app.current_role`
 * PostgreSQL session variable and matched by RLS policies.
 */
export function getRoleName(user: RlsUserContext): string {
  if (user.userType === 'admin') return ROLES.SUPER_ADMIN;
  return user.role?.name || 'user';
}
