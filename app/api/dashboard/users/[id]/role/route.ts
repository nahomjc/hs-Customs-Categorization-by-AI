import { NextResponse } from "next/server";
import {
  assignSeededRoleForLegacy,
  assignStoredUserRole,
  listStoredRoles,
} from "@/lib/auth/access-roles-store";
import { isAccessRoleId } from "@/lib/auth/assignable-roles";
import { requirePermission } from "@/lib/auth/guard";
import { systemKeyForLegacyRole } from "@/lib/auth/permission-catalog";
import { isUserRole } from "@/lib/auth/roles";
import { updateUserRole } from "@/lib/dashboard/update-user-role";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const admin = await requirePermission("users.manage");
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }

  const { id: targetUserId } = await context.params;
  let body: { role?: string; accessRoleId?: string | null };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const tenantId = admin.session.profile.tenantId;
  const listed = await listStoredRoles(tenantId);

  if (!listed.ready) {
    const role = String(body.role ?? "").trim().toLowerCase();
    if (!isUserRole(role)) {
      return NextResponse.json(
        { error: "Role must be admin, assessor, user, or client" },
        { status: 400 },
      );
    }
    const result = await updateUserRole(targetUserId, role);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 404 });
    }
    return NextResponse.json({ ok: true, role });
  }

  const requestedId =
    typeof body.accessRoleId === "string" ? body.accessRoleId.trim() : "";
  let accessRoleId: string | null = null;

  if (requestedId && isAccessRoleId(requestedId)) {
    accessRoleId = requestedId;
  } else if (body.role === "client" || requestedId === "client") {
    accessRoleId = null;
  } else if (body.role && isUserRole(body.role) && body.role !== "client") {
    const systemKey = systemKeyForLegacyRole(body.role);
    const match = listed.roles.find((role) => role.systemKey === systemKey);
    if (!match) {
      return NextResponse.json({ error: "Role not found." }, { status: 404 });
    }
    accessRoleId = match.id;
  } else {
    return NextResponse.json({ error: "Choose a role." }, { status: 400 });
  }

  const result = await assignStoredUserRole({
    actorUserId: admin.session.authUser.id,
    tenantId,
    targetUserId,
    accessRoleId,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  if (!accessRoleId) {
    await assignSeededRoleForLegacy({
      userId: targetUserId,
      tenantId,
      legacyRole: "client",
    });
  }
  return NextResponse.json({ ok: true, role: result.role });
}
