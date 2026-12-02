import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { HsReferencePanel } from "@/components/dashboard/HsReferencePanel";
import { enforcePage } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export default async function HsReferencePage() {
  const gate = await enforcePage("hs_reference.view");
  if (!gate.ok) return <AccessDenied />;

  return <HsReferencePanel />;
}
