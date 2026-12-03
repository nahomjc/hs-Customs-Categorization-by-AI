import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import {
  loadAccessContext,
  type AccessContext,
  type AccessProfile,
} from "@/lib/auth/access-context";
import type { AuthUserLike } from "@/lib/auth/require-admin";
import type { PermissionKey } from "@/lib/auth/permission-catalog";

type GuardSession = {
  authUser: AuthUserLike;
  profile: AccessProfile;
};

type GuardFailure = {
  ok: false;
  status: 401 | 403;
  error: string;
  access: AccessContext;
};

type GuardSuccess = {
  ok: true;
  access: AccessContext;
  session: GuardSession;
};

const DENIED = "You don't have access";

export function accessDeniedResponse(status: 401 | 403, error: string) {
  return NextResponse.json({ error }, { status });
}

function deny(
  access: AccessContext,
  status: 401 | 403,
  error: string,
): GuardFailure {
  return { ok: false, status, error, access };
}

function allow(access: AccessContext): GuardSuccess {
  return {
    ok: true,
    access,
    session: {
      authUser: access.session!.authUser,
      profile: access.session!.profile!,
    },
  };
}

export async function requirePermission(
  permission: PermissionKey,
): Promise<GuardFailure | GuardSuccess> {
  const access = await loadAccessContext();
  if (!access.userId || !access.session) {
    return deny(access, 401, "Unauthorized");
  }
  if (!access.session.profile) {
    return deny(access, 403, "Profile not found");
  }
  if (!access.can(permission)) {
    return deny(access, 403, DENIED);
  }
  return allow(access);
}

export async function requireAnyPermission(
  permissions: readonly PermissionKey[],
): Promise<GuardFailure | GuardSuccess> {
  const access = await loadAccessContext();
  if (!access.userId || !access.session) {
    return deny(access, 401, "Unauthorized");
  }
  if (!access.session.profile) {
    return deny(access, 403, "Profile not found");
  }
  if (!permissions.some((permission) => access.can(permission))) {
    return deny(access, 403, DENIED);
  }
  return allow(access);
}

/** Drop-in for route handlers that already parsed the request. */
export async function permissionDeniedResponse(
  permission: PermissionKey | readonly PermissionKey[],
) {
  const keys = Array.isArray(permission) ? permission : [permission];
  const gate = await requireAnyPermission(keys);
  if (gate.ok) return null;
  return accessDeniedResponse(gate.status, gate.error);
}

export async function assertPermission(
  permission: PermissionKey | readonly PermissionKey[],
): Promise<{ error: string } | null> {
  const keys = Array.isArray(permission) ? permission : [permission];
  const gate = await requireAnyPermission(keys);
  if (gate.ok) return null;
  return { error: gate.error };
}

/**
 * Page gate. Clients can be sent to their shipment pages. Everyone else
 * without the permission gets a denied result the page can render.
 */
export async function enforceAnyPage(
  permissions: readonly PermissionKey[],
  options?: { clientTo?: string },
): Promise<{ ok: true; access: AccessContext } | { ok: false; access: AccessContext }> {
  const access = await loadAccessContext();
  if (!access.userId) {
    redirect("/login?redirect=/dashboard");
  }
  if (access.isClientPortal && options?.clientTo) {
    redirect(options.clientTo);
  }
  if (!permissions.some((permission) => access.can(permission))) {
    return { ok: false, access };
  }
  return { ok: true, access };
}

export async function enforcePage(
  permission: PermissionKey,
  options?: { clientTo?: string },
): Promise<{ ok: true; access: AccessContext } | { ok: false; access: AccessContext }> {
  const access = await loadAccessContext();
  if (!access.userId) {
    redirect("/login?redirect=/dashboard");
  }
  if (access.isClientPortal && options?.clientTo) {
    redirect(options.clientTo);
  }
  if (!access.can(permission)) {
    return { ok: false, access };
  }
  return { ok: true, access };
}
