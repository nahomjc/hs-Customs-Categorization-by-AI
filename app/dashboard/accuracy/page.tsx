import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { AccuracyView } from "@/components/dashboard/AccuracyView";
import { enforcePage } from "@/lib/auth/guard";
import { loadAccuracyDashboard } from "@/lib/accuracy/load";
import { parseAnalyticsRange } from "@/lib/dashboard-analytics-utils";
import { getTenantId } from "@/lib/import-cases/queries";

export const dynamic = "force-dynamic";

export default async function AccuracyPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const gate = await enforcePage("accuracy.view");
  if (!gate.ok) return <AccessDenied />;

  const params = await searchParams;
  const { fromKey, toKey } = parseAnalyticsRange(params);
  const data = await loadAccuracyDashboard(getTenantId(), fromKey, toKey);

  return <AccuracyView fromKey={fromKey} toKey={toKey} data={data} />;
}