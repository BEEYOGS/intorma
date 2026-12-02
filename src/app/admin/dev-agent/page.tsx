import { redirect } from "next/navigation";
import { AdminShell } from "@/components/newui/layout/AdminShell";
import { DevAgentConsole } from "@/components/DevAgentConsole";
import { requireAdminPermission } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dev Console", robots: { index: false } };

export default async function DevAgentPage() {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) redirect("/admin/login");

  return (
    <AdminShell active="dev" title="Dev & Maintenance">
      <div data-motion="reveal-left">
        <p className="eyebrow">Admin · OpenCode Workspace</p>
        <h1 className="display mt-4 text-4xl sm:text-5xl">Dev &amp; maintenance</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-mute">
          Kendalikan sesi agen, pantau integrasi, dan tinjau perubahan. Kredensial tetap berada di server.
        </p>
      </div>
      <DevAgentConsole />
    </AdminShell>
  );
}
