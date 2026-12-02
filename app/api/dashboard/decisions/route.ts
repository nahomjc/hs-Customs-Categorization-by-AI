import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { DEFAULT_TENANT_ID } from "@/lib/auth/constants";
import { listDecisionMemory } from "@/lib/hs-decision-memory/admin";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }
  const tenantId = admin.session.profile.tenantId ?? DEFAULT_TENANT_ID;
  const { searchParams } = new URL(req.url);
  try {
    const result = await listDecisionMemory({
      tenantId,
      q: searchParams.get("q") ?? undefined,
      page: Number.parseInt(searchParams.get("page") ?? "1", 10) || 1,
      pageSize: Number.parseInt(searchParams.get("pageSize") ?? "25", 10) || 25,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load past decisions";
    return NextResponse.json(
      {
        error:
          /does not exist|relation/i.test(message)
            ? "The past-decisions table is not in the database yet. Run npm run db:migrate."
            : message,
      },
      { status: 500 },
    );
  }
}