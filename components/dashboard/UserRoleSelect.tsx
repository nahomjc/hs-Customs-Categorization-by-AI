"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { DashSelect } from "@/components/dashboard/ui";
import { isAccessRoleId } from "@/lib/auth/assignable-roles";

type RoleOption = { value: string; label: string };

type UserRoleSelectProps = {
  userId: string;
  value: string;
  options: RoleOption[];
  canEdit: boolean;
  id?: string;
};

export function UserRoleSelect({
  userId,
  value,
  options,
  canEdit,
  id,
}: UserRoleSelectProps) {
  const router = useRouter();
  const [role, setRole] = useState(value);
  const [saving, setSaving] = useState(false);
  const label = options.find((option) => option.value === role)?.label ?? role;

  if (!canEdit) {
    return <span className="text-gray-700">{label}</span>;
  }

  async function onChange(next: string) {
    if (next === role) return;
    const previous = role;
    setRole(next);
    setSaving(true);

    const body = isAccessRoleId(next)
      ? { accessRoleId: next }
      : { role: next };

    try {
      const res = await fetch(`/api/dashboard/users/${userId}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setRole(previous);
        toast.error(data.error ?? "Failed to update role");
        return;
      }
      const nextLabel = options.find((option) => option.value === next)?.label ?? next;
      toast.success(`Role set to ${nextLabel}`);
      router.refresh();
    } catch {
      setRole(previous);
      toast.error("Failed to update role");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashSelect
      id={id}
      value={role}
      disabled={saving}
      onChange={(next) => void onChange(next)}
      className="min-w-[7.5rem]"
      aria-label="User role"
      options={options}
    />
  );
}
