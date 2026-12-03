import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth/session";
import { permissionDeniedResponse } from "@/lib/auth/guard";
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

  const denied = await permissionDeniedResponse("price_risk.view");
  if (denied) return denied;
  const { caseId } = await params;
  const estimate = await loadCaseTaxEstimate(caseId, getTenantId());
  if (!estimate) return notFoundResponse("Import case not found");
  return NextResponse.json(estimate);
}
