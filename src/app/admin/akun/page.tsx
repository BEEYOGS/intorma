import { redirect } from "next/navigation";
import { AdminShell } from "@/components/newui/layout/AdminShell";
import { AdminAccountManager } from "@/components/AdminAccountManager";
import { currentAdmin, envFallbackActive, listAdminAccounts, requireAdminPermission } from "@/lib/auth";
import { TAB_PERMISSIONS } from "@/lib/admin-tabs";
import { can } from "@/lib/permissions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Akun admin", robots: { index: false } };

export default async function AdminAccountsPage() {
  const guard = await requireAdminPermission(TAB_PERMISSIONS.accounts);
  if ("error" in guard) redirect("/admin/login");
  const [actor, accounts] = await Promise.all([currentAdmin(), listAdminAccounts()]);
  const canManageAccounts = can(actor?.role, "accounts.manage");

  return (
    <AdminShell active="accounts" title="Akun">
      <div data-motion="reveal-left">
        <p className="eyebrow">Admin</p>
        <h1 className="display mt-4 text-4xl sm:text-5xl">Akun</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-mute">
          Kelola password admin tanpa mengubah environment. Perubahan tercatat di log aktivitas.
        </p>
      </div>

      <div data-motion="reveal">
        <AdminAccountManager
          accounts={accounts}
          envPasswordActive={envFallbackActive()}
          canManageAccounts={canManageAccounts}
          currentAdminId={actor?.id ?? null}
        />
      </div>
    </AdminShell>
  );
}
