export type SignaturesRole =
  | 'customer'
  | 'driver'
  | 'branch_staff'
  | 'branch_manager'
  | 'admin'
  | 'owner';

export type Permission =
  | 'order:create'
  | 'order:operate'
  | 'delivery:operate'
  | 'menu:read'
  | 'menu:write'
  | 'branch:operate'
  | 'staff:manage'
  | 'business:read_all';

const permissions: Record<SignaturesRole, ReadonlySet<Permission>> = {
  customer: new Set(['order:create', 'menu:read']),
  driver: new Set(['delivery:operate']),
  branch_staff: new Set(['order:operate', 'menu:read']),
  branch_manager: new Set(['order:operate', 'menu:read', 'menu:write', 'branch:operate']),
  admin: new Set(['staff:manage', 'business:read_all']),
  owner: new Set(['staff:manage', 'business:read_all']),
};

export function hasPermission(role: SignaturesRole, permission: Permission) {
  return permissions[role].has(permission);
}

export function isSameBranch(actorBranchId: string, resourceBranchId: string) {
  return actorBranchId.length > 0 && actorBranchId === resourceBranchId;
}

export function isOwner(actorUserId: string, resourceUserId: string) {
  return actorUserId.length > 0 && actorUserId === resourceUserId;
}
