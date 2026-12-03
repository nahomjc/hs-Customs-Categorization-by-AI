import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth/session";
import { permissionDeniedResponse } from "@/lib/auth/guard";
import {
  unauthorizedResponse,
  validationErrorResponse,
} from "@/lib/import-cases/api-helpers";
import { getTenantId } from "@/lib/import-cases/queries";
import { updateTrackingSchema } from "@/lib/import-cases/validation";
import { updateTrackingStatus } from "@/lib/tracking/update-tracking-status";

type RouteParams = { params: Promise<{ caseId: string }> };

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const user = await getAuthUser();
  if (!user?.id) return unauthorizedResponse();

  const denied = await permissionDeniedResponse("import_cases.edit");
  if (denied) return denied;

  const { caseId } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateTrackingSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const result = await updateTrackingStatus({
    tenantId: getTenantId(),
    importCaseId: caseId,
    status: parsed.data.trackingStatus,
    note: parsed.data.trackingNote,
    source: "web",
    actorUserId: user.id,
  });

  if (!result.ok) {
    const status = result.error.includes("not found") ? 404 : 400;
    return NextResponse.json({ error: result.error }, { status });
  }

  return NextResponse.json(result);
}
