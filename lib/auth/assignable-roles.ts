import { systemKeyForLegacyRole } from "@/lib/auth/permission-catalog";
import {
  USER_ROLE_LABELS,
  USER_ROLES,
  type UserRole,
} from "@/lib/auth/roles";

export type AssignableRoleOption = {
  id: string;
  label: string;
  systemKey: string | null;
};

type RoleSource = {
  id: string;
  name: string;
  systemKey: string | null;
};

export function assignableRoleOptions(
  roles: readonly RoleSource[] | null,
): AssignableRoleOption[] {
  if (!roles) {
    return USER_ROLES.map((role) => ({
      id: role,
      label: USER_ROLE_LABELS[role],
      systemKey: systemKeyForLegacyRole(role) ?? (role === "client" ? "client" : null),
    }));
  }
  return [
    ...roles.map((role) => ({
      id: role.id,
      label: role.name,
      systemKey: role.systemKey,
    })),
    { id: "client", label: "Client", systemKey: "client" },
  ];
}

export function selectedAssignableRole(
  user: { role: string; accessRoleId?: string | null },
  options: readonly AssignableRoleOption[],
): string {
  if (
    user.accessRoleId &&
    options.some((option) => option.id === user.accessRoleId)
  ) {
    return user.accessRoleId;
  }
  if (user.role === "client") {
    return (
      options.find((option) => option.id === "client" || option.systemKey === "client")
        ?.id ?? "client"
    );
  }
  const key = systemKeyForLegacyRole(user.role);
  const match = options.find((option) => option.systemKey === key);
  if (match) return match.id;
  if (options.some((option) => option.id === user.role)) return user.role;
  return options[0]?.id ?? user.role;
}

export function isAssignableLegacyRole(value: string): value is UserRole {
  return (USER_ROLES as readonly string[]).includes(value);
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isAccessRoleId(value: string): boolean {
  return UUID_RE.test(value);
}
