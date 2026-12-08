import { Inter } from "next/font/google";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ClientNotificationBell } from "@/components/dashboard/client/ClientNotificationBell";
import { DashboardAssistantChat } from "@/components/dashboard/DashboardAssistantChat";
import {
  DashboardMobileNav,
  DashboardSidebar,
} from "@/components/dashboard/DashboardSidebar";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { ensureUserProfile } from "@/lib/auth/ensure-profile";
import {
  mustChangePasswordFromMeta,
  SET_PASSWORD_PATH,
} from "@/lib/auth/must-change-password";
import { loadAccessContext } from "@/lib/auth/access-context";
import { getSessionUserProfile } from "@/lib/auth/require-admin";
import { toUserMenuUser } from "@/lib/auth/user-display";
import { getAuthUser } from "@/lib/auth/session";
import { listClientNotifications } from "@/lib/dashboard/client-shipments";

const inter = Inter({ subsets: ["latin"], display: "swap" });

/** Server actions invoked from dashboard routes (parse/classify). */
export const maxDuration = 300;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getAuthUser();

  if (!user?.email) {
    redirect("/login?redirect=/dashboard");
  }

  const profileSession = await getSessionUserProfile();

  if (
    profileSession?.profile &&
    mustChangePasswordFromMeta(profileSession.profile.meta)
  ) {
    redirect(SET_PASSWORD_PATH);
  }

  if (user?.email) {
    try {
      await ensureUserProfile({
        id: user.id,
        email: user.email,
        fullName: user.name ?? null,
        avatarUrl: user.image ?? null,
      });
    } catch (err) {
      console.error("ensureUserProfile:", err);
    }
  }

  const access = await loadAccessContext();
  const isClient = access.isClientPortal;
  const personalShipments =
    isClient || access.legacyRole === "admin" || access.can("notifications.view");
  const clientNotifications =
    personalShipments && user?.id
      ? await listClientNotifications(user.id, 12)
      : [];
  const permissions = access.isClientPortal ? undefined : access.permissions;
  const menuUser = toUserMenuUser(user, profileSession?.profile);

  return (
    <div
      className={`dashboard-page landing-page min-h-screen flex flex-col ${inter.className}`}
    >
      <div className="dashboard-container flex-1 py-4 sm:py-6 lg:py-6">
        <DashboardShell
          user={menuUser}
          isClient={isClient}
          showMyShipmentsLink={
            access.legacyRole === "admin" || access.can("notifications.view")
          }
          notificationSlot={
            personalShipments ? (
              <ClientNotificationBell initialItems={clientNotifications} />
            ) : null
          }
          sidebar={
            <DashboardSidebar
              isClient={access.isClientPortal}
              permissions={permissions}
              showNotifications={access.can("notifications.view")}
            />
          }
          mobileNav={
            <div className="mb-4 w-full shrink-0 lg:hidden">
              <DashboardMobileNav
                isClient={access.isClientPortal}
                permissions={permissions}
                showNotifications={access.can("notifications.view")}
              />
            </div>
          }
        >
          {children}
        </DashboardShell>
      </div>
      {!isClient ? (
        <Suspense fallback={null}>
          <DashboardAssistantChat user={menuUser} />
        </Suspense>
      ) : null}
    </div>
  );
}