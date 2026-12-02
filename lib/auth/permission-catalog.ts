/**
 * Dashboard permissions and the seeded Admin / Staff / Assessor sets.
 * Pure data and checks — no database. Callers fall back to the legacy role
 * string when the access-role tables are not in the database yet.
 */

export const PERMISSIONS = [
  {
    key: "dashboard.view",
    group: "Overview",
    label: "Dashboard",
    hint: "Open the dashboard home",
  },
  {
    key: "analytics.view",
    group: "Overview",
    label: "Analytics",
    hint: "View case and classification figures",
  },
  {
    key: "accuracy.view",
    group: "Overview",
    label: "Accuracy",
    hint: "View the accuracy dashboard",
  },
  {
    key: "notifications.view",
    group: "Overview",
    label: "Notifications",
    hint: "Open shipment notifications",
  },
  {
    key: "import_cases.view",
    group: "Import cases",
    label: "View import cases",
    hint: "Open the case list and case files",
  },
  {
    key: "import_cases.edit",
    group: "Import cases",
    label: "Edit import cases",
    hint: "Create and update cases, documents, and lines",
  },
  {
    key: "import_cases.export",
    group: "Import cases",
    label: "Export",
    hint: "Download declaration and SAD files",
  },
  {
    key: "classification.review",
    group: "Classification",
    label: "Review classifications",
    hint: "Open classification suggestions",
  },
  {
    key: "classification.edit",
    group: "Classification",
    label: "Classify",
    hint: "Run classification and edit HS codes",
  },
  {
    key: "classification.approve",
    group: "Classification",
    label: "Approve classifications",
    hint: "Approve one classification",
  },
  {
    key: "classification.bulk_approve",
    group: "Classification",
    label: "Bulk approve",
    hint: "Approve many classifications at once",
  },
  {
    key: "price_risk.view",
    group: "Price risk",
    label: "View price risks",
    hint: "See duty, tax, and price-risk warnings",
  },
  {
    key: "price_risk.edit",
    group: "Price risk",
    label: "Edit price and tax inputs",
    hint: "Change the values used for the tax estimate",
  },
  {
    key: "history.view",
    group: "Documents",
    label: "History",
    hint: "View uploaded documents",
  },
  {
    key: "upload.edit",
    group: "Documents",
    label: "Upload",
    hint: "Upload packing lists and invoices",
  },
  {
    key: "hs_reference.view",
    group: "HS book",
    label: "View HS book and tariff",
    hint: "Read the tariff book and chapter notes",
  },
  {
    key: "hs_reference.edit",
    group: "HS book",
    label: "Edit HS book and tariff",
    hint: "Update the tariff book and chapter notes",
  },
  {
    key: "hs_search.view",
    group: "HS book",
    label: "HS code search",
    hint: "Search the tariff with a product description",
  },
  {
    key: "vdd.view",
    group: "Customs records",
    label: "View VDD and customs records",
    hint: "Read imported customs records",
  },
  {
    key: "vdd.edit",
    group: "Customs records",
    label: "Edit VDD and customs records",
    hint: "Import records and change custom fields",
  },
  {
    key: "decisions.view",
    group: "Past decisions",
    label: "View past decisions",
    hint: "Read saved classification decisions",
  },
  {
    key: "decisions.edit",
    group: "Past decisions",
    label: "Edit past decisions",
    hint: "Remove saved decisions",
  },
  {
    key: "suppliers.view",
    group: "Suppliers",
    label: "View suppliers",
    hint: "Open the supplier list",
  },
  {
    key: "suppliers.edit",
    group: "Suppliers",
    label: "Edit suppliers",
    hint: "Add and update suppliers",
  },
  {
    key: "demo_requests.view",
    group: "Demo requests",
    label: "View demo requests",
    hint: "Read demo requests from the website",
  },
  {
    key: "demo_requests.edit",
    group: "Demo requests",
    label: "Update demo requests",
    hint: "Change demo request status",
  },
  {
    key: "settings.channels.view",
    group: "Settings",
    label: "View channels",
    hint: "View Telegram and SMS settings",
  },
  {
    key: "settings.channels.edit",
    group: "Settings",
    label: "Edit channels",
    hint: "Change Telegram and SMS settings",
  },
  {
    key: "settings.import_taxes.view",
    group: "Settings",
    label: "View import taxes",
    hint: "View duty and tax rates",
  },
  {
    key: "settings.import_taxes.edit",
    group: "Settings",
    label: "Edit import taxes",
    hint: "Change duty and tax rates",
  },
  {
    key: "settings.required_documents.view",
    group: "Settings",
    label: "View required documents",
    hint: "View the document checklist rules",
  },
  {
    key: "settings.required_documents.edit",
    group: "Settings",
    label: "Edit required documents",
    hint: "Change the document checklist rules",
  },
  {
    key: "settings.document_scope",
    group: "Settings",
    label: "All tenant documents",
    hint: "Choose to see every document, not only your own",
  },
  {
    key: "users.view",
    group: "People",
    label: "View users",
    hint: "Open the user list",
  },
  {
    key: "users.manage",
    group: "People",
    label: "Manage users",
    hint: "Invite people and assign roles",
  },
  {
    key: "roles.manage",
    group: "People",
    label: "Manage roles",
    hint: "Create roles and choose what they can do",
  },
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number]["key"];

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] = PERMISSIONS.map(
  (item) => item.key,
);

const PERMISSION_KEY_SET = new Set<string>(ALL_PERMISSION_KEYS);

export function isPermissionKey(value: string): value is PermissionKey {
  return PERMISSION_KEY_SET.has(value);
}

export const ROLES_MANAGE: PermissionKey = "roles.manage";

/** Day-to-day case work. No settings, user management, or roles. */
export const STAFF_PERMISSIONS: readonly PermissionKey[] = [
  "dashboard.view",
  "analytics.view",
  "history.view",
  "upload.edit",
  "import_cases.view",
  "import_cases.edit",
  "import_cases.export",
  "classification.review",
  "classification.edit",
  "price_risk.view",
  "price_risk.edit",
];

/**
 * Review and approve, plus the case work assessors already do.
 * View customs records, price risks, and accuracy. No settings, users, or roles.
 */
export const ASSESSOR_PERMISSIONS: readonly PermissionKey[] = [
  ...STAFF_PERMISSIONS,
  "classification.approve",
  "classification.bulk_approve",
  "accuracy.view",
  "vdd.view",
  "decisions.view",
  "hs_reference.view",
  "hs_search.view",
  "settings.document_scope",
];

export const ADMIN_PERMISSIONS: readonly PermissionKey[] = [
  ...ALL_PERMISSION_KEYS,
];

/**
 * What each legacy `users.role` could do before custom roles existed.
 * Used when the migration has not been applied, or the person has no role id.
 */
export function legacyPermissions(
  role: string | null | undefined,
): PermissionKey[] {
  if (role === "admin") return [...ADMIN_PERMISSIONS];
  if (role === "assessor") {
    return [
      ...STAFF_PERMISSIONS,
      "classification.approve",
      "classification.bulk_approve",
      "hs_search.view",
      "users.view",
      "settings.document_scope",
    ];
  }
  if (role === "user") {
    return [
      ...STAFF_PERMISSIONS,
      "classification.approve",
      "classification.bulk_approve",
    ];
  }
  return [];
}

export function seededPermissions(
  systemKey: string | null | undefined,
): readonly PermissionKey[] | null {
  if (systemKey === "admin") return ADMIN_PERMISSIONS;
  if (systemKey === "staff") return STAFF_PERMISSIONS;
  if (systemKey === "assessor") return ASSESSOR_PERMISSIONS;
  return null;
}

/** The system Admin role always keeps role management, even if a row is missing. */
export function effectivePermissions(
  systemKey: string | null | undefined,
  stored: readonly string[],
): PermissionKey[] {
  const next = stored.filter(isPermissionKey);
  if (systemKey === "admin" && !next.includes(ROLES_MANAGE)) {
    next.push(ROLES_MANAGE);
  }
  return next;
}

export function hasPermission(
  permissions: readonly string[],
  key: PermissionKey,
): boolean {
  return permissions.includes(key);
}

export function hasAnyPermission(
  permissions: readonly string[],
  keys: readonly PermissionKey[],
): boolean {
  return keys.some((key) => permissions.includes(key));
}

export type AccessRoleSnapshot = {
  id: string;
  systemKey: string | null;
  permissions: readonly string[];
};

export type AccessUserSnapshot = {
  id: string;
  accessRoleId: string | null;
};

export function roleGrantsAdmin(permissions: readonly string[]): boolean {
  return permissions.includes(ROLES_MANAGE);
}

function adminRoleIds(roles: readonly AccessRoleSnapshot[]): Set<string> {
  return new Set(
    roles.filter((role) => roleGrantsAdmin(role.permissions)).map((role) => role.id),
  );
}

function holdersOf(
  users: readonly AccessUserSnapshot[],
  roleIds: Set<string>,
): AccessUserSnapshot[] {
  return users.filter(
    (user) => user.accessRoleId != null && roleIds.has(user.accessRoleId),
  );
}

export function validateRolePermissionUpdate(input: {
  actorUserId: string;
  role: AccessRoleSnapshot;
  nextPermissions: readonly string[];
  users: readonly AccessUserSnapshot[];
  roles: readonly AccessRoleSnapshot[];
}): { ok: true } | { ok: false; error: string } {
  if (
    input.role.systemKey === "admin" &&
    !input.nextPermissions.includes(ROLES_MANAGE)
  ) {
    return {
      ok: false,
      error: "The Admin role always keeps role management.",
    };
  }

  const nextRoles = input.roles.map((role) =>
    role.id === input.role.id
      ? { ...role, permissions: input.nextPermissions }
      : role,
  );
  const nextAdminIds = adminRoleIds(nextRoles);
  const nextHolders = holdersOf(input.users, nextAdminIds);
  const actor = input.users.find((user) => user.id === input.actorUserId);
  const currentRole = input.roles.find((role) => role.id === actor?.accessRoleId);
  const actorWasAdmin = currentRole
    ? roleGrantsAdmin(currentRole.permissions)
    : false;
  const actorStillAdmin = nextHolders.some(
    (user) => user.id === input.actorUserId,
  );

  if (actorWasAdmin && !actorStillAdmin && nextHolders.length === 0) {
    return {
      ok: false,
      error: "You can't remove your own last admin access.",
    };
  }

  return { ok: true };
}

export function validateRoleDelete(input: {
  actorUserId: string;
  role: AccessRoleSnapshot;
  users: readonly AccessUserSnapshot[];
  roles: readonly AccessRoleSnapshot[];
}): { ok: true } | { ok: false; error: string } {
  if (input.role.systemKey === "admin") {
    return { ok: false, error: "The Admin role can't be deleted." };
  }

  const assigned = input.users.filter(
    (user) => user.accessRoleId === input.role.id,
  );
  if (assigned.length > 0) {
    return {
      ok: false,
      error: "Reassign the people on this role before deleting it.",
    };
  }

  const nextRoles = input.roles.filter((role) => role.id !== input.role.id);
  const nextHolders = holdersOf(input.users, adminRoleIds(nextRoles));
  const actorWasAdmin = roleGrantsAdmin(input.role.permissions)
    ? input.users.some(
        (user) =>
          user.id === input.actorUserId && user.accessRoleId === input.role.id,
      )
    : holdersOf(input.users, adminRoleIds(input.roles)).some(
        (user) => user.id === input.actorUserId,
      );
  const actorStillAdmin = nextHolders.some(
    (user) => user.id === input.actorUserId,
  );
  if (actorWasAdmin && !actorStillAdmin && nextHolders.length === 0) {
    return {
      ok: false,
      error: "You can't remove your own last admin access.",
    };
  }

  return { ok: true };
}

export function validateUserRoleChange(input: {
  actorUserId: string;
  targetUserId: string;
  nextRoleId: string | null;
  users: readonly AccessUserSnapshot[];
  roles: readonly AccessRoleSnapshot[];
}): { ok: true } | { ok: false; error: string } {
  const adminIds = adminRoleIds(input.roles);
  const actorWasAdmin = holdersOf(input.users, adminIds).some(
    (user) => user.id === input.actorUserId,
  );
  const nextUsers = input.users.map((user) =>
    user.id === input.targetUserId
      ? { ...user, accessRoleId: input.nextRoleId }
      : user,
  );
  const nextHolders = holdersOf(nextUsers, adminIds);
  const actorStillAdmin = nextHolders.some(
    (user) => user.id === input.actorUserId,
  );

  if (actorWasAdmin && !actorStillAdmin && nextHolders.length === 0) {
    return {
      ok: false,
      error: "You can't remove your own last admin access.",
    };
  }

  return { ok: true };
}

export function legacyRoleForSystemKey(
  systemKey: string | null | undefined,
): "admin" | "assessor" | "user" {
  if (systemKey === "admin") return "admin";
  if (systemKey === "assessor") return "assessor";
  return "user";
}

export function systemKeyForLegacyRole(
  role: string,
): "admin" | "assessor" | "staff" | null {
  if (role === "admin") return "admin";
  if (role === "assessor") return "assessor";
  if (role === "user") return "staff";
  return null;
}

export function slugifyRoleName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "role";
}

export function uniqueRoleSlug(base: string, taken: readonly string[]): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; n < 100; n += 1) {
    const suffix = `-${n}`;
    const next = `${base.slice(0, 40 - suffix.length)}${suffix}`;
    if (!used.has(next)) return next;
  }
  return `${base.slice(0, 28)}-${Date.now().toString(36)}`.slice(0, 40);
}

export function normalizePermissionList(values: readonly string[]): {
  ok: true;
  permissions: PermissionKey[];
} | { ok: false; error: string } {
  const next: PermissionKey[] = [];
  for (const value of values) {
    if (!isPermissionKey(value)) {
      return { ok: false, error: "Unknown permission." };
    }
    if (!next.includes(value)) next.push(value);
  }
  return { ok: true, permissions: next };
}

export function isMissingAccessSchema(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const record = current as { code?: unknown; message?: unknown; cause?: unknown };
    const code = typeof record.code === "string" ? record.code : "";
    if (code === "42P01" || code === "42703") return true;
    const message = typeof record.message === "string" ? record.message : "";
    if (
      /does not exist/i.test(message) &&
      /access_roles|access_role_permissions|access_role_id/i.test(message)
    ) {
      return true;
    }
    current = record.cause;
  }
  return false;
}

export type PermissionGroup = {
  label: string;
  items: readonly (typeof PERMISSIONS)[number][];
};

export function permissionGroups(): PermissionGroup[] {
  const groups: PermissionGroup[] = [];
  for (const item of PERMISSIONS) {
    const last = groups[groups.length - 1];
    if (!last || last.label !== item.group) {
      groups.push({ label: item.group, items: [item] });
    } else {
      groups[groups.length - 1] = {
        label: last.label,
        items: [...last.items, item],
      };
    }
  }
  return groups;
}

export const SEEDED_ROLE_COPY = {
  admin: {
    name: "Admin",
    slug: "admin",
    description:
      "Full access. This role cannot be deleted and always keeps role management.",
  },
  staff: {
    name: "Staff",
    slug: "staff",
    description: "Day-to-day import cases, classification, and export.",
  },
  assessor: {
    name: "Assessor",
    slug: "assessor",
    description:
      "Review and approve classifications, and view records, price risks, and accuracy.",
  },
} as const;
