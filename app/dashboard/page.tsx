import { redirect } from "next/navigation";
import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { ClientDashboardHome } from "@/components/dashboard/client/ClientDashboardHome";
import { DashboardOverview } from "@/components/dashboard/DashboardOverview";
import { loadAccessContext } from "@/lib/auth/access-context";
import {
  listClientNotifications,
  listClientShipments,
} from "@/lib/dashboard/client-shipments";
import { summarizeSourceCountries } from "@/lib/dashboard-map-utils";
import { fetchClientCasesBySourceCountry } from "@/lib/import-cases-analytics";
import { getTenantId } from "@/lib/import-cases/queries";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const access = await loadAccessContext();
  const session = access.session;

  if (access.isClientPortal) {
    const user = session?.authUser;
    if (!user?.id) redirect("/login?redirect=/dashboard");

    const tenantId = getTenantId();
    const [shipments, notifications, sourceRows] = await Promise.all([
      listClientShipments(user.id),
      listClientNotifications(user.id),
      fetchClientCasesBySourceCountry(tenantId, user.id),
    ]);
    const sourceSummary = summarizeSourceCountries(sourceRows ?? []);

    const displayName =
      session?.profile?.fullName?.split(" ")[0] ??
      user.name?.split(" ")[0] ??
      "";

    return (
      <ClientDashboardHome
        displayName={displayName}
        shipments={shipments}
        notifications={notifications}
        sourceSummary={sourceSummary}
      />
    );
  }

  if (!access.can("dashboard.view")) return <AccessDenied />;

  return <DashboardOverview />;
}
