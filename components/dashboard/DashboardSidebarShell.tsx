import {
  DashboardMobileNav,
  DashboardSidebar,
} from "@/components/dashboard/DashboardSidebar";
import { loadAccessContext } from "@/lib/auth/access-context";

export async function DashboardSidebarShell() {
  const access = await loadAccessContext();
  const permissions = access.isClientPortal ? undefined : access.permissions;

  return (
    <>
      <DashboardSidebar
        isClient={access.isClientPortal}
        permissions={permissions}
        showNotifications={access.can("notifications.view")}
      />
      <div className="lg:hidden w-full shrink-0">
        <DashboardMobileNav
          isClient={access.isClientPortal}
          permissions={permissions}
          showNotifications={access.can("notifications.view")}
        />
      </div>
    </>
  );
}
