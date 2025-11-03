import { Controller } from '@nestjs/common';

@Controller('role')
export class RoleController {
  // All SUPER-ADMIN endpoints have been migrated to SuperAdminController.
  // Add role-related endpoints here only if role-specific or shared access is needed in the future.
}
