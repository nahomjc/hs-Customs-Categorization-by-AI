import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { PastDecisionsPanel } from "@/components/dashboard/PastDecisionsPanel";
import { enforcePage } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export default async function PastDecisionsPage() {
  const gate = await enforcePage("decisions.view");
  if (!gate.ok) return <AccessDenied />;
  return <PastDecisionsPanel />;
}