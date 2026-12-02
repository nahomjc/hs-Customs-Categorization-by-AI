import { sql } from "drizzle-orm";
import { db } from "@/db";
import { syncAuthUserRole } from "@/lib/auth/sync-auth-role";
import {
  effectivePermissions,
  isMissingAccessSchema,
  legacyRoleForSystemKey,
  normalizePermissionList,
  slugifyRoleName,
  systemKeyForLegacyRole,
  uniqueRoleSlug,
  validateRoleDelete,
  validateRolePermissionUpdate,
  validateUserRoleChange,
  type AccessRoleSnapshot,
  type AccessUserSnapshot,
  type PermissionKey,
} from "@/lib/auth/permission-catalog";

export type StoredAccessRole = {
  id: string;
  name: string;
  slug: string;
  systemKey: string | null;
  description: string | null;
  permissions: PermissionKey[];
};

type SqlRow = Record<string, unknown>;

function asRows(result: unknown): SqlRow[] {
  if (Array.isArray(result)) return result as SqlRow[];
  return [];
}

function text(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  return null;
}

export async function listStoredRoles(
  tenantId: string,
): Promise<{ ready: true; roles: StoredAccessRole[] } | { ready: false }> {
  try {
    const roleResult = await db.execute(sql`
      SELECT id::text AS id, name, slug, system_key, description
      FROM access_roles
      WHERE tenant_id = ${tenantId}
      ORDER BY CASE system_key
        WHEN 'admin' THEN 0
        WHEN 'staff' THEN 1
        WHEN 'assessor' THEN 2
        ELSE 3
      END, name
    `);
    const permResult = await db.execute(sql`
      SELECT role_id::text AS role_id, permission
      FROM access_role_permissions
      WHERE role_id IN (SELECT id FROM access_roles WHERE tenant_id = ${tenantId})
    `);
    const byRole = new Map<string, string[]>();
    for (const row of asRows(permResult)) {
      const roleId = text(row.role_id);
      const permission = text(row.permission);
      if (!roleId || !permission) continue;
      const list = byRole.get(roleId) ?? [];
      list.push(permission);
      byRole.set(roleId, list);
    }
    const roles: StoredAccessRole[] = asRows(roleResult).flatMap((row) => {
      const id = text(row.id);
      const name = text(row.name);
      const slug = text(row.slug);
      if (!id || !name || !slug) return [];
      const systemKey = text(row.system_key);
      return [
        {
          id,
          name,
          slug,
          systemKey,
          description: text(row.description),
          permissions: effectivePermissions(systemKey, byRole.get(id) ?? []),
        },
      ];
    });
    return { ready: true, roles };
  } catch (error) {
    if (isMissingAccessSchema(error)) return { ready: false };
    throw error;
  }
}

export async function loadStoredUserAccess(userId: string): Promise<
  | { ready: false }
  | {
      ready: true;
      accessRoleId: string | null;
      roleName: string | null;
      systemKey: string | null;
      permissions: string[];
    }
> {
  try {
    const result = await db.execute(sql`
      SELECT ar.id::text AS id, ar.name, ar.system_key
      FROM users u
      LEFT JOIN access_roles ar ON ar.id = u.access_role_id
      WHERE u.id = ${userId}::uuid
    `);
    const row = asRows(result)[0];
    const accessRoleId = text(row?.id);
    if (!accessRoleId) {
      return {
        ready: true,
        accessRoleId: null,
        roleName: null,
        systemKey: null,
        permissions: [],
      };
    }
    const permResult = await db.execute(sql`
      SELECT permission
      FROM access_role_permissions
      WHERE role_id = ${accessRoleId}::uuid
    `);
    const systemKey = text(row?.system_key);
    const stored = asRows(permResult)
      .map((item) => text(item.permission))
      .filter((item): item is string => item != null);
    return {
      ready: true,
      accessRoleId,
      roleName: text(row?.name),
      systemKey,
      permissions: effectivePermissions(systemKey, stored),
    };
  } catch (error) {
    if (isMissingAccessSchema(error)) return { ready: false };
    throw error;
  }
}

async function loadSnapshots(tenantId: string): Promise<{
  roles: (AccessRoleSnapshot & StoredAccessRole)[];
  users: AccessUserSnapshot[];
} | null> {
  const listed = await listStoredRoles(tenantId);
  if (!listed.ready) return null;
  const userResult = await db.execute(sql`
    SELECT id::text AS id, access_role_id::text AS access_role_id
    FROM users
    WHERE tenant_id = ${tenantId}
  `);
  return {
    roles: listed.roles,
    users: asRows(userResult).flatMap((row) => {
      const id = text(row.id);
      if (!id) return [];
      return [{ id, accessRoleId: text(row.access_role_id) }];
    }),
  };
}

function cleanName(name: string): string | null {
  const next = name.trim().replace(/\s+/g, " ");
  if (next.length < 1 || next.length > 80) return null;
  return next;
}

export async function createStoredRole(input: {
  tenantId: string;
  name: string;
  permissions: readonly string[];
}): Promise<{ ok: true; id: string } | { ok: false; error: string; status: number }> {
  const name = cleanName(input.name);
  if (!name) {
    return { ok: false, error: "Enter a role name.", status: 400 };
  }
  const parsed = normalizePermissionList(input.permissions);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const listed = await listStoredRoles(input.tenantId);
  if (!listed.ready) {
    return {
      ok: false,
      error: "Role tables are not in the database yet.",
      status: 503,
    };
  }
  const slug = uniqueRoleSlug(
    slugifyRoleName(name),
    listed.roles.map((role) => role.slug),
  );

  try {
    const inserted = await db.execute(sql`
      INSERT INTO access_roles (tenant_id, name, slug, description)
      VALUES (${input.tenantId}, ${name}, ${slug}, '')
      RETURNING id::text AS id
    `);
    const id = text(asRows(inserted)[0]?.id);
    if (!id) {
      return { ok: false, error: "Could not create the role.", status: 500 };
    }
    for (const permission of parsed.permissions) {
      await db.execute(sql`
        INSERT INTO access_role_permissions (role_id, permission)
        VALUES (${id}::uuid, ${permission})
        ON CONFLICT DO NOTHING
      `);
    }
    return { ok: true, id };
  } catch (error) {
    if (isMissingAccessSchema(error)) {
      return {
        ok: false,
        error: "Role tables are not in the database yet.",
        status: 503,
      };
    }
    throw error;
  }
}

export async function updateStoredRole(input: {
  actorUserId: string;
  tenantId: string;
  roleId: string;
  name: string;
  permissions: readonly string[];
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const name = cleanName(input.name);
  if (!name) return { ok: false, error: "Enter a role name.", status: 400 };
  const parsed = normalizePermissionList(input.permissions);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  let snapshots: Awaited<ReturnType<typeof loadSnapshots>>;
  try {
    snapshots = await loadSnapshots(input.tenantId);
  } catch (error) {
    if (isMissingAccessSchema(error)) {
      return {
        ok: false,
        error: "Role tables are not in the database yet.",
        status: 503,
      };
    }
    throw error;
  }
  if (!snapshots) {
    return {
      ok: false,
      error: "Role tables are not in the database yet.",
      status: 503,
    };
  }
  const role = snapshots.roles.find((item) => item.id === input.roleId);
  if (!role) return { ok: false, error: "Role not found.", status: 404 };

  const permissions =
    role.systemKey === "admin" && !parsed.permissions.includes("roles.manage")
      ? parsed.permissions
      : parsed.permissions;
  const check = validateRolePermissionUpdate({
    actorUserId: input.actorUserId,
    role,
    nextPermissions: permissions,
    users: snapshots.users,
    roles: snapshots.roles,
  });
  if (!check.ok) return { ok: false, error: check.error, status: 400 };

  const nextPermissions =
    role.systemKey === "admin"
      ? effectivePermissions("admin", permissions)
      : permissions;

  await db.transaction(async (tx) => {
    await tx.execute(sql`
      UPDATE access_roles
      SET name = ${name}, updated_at = now()
      WHERE id = ${role.id}::uuid AND tenant_id = ${input.tenantId}
    `);
    await tx.execute(sql`
      DELETE FROM access_role_permissions WHERE role_id = ${role.id}::uuid
    `);
    for (const permission of nextPermissions) {
      await tx.execute(sql`
        INSERT INTO access_role_permissions (role_id, permission)
        VALUES (${role.id}::uuid, ${permission})
      `);
    }
  });

  return { ok: true };
}

export async function deleteStoredRole(input: {
  actorUserId: string;
  tenantId: string;
  roleId: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  let snapshots: Awaited<ReturnType<typeof loadSnapshots>>;
  try {
    snapshots = await loadSnapshots(input.tenantId);
  } catch (error) {
    if (isMissingAccessSchema(error)) {
      return {
        ok: false,
        error: "Role tables are not in the database yet.",
        status: 503,
      };
    }
    throw error;
  }
  if (!snapshots) {
    return {
      ok: false,
      error: "Role tables are not in the database yet.",
      status: 503,
    };
  }
  const role = snapshots.roles.find((item) => item.id === input.roleId);
  if (!role) return { ok: false, error: "Role not found.", status: 404 };
  const check = validateRoleDelete({
    actorUserId: input.actorUserId,
    role,
    users: snapshots.users,
    roles: snapshots.roles,
  });
  if (!check.ok) return { ok: false, error: check.error, status: 400 };

  await db.execute(sql`
    DELETE FROM access_roles
    WHERE id = ${role.id}::uuid AND tenant_id = ${input.tenantId}
  `);
  return { ok: true };
}

export async function assignStoredUserRole(input: {
  actorUserId: string;
  tenantId: string;
  targetUserId: string;
  accessRoleId: string | null;
}): Promise<{ ok: true; role: string } | { ok: false; error: string; status: number }> {
  let snapshots: Awaited<ReturnType<typeof loadSnapshots>>;
  try {
    snapshots = await loadSnapshots(input.tenantId);
  } catch (error) {
    if (isMissingAccessSchema(error)) {
      return {
        ok: false,
        error: "Role tables are not in the database yet.",
        status: 503,
      };
    }
    throw error;
  }
  if (!snapshots) {
    return {
      ok: false,
      error: "Role tables are not in the database yet.",
      status: 503,
    };
  }

  const target = snapshots.users.find((user) => user.id === input.targetUserId);
  if (!target) return { ok: false, error: "User not found.", status: 404 };

  let legacyRole: "admin" | "assessor" | "user" | "client" = "client";
  let nextRoleId: string | null = null;
  if (input.accessRoleId) {
    const role = snapshots.roles.find((item) => item.id === input.accessRoleId);
    if (!role) return { ok: false, error: "Role not found.", status: 404 };
    legacyRole = legacyRoleForSystemKey(role.systemKey);
    nextRoleId = role.id;
  }

  const check = validateUserRoleChange({
    actorUserId: input.actorUserId,
    targetUserId: input.targetUserId,
    nextRoleId,
    users: snapshots.users,
    roles: snapshots.roles,
  });
  if (!check.ok) return { ok: false, error: check.error, status: 400 };

  if (nextRoleId) {
    await db.execute(sql`
      UPDATE users
      SET access_role_id = ${nextRoleId}::uuid,
          role = ${legacyRole},
          updated_at = now()
      WHERE id = ${input.targetUserId}::uuid
        AND tenant_id = ${input.tenantId}
    `);
  } else {
    await db.execute(sql`
      UPDATE users
      SET access_role_id = NULL,
          role = 'client',
          updated_at = now()
      WHERE id = ${input.targetUserId}::uuid
        AND tenant_id = ${input.tenantId}
    `);
  }
  await syncAuthUserRole(input.targetUserId, legacyRole);
  return { ok: true, role: legacyRole };
}

/** After invite or profile create. No-op when the migration has not been applied. */
export async function assignSeededRoleForLegacy(input: {
  userId: string;
  tenantId: string;
  legacyRole: string;
}): Promise<void> {
  try {
    if (input.legacyRole === "client") {
      await db.execute(sql`
        UPDATE users
        SET access_role_id = NULL, updated_at = now()
        WHERE id = ${input.userId}::uuid
      `);
      return;
    }
    const systemKey = systemKeyForLegacyRole(input.legacyRole);
    if (!systemKey) return;
    const found = await db.execute(sql`
      SELECT id::text AS id
      FROM access_roles
      WHERE tenant_id = ${input.tenantId} AND system_key = ${systemKey}
      LIMIT 1
    `);
    const roleId = text(asRows(found)[0]?.id);
    if (!roleId) return;
    await db.execute(sql`
      UPDATE users
      SET access_role_id = ${roleId}::uuid, updated_at = now()
      WHERE id = ${input.userId}::uuid
    `);
  } catch (error) {
    if (isMissingAccessSchema(error)) return;
    throw error;
  }
}

export async function lookupAccessRoleNames(
  userIds: readonly string[],
): Promise<Map<string, { accessRoleId: string | null; accessRoleName: string | null }> | null> {
  if (userIds.length === 0) return new Map();
  try {
    const idList = sql.join(
      userIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    );
    const result = await db.execute(sql`
      SELECT u.id::text AS id,
             u.access_role_id::text AS access_role_id,
             ar.name AS access_role_name
      FROM users u
      LEFT JOIN access_roles ar ON ar.id = u.access_role_id
      WHERE u.id IN (${idList})
    `);
    const map = new Map<
      string,
      { accessRoleId: string | null; accessRoleName: string | null }
    >();
    for (const row of asRows(result)) {
      const id = text(row.id);
      if (!id) continue;
      map.set(id, {
        accessRoleId: text(row.access_role_id),
        accessRoleName: text(row.access_role_name),
      });
    }
    return map;
  } catch (error) {
    if (isMissingAccessSchema(error)) return null;
    throw error;
  }
}
