import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/guard";
import { DEFAULT_TENANT_ID } from "@/lib/auth/constants";
import { deleteDecisionMemory } from "@/lib/hs-decision-memory/admin";

export const runtime = "nodejs";

type RouteParams = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, { params }: RouteParams) {
  const admin = await requirePermission("decisions.edit");
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }
  const { id } = await params;
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  const tenantId = admin.session.profile.tenantId ?? DEFAULT_TENANT_ID;
  try {
    const ok = await deleteDecisionMemory({ tenantId, id });
    if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not delete";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}