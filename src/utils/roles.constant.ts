export const ROLES = {
  SUPER_ADMIN: 'SUPER-ADMIN',
  FLEET_MANAGER: 'fleet manager',
  SUPERINTENDENT: 'Technical Superintendent',
  VESSEL_STAFF: 'vessel staff',
  SYSTEM_ADMINISTRATOR: 'system administrator',
  HSSEQ_MANAGER_DPA: 'HSSEQ Manager / DPA',
  SENIOR_MANAGEMENT: 'senior management',
  HSSEQ: 'hsseq',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const SUPERINTENDENT_ROLES = [
  'Technical Superintendent',
  'Marine Superintendent',
  'HSE Superintendent',
  'DPA',
  'HSSEQ Manager / DPA',
];

export function isSuperintendentOrDpa(roleName?: string): boolean {
  if (!roleName) return false;
  const normalized = roleName.toLowerCase().trim();
  return SUPERINTENDENT_ROLES.some((r) => r.toLowerCase() === normalized);
}

