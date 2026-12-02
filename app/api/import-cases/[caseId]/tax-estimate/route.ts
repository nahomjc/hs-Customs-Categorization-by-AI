import { NextResponse } from "next/server";
import { getSessionUserProfile } from "@/lib/auth/require-admin";
import { isStaffRole } from "@/lib/auth/roles";
import { getAuthUser } from "@/lib/auth/session";
import {
  notFoundResponse,
  unauthorizedResponse,
} from "@/lib/import-cases/api-helpers";
import { getTenantId } from "@/lib/import-cases/queries";
import { loadCaseTaxEstimate } from "@/lib/import-taxes/load-estimate";

type RouteParams = { params: Promise<{ caseId: string }> };

export async function GET(_request: Request, { params }: RouteParams) {
  const user = await getAuthUser();
  if (!user?.id) return unauthorizedResponse();
  const session = await getSessionUserProfile();
  if (!isStaffRole(session?.profile?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { caseId } = await params;
  const estimate = await loadCaseTaxEstimate(caseId, getTenantId());
  if (!estimate) return notFoundResponse("Import case not found");
  return NextResponse.json(estimate);
}
