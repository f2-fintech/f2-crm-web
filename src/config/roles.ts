export const ROLES = {
  SUPER_ADMIN: "SUPER_ADMIN",
  ADMIN: "ADMIN",
  SUB_ADMIN: "SUB_ADMIN",
  MANAGER: "MANAGER",
  TEAM_LEADER: "TEAM_LEADER",
  EMPLOYEE: "EMPLOYEE",
  SOURCER: "SOURCER",
  CHANNEL_PARTNER: "CHANNEL_PARTNER",
};

export const ALL_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
  ROLES.SUB_ADMIN,
  ROLES.MANAGER,
  ROLES.TEAM_LEADER,
  ROLES.EMPLOYEE,
  ROLES.SOURCER,
  ROLES.CHANNEL_PARTNER,
];

export const ROUTE_PERMISSIONS: Record<string, string[]> = {
  // Core System Administration — strictly SUPER_ADMIN & ADMIN only (NO SUB_ADMIN)
  "/users": [ROLES.SUPER_ADMIN, ROLES.ADMIN],
  "/roles": [ROLES.SUPER_ADMIN, ROLES.ADMIN],
  "/permissions": [ROLES.SUPER_ADMIN, ROLES.ADMIN],
  "/departments": [ROLES.SUPER_ADMIN, ROLES.ADMIN],
  "/branches": [ROLES.SUPER_ADMIN, ROLES.ADMIN],
  "/settings": [ROLES.SUPER_ADMIN, ROLES.ADMIN],
  "/integrations": [ROLES.SUPER_ADMIN, ROLES.ADMIN],

  // Data Operations, Analytics, Calling & MIS — SUB_ADMIN allowed
  "/teams": [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUB_ADMIN, ROLES.MANAGER, ROLES.TEAM_LEADER],
  "/drive-allocation": [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUB_ADMIN],
  "/drive-directory": [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUB_ADMIN],
  "/mis-search": [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUB_ADMIN],
  "/lead-scoring": [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUB_ADMIN],
  "/agents": [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUB_ADMIN, ROLES.MANAGER, ROLES.TEAM_LEADER],
  "/analytics": [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUB_ADMIN, ROLES.MANAGER, ROLES.TEAM_LEADER],
  "/leads/analytics": [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUB_ADMIN, ROLES.MANAGER, ROLES.TEAM_LEADER],
  "/notion-remarks": ALL_ROLES,
  "/whatsapp": ALL_ROLES,
  "/dialer": ALL_ROLES,
};

export const hasPermission = (pathname: string, userRole: string): boolean => {
  if (!userRole) return false;
  for (const [route, allowedRoles] of Object.entries(ROUTE_PERMISSIONS)) {
    if (pathname === route || pathname.startsWith(`${route}/`)) {
      return allowedRoles.includes(userRole);
    }
  }
  return true;
};
