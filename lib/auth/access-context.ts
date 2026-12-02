import { cache } from "react";
import {
  effectivePermissions,
  legacyPermissions,
  type PermissionKey,
} from "@/lib/auth/permission-catalog";
import { loadStoredUserAccess } from "@/lib/auth/access-roles-store";
import {
  getSessionUserProfile,
  type AuthUserLike,
} from "@/lib/auth/require-admin";

export type AccessProfile = {
  id: string;
  role: string;
  tenantId: string;
  meta: unknown;
  fullName: string | null;
  avatarUrl: string | null;
};

export type AccessContext = {
  userId: string | null;
  email: string | null;
  legacyRole: string | null;
  tenantId: string | null;
  /** `custom` once a role id is stored. `legacy` before the migration, or for clients. */
  mode: "legacy" | "custom";
  /** False when the access-role tables or column are not in the database yet. */
  ready: boolean;
  permissions: readonly PermissionKey[];
  accessRoleId: string | null;
  systemKey: string | null;
  roleName: string | null;
  /** Client shipment portal. A custom role replaces this. */
  isClientPortal: boolean;
  can: (permission: PermissionKey) => boolean;
  session: {
    authUser: AuthUserLike;
    profile: AccessProfile | null;
  } | null;
};

function buildContext(input: {
  session: AccessContext["session"];
  mode: "legacy" | "custom";
  ready: boolean;
  permissions: readonly PermissionKey[];
  accessRoleId: string | null;
  systemKey: string | null;
  roleName: string | null;
}): AccessContext {
  const legacyRole = input.session?.profile?.role ?? null;
  const permissions = input.permissions;
  return {
    userId: input.session?.authUser.id ?? null,
    email: input.session?.authUser.email ?? null,
    legacyRole,
    tenantId: input.session?.profile?.tenantId ?? null,
    mode: input.mode,
    ready: input.ready,
    permissions,
    accessRoleId: input.accessRoleId,
    systemKey: input.systemKey,
    roleName: input.roleName,
    isClientPortal: input.mode === "legacy" && legacyRole === "client",
    can: (permission) => permissions.includes(permission),
    session: input.session,
  };
}

export const loadAccessContext = cache(async function loadAccessContext(): Promise<AccessContext> {
  const session = await getSessionUserProfile();
  if (!session?.profile) {
    return buildContext({
      session: session
        ? { authUser: session.authUser, profile: null }
        : null,
      mode: "legacy",
      ready: false,
      permissions: [],
      accessRoleId: null,
      systemKey: null,
      roleName: null,
    });
  }

  const profile: AccessProfile = {
    id: session.profile.id,
    role: session.profile.role,
    tenantId: session.profile.tenantId,
    meta: session.profile.meta,
    fullName: session.profile.fullName,
    avatarUrl: session.profile.avatarUrl,
  };
  const wrapped = { authUser: session.authUser, profile };
  const fallback = legacyPermissions(profile.role);

  const stored = await loadStoredUserAccess(profile.id);
  if (!stored.ready || !stored.accessRoleId) {
    return buildContext({
      session: wrapped,
      mode: "legacy",
      ready: stored.ready,
      permissions: fallback,
      accessRoleId: null,
      systemKey: null,
      roleName: null,
    });
  }

  return buildContext({
    session: wrapped,
    mode: "custom",
    ready: true,
    permissions: effectivePermissions(stored.systemKey, stored.permissions),
    accessRoleId: stored.accessRoleId,
    systemKey: stored.systemKey,
    roleName: stored.roleName,
  });
});
