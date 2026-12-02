import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { AnalyticsView } from "@/components/dashboard/AnalyticsView";
import { clampPreferencesForRole } from "@/lib/auth/settings-meta";
import { enforcePage } from "@/lib/auth/guard";
import { fetchClientsAnalytics } from "@/lib/clients-analytics";
import { parseAnalyticsRange } from "@/lib/dashboard-analytics-utils";
import { dayKeys, shiftKey } from "@/lib/dashboard-bento-utils";
import {
  fetchClassificationTotals,
  fetchImportCaseOutcomesByDay,
  fetchImportCasesAnalytics,
} from "@/lib/import-cases-analytics";
import { getTenantId } from "@/lib/import-cases/queries";
import { getUserPreferences } from "@/lib/settings/user-settings";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const params = await searchParams;
  const gate = await enforcePage("analytics.view", {
    clientTo: "/dashboard/my-shipments",
  });
  if (!gate.ok) return <AccessDenied />;
  const session = gate.access.session;
  const defaultPreset =
    session?.authUser?.id != null
      ? clampPreferencesForRole(
          await getUserPreferences(session.authUser.id),
          session?.profile?.role
        ).defaultAnalyticsRange
      : undefined;

  const { from, to, fromKey, toKey } = parseAnalyticsRange(params, {
    defaultPreset,
  });
  const tenantId = getTenantId();
  const spanDays = dayKeys(fromKey, toKey).length;
  const previousToKey = shiftKey(fromKey, -1);
  const previousFromKey = shiftKey(previousToKey, -(spanDays - 1));
  const [
    importCasesData,
    clientsData,
    currentOutcomes,
    previousOutcomes,
    classification,
  ] = await Promise.all([
    fetchImportCasesAnalytics(tenantId, from, to),
    fetchClientsAnalytics(tenantId, from, to),
    fetchImportCaseOutcomesByDay(tenantId, fromKey, toKey),
    fetchImportCaseOutcomesByDay(tenantId, previousFromKey, previousToKey),
    fetchClassificationTotals(tenantId, from, to),
  ]);

  return (
    <AnalyticsView
      fromKey={fromKey}
      toKey={toKey}
      importCasesData={importCasesData}
      clientsData={clientsData}
      currentOutcomes={currentOutcomes}
      previousOutcomes={previousOutcomes}
      previousFromKey={previousFromKey}
      previousToKey={previousToKey}
      classification={classification}
    />
  );
}