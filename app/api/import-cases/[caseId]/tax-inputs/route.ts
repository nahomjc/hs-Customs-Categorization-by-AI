import { NextRequest, NextResponse } from "next/server";
import { getSessionUserProfile } from "@/lib/auth/require-admin";
import { isStaffRole } from "@/lib/auth/roles";
import { getAuthUser } from "@/lib/auth/session";
import {
  notFoundResponse,
  unauthorizedResponse,
} from "@/lib/import-cases/api-helpers";
import { getImportCaseById, getTenantId, writeAuditLog } from "@/lib/import-cases/queries";
import { loadCaseTaxEstimate } from "@/lib/import-taxes/load-estimate";
import { saveCaseValuation, TaxStorageMissingError } from "@/lib/import-taxes/store";
import { saveCaseValuationSchema, valuationError } from "@/lib/import-taxes/validation";

type RouteParams = { params: Promise<{ caseId: string }> };

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const user = await getAuthUser();
  if (!user?.id) return unauthorizedResponse();
  const session = await getSessionUserProfile();
  if (!isStaffRole(session?.profile?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { caseId } = await params;
  const tenantId = getTenantId();
  const existing = await getImportCaseById(caseId, tenantId);
  if (!existing) return notFoundResponse("Import case not found");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = saveCaseValuationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the freight, insurance and rate." }, { status: 400 });
  }
  const problem = valuationError(parsed.data);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  try {
    await saveCaseValuation(caseId, parsed.data);
  } catch (error) {
    if (error instanceof TaxStorageMissingError) {
      return NextResponse.json(
        { error: "Import tax tables are not in the database yet." },
        { status: 503 },
      );
    }
    console.error("[import taxes] valuation save failed", error);
    return NextResponse.json({ error: "Could not save freight and insurance." }, { status: 500 });
  }

  await writeAuditLog({
    tenantId,
    importCaseId: caseId,
    userId: user.id,
    entityType: "import_case",
    entityId: caseId,
    action: "tax_inputs_saved",
    newData: {
      freightMode: parsed.data.freightMode,
      insuranceMode: parsed.data.insuranceMode,
      hasExchangeRate: parsed.data.exchangeRateEtb != null,
    },
  });

  const estimate = await loadCaseTaxEstimate(caseId, tenantId);
  return NextResponse.json(estimate);
}
