import { NextResponse } from "next/server";
import { deleteStoredRole, updateStoredRole } from "@/lib/auth/access-roles-store";
import { requirePermission } from "@/lib/auth/guard";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const gate = await requirePermission("roles.manage");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { id } = await context.params;

  let body: { name?: string; permissions?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const permissions = Array.isArray(body.permissions)
    ? body.permissions.filter((item): item is string => typeof item === "string")
    : [];

  const result = await updateStoredRole({
    actorUserId: gate.session.authUser.id,
    tenantId: gate.session.profile.tenantId,
    roleId: id,
    name: String(body.name ?? ""),
    permissions,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const gate = await requirePermission("roles.manage");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { id } = await context.params;
  const result = await deleteStoredRole({
    actorUserId: gate.session.authUser.id,
    tenantId: gate.session.profile.tenantId,
    roleId: id,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true });
}
