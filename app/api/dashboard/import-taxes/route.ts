import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/guard";
import { getTenantId, writeAuditLog } from "@/lib/import-cases/queries";
import { CUSTOMS_GUIDE_URL } from "@/lib/import-taxes/types";
import { loadTaxSettings, saveTaxPolicy, TaxStorageMissingError } from "@/lib/import-taxes/store";
import { policyFromBody, saveTaxPolicySchema } from "@/lib/import-taxes/validation";

export async function GET() {
  const admin = await requirePermission("settings.import_taxes.view");
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }
  const settings = await loadTaxSettings(getTenantId());
  return NextResponse.json(toClient(settings));
}

export async function PUT(request: NextRequest) {
  const admin = await requirePermission("settings.import_taxes.edit");
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = saveTaxPolicySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the rates and try again." }, { status: 400 });
  }
  const policy = policyFromBody(parsed.data);
  if (!policy.ok) {
    return NextResponse.json({ error: policy.error }, { status: 400 });
  }
  const tenantId = getTenantId();
  try {
    await saveTaxPolicy({
      tenantId,
      userId: admin.session.authUser.id,
      effectiveFrom: parsed.data.effectiveFrom,
      policy: policy.policy,
      exceptions: policy.exceptions,
    });
  } catch (error) {
    if (error instanceof TaxStorageMissingError) {
      return NextResponse.json(
        { error: "Import tax tables are not in the database yet." },
        { status: 503 },
      );
    }
    console.error("[import taxes] save failed", error);
    return NextResponse.json({ error: "Could not save import tax rates." }, { status: 500 });
  }
  await writeAuditLog({
    tenantId,
    userId: admin.session.authUser.id,
    entityType: "import_tax_policy",
    entityId: tenantId,
    action: "import_tax_policy_saved",
    newData: {
      effectiveFrom: parsed.data.effectiveFrom,
      count: policy.exceptions.length,
    },
  });
  const settings = await loadTaxSettings(tenantId);
  return NextResponse.json(toClient(settings));
}

function toClient(settings: Awaited<ReturnType<typeof loadTaxSettings>>) {
  return {
    storageAvailable: settings.storageAvailable,
    suggestedEffectiveFrom: settings.suggestedEffectiveFrom,
    policySource: settings.form.source,
    effectiveFrom: settings.form.effectiveFrom,
    ...settings.form.policy,
    exceptions: settings.form.exceptions,
    appliedSource: settings.applied.source,
    appliedEffectiveFrom: settings.applied.effectiveFrom,
    customsUrl: CUSTOMS_GUIDE_URL,
  };
}
