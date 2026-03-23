export const ROLES = {
  SUPER_ADMIN: 'SUPER-ADMIN',
  FLEET_MANAGER: 'fleet manager',
  SUPERINTENDENT: 'superintendent',
  VESSEL_STAFF: 'vessel staff',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

