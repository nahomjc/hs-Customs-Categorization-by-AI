import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { VddImportPanel } from "@/components/dashboard/VddImportPanel";
import { enforcePage } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

/** VDD import has its own page (admin only), linked from the sidebar. */
export default async function VddPage() {
  const gate = await enforcePage("vdd.view");
  if (!gate.ok) return <AccessDenied />;

  return <VddImportPanel />;
}