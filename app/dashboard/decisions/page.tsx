import { redirect } from "next/navigation";
import { PastDecisionsPanel } from "@/components/dashboard/PastDecisionsPanel";
import { requireAdmin } from "@/lib/auth/require-admin";

export const dynamic = "force-dynamic";

export default async function PastDecisionsPage() {
  const admin = await requireAdmin();
  if (!admin.ok) {
    redirect("/dashboard");
  }
  return <PastDecisionsPanel />;
}