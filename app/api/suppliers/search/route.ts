import { NextRequest, NextResponse } from "next/server";
import { permissionDeniedResponse } from "@/lib/auth/guard";
import { getAuthUser } from "@/lib/auth/session";
import { unauthorizedResponse } from "@/lib/import-cases/api-helpers";
import { getTenantId } from "@/lib/import-cases/queries";
import { searchSuppliers } from "@/lib/suppliers/queries";

export async function GET(request: NextRequest) {
  const user = await getAuthUser();
  if (!user?.id) return unauthorizedResponse();

  const denied = await permissionDeniedResponse(["import_cases.edit", "suppliers.view"]);
  if (denied) return denied;

  const q = request.nextUrl.searchParams.get("q") ?? undefined;
  const items = await searchSuppliers({
    tenantId: getTenantId(),
    query: q,
  });

  return NextResponse.json({ items });
}
