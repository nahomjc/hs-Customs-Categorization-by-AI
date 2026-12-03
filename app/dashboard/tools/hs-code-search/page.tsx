import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { HsCodeSearchPanel } from "@/components/dashboard/HsCodeSearchPanel";
import { enforcePage } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export default async function HsCodeSearchPage() {
  const gate = await enforcePage("hs_search.view");
  if (!gate.ok) return <AccessDenied />;

  return <HsCodeSearchPanel />;
}
