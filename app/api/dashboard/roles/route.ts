import { NextResponse } from "next/server";
import { createStoredRole, listStoredRoles } from "@/lib/auth/access-roles-store";
import { requirePermission } from "@/lib/auth/guard";

export async function GET() {
  const gate = await requirePermission("roles.manage");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const tenantId = gate.session.profile.tenantId;
  const listed = await listStoredRoles(tenantId);
  if (!listed.ready) {
    return NextResponse.json({
      ready: false,
      roles: [],
      message: "Role tables are not in the database yet.",
    });
  }
  return NextResponse.json({ ready: true, roles: listed.roles });
}

export async function POST(request: Request) {
  const gate = await requirePermission("roles.manage");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }

  let body: { name?: string; permissions?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const permissions = Array.isArray(body.permissions)
    ? body.permissions.filter((item): item is string => typeof item === "string")
    : [];

  const created = await createStoredRole({
    tenantId: gate.session.profile.tenantId,
    name: String(body.name ?? ""),
    permissions,
  });
  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: created.status });
  }

  const listed = await listStoredRoles(gate.session.profile.tenantId);
  const role = listed.ready
    ? listed.roles.find((item) => item.id === created.id) ?? null
    : null;
  return NextResponse.json({ ok: true, role });
}
