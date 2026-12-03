import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { AccuracyDashboard } from "@/components/dashboard/AccuracyDashboard";
import { AnalyticsDateFilter } from "@/components/dashboard/AnalyticsDateFilter";
import { PageHeader } from "@/components/dashboard/ui";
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accuracy"
        description="How classification is holding up. Figures come from stored suggestions and approvals."
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Accuracy" },
        ]}
      />
      <AnalyticsDateFilter from={fromKey} to={toKey} />
      <AccuracyDashboard data={data} />
    </div>
  );
}
