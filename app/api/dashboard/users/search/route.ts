import { NextRequest, NextResponse } from "next/server";
import { permissionDeniedResponse } from "@/lib/auth/guard";
import { getAuthUser } from "@/lib/auth/session";
import { unauthorizedResponse } from "@/lib/import-cases/api-helpers";
import {
  getTenantId,
  searchTenantClients,
} from "@/lib/import-cases/queries";

export async function GET(request: NextRequest) {
  const user = await getAuthUser();
  if (!user?.id) return unauthorizedResponse();

  const denied = await permissionDeniedResponse(["import_cases.edit", "users.view"]);
  if (denied) return denied;

  const q = request.nextUrl.searchParams.get("q") ?? undefined;
  const rolesParam = request.nextUrl.searchParams.get("roles");
  const roles = rolesParam
    ? rolesParam.split(",").map((r) => r.trim()).filter(Boolean)
    : undefined;

  const items = await searchTenantClients({
    tenantId: getTenantId(),
    query: q,
    roles,
  });

  return NextResponse.json({ items });
}
