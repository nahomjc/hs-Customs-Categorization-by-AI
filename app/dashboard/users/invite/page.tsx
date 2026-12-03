import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { InviteUserForm } from "@/components/dashboard/InviteUserForm";
import { listStoredRoles } from "@/lib/auth/access-roles-store";
import { assignableRoleOptions } from "@/lib/auth/assignable-roles";
import { enforcePage } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export default async function InviteUserPage() {
  const gate = await enforcePage("users.manage");
  if (!gate.ok) return <AccessDenied />;
  const listed = gate.access.tenantId
    ? await listStoredRoles(gate.access.tenantId)
    : { ready: false as const };
  const roleOptions = assignableRoleOptions(listed.ready ? listed.roles : null);
  return <InviteUserForm roleOptions={roleOptions} />;
}
