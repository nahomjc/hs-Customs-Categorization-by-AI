"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  DashButton,
  DashCard,
  DashCardHeader,
} from "@/components/dashboard/ui";
import {
  permissionGroups,
  ROLES_MANAGE,
  type PermissionKey,
} from "@/lib/auth/permission-catalog";

export type RoleEditorModel = {
  id: string;
  name: string;
  systemKey: string | null;
  description: string | null;
  permissions: PermissionKey[];
};

const checkboxClass =
  "mt-0.5 h-4 w-4 rounded border-gray-300 accent-[#007bff] focus:ring-[#007bff]";

export function RolesManager({ roles }: { roles: RoleEditorModel[] }) {
  const router = useRouter();
  const groups = useMemo(() => permissionGroups(), []);
  const [items, setItems] = useState(roles);
  const [selectedId, setSelectedId] = useState(roles[0]?.id ?? "");
  const [name, setName] = useState(roles[0]?.name ?? "");
  const [checked, setChecked] = useState<PermissionKey[]>(
    roles[0]?.permissions ?? [],
  );
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selected = items.find((role) => role.id === selectedId) ?? null;
  const adminLocked = selected?.systemKey === "admin";

  function selectRole(role: RoleEditorModel) {
    setSelectedId(role.id);
    setName(role.name);
    setChecked(role.permissions);
    setConfirmDelete(false);
  }

  function toggle(key: PermissionKey) {
    if (adminLocked && key === ROLES_MANAGE) return;
    setChecked((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  async function saveRole() {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/dashboard/roles/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, permissions: checked }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Could not save this role");
        return;
      }
      setItems((current) =>
        current.map((role) =>
          role.id === selected.id
            ? { ...role, name: name.trim(), permissions: checked }
            : role,
        ),
      );
      toast.success("Role saved");
      router.refresh();
    } catch {
      toast.error("Could not save this role");
    } finally {
      setSaving(false);
    }
  }

  async function createRole() {
    const trimmed = newName.trim();
    if (!trimmed) {
      toast.error("Enter a role name");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/dashboard/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed, permissions: [] }),
      });
      const data = (await res.json()) as { error?: string; role?: RoleEditorModel };
      if (!res.ok || !data.role) {
        toast.error(data.error ?? "Could not create the role");
        return;
      }
      setItems((current) => [...current, data.role!]);
      selectRole(data.role);
      setNewName("");
      toast.success("Role created");
      router.refresh();
    } catch {
      toast.error("Could not create the role");
    } finally {
      setSaving(false);
    }
  }

  async function deleteRole() {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/dashboard/roles/${selected.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Could not delete this role");
        return;
      }
      const next = items.filter((role) => role.id !== selected.id);
      setItems(next);
      if (next[0]) selectRole(next[0]);
      else {
        setSelectedId("");
        setName("");
        setChecked([]);
      }
      setConfirmDelete(false);
      toast.success("Role deleted");
      router.refresh();
    } catch {
      toast.error("Could not delete this role");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <DashCard>
        <DashCardHeader title="Roles" />
        <div className="space-y-1 p-3">
          {items.map((role) => {
            const active = role.id === selectedId;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => selectRole(role)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium ${
                  active
                    ? "bg-[#007bff] text-white"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="truncate">{role.name}</span>
                {role.systemKey ? (
                  <span
                    className={`ml-2 shrink-0 text-[10px] font-semibold uppercase tracking-wide ${
                      active ? "text-white/80" : "text-slate-400"
                    }`}
                  >
                    Built-in
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="space-y-2 border-t border-slate-100 p-3">
          <label htmlFor="new-role-name" className="block text-xs font-medium text-gray-600">
            New role
          </label>
          <input
            id="new-role-name"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="Role name"
            className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-[#007bff] focus:outline-none focus:ring-[3px] focus:ring-[#007bff]/12"
          />
          <DashButton type="button" disabled={saving} onClick={() => void createRole()}>
            Create role
          </DashButton>
        </div>
      </DashCard>

      <DashCard>
        {selected ? (
          <>
            <DashCardHeader
              title={selected.name}
              action={
                adminLocked ? (
                  <span className="text-xs font-medium text-slate-500">
                    Cannot be deleted
                  </span>
                ) : confirmDelete ? (
                  <span className="flex items-center gap-2">
                    <button
                      type="button"
                      className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700"
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      onClick={() => void deleteRole()}
                    >
                      Delete role
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    onClick={() => setConfirmDelete(true)}
                  >
                    Delete
                  </button>
                )
              }
            />
            <div className="space-y-6 p-5 sm:p-6">
              {selected.description ? (
                <p className="text-sm text-slate-500">{selected.description}</p>
              ) : null}
              <div>
                <label htmlFor="role-name" className="mb-1.5 block text-sm font-medium text-gray-700">
                  Name
                </label>
                <input
                  id="role-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="w-full max-w-md rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-[#007bff] focus:outline-none focus:ring-[3px] focus:ring-[#007bff]/12"
                />
              </div>
              <div className="space-y-5">
                {groups.map((group) => (
                  <fieldset key={group.label} className="space-y-2">
                    <legend className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                      {group.label}
                    </legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {group.items.map((item) => {
                        const locked = adminLocked && item.key === ROLES_MANAGE;
                        const on = checked.includes(item.key) || locked;
                        return (
                          <label
                            key={item.key}
                            className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 px-3 py-2"
                          >
                            <input
                              type="checkbox"
                              className={checkboxClass}
                              checked={on}
                              disabled={locked || saving}
                              onChange={() => toggle(item.key)}
                            />
                            <span>
                              <span className="block text-sm font-medium text-slate-800">
                                {item.label}
                              </span>
                              <span className="block text-xs text-slate-500">{item.hint}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}
              </div>
              <div className="flex justify-end border-t border-slate-100 pt-4">
                <DashButton type="button" disabled={saving} onClick={() => void saveRole()}>
                  {saving ? "Saving…" : "Save role"}
                </DashButton>
              </div>
            </div>
          </>
        ) : (
          <div className="px-6 py-16 text-center">
            <p className="font-semibold text-gray-900">No roles yet</p>
            <p className="mt-1 text-sm text-gray-500">Create a role to choose what it can do.</p>
          </div>
        )}
      </DashCard>
    </div>
  );
}
