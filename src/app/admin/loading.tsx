import { AdminShell } from "@/components/newui/layout/AdminShell";

export default function Loading() {
  return (
    <AdminShell active="orders" title="Pesanan">
      <div className="space-y-4" aria-busy="true" aria-live="polite">
        <div className="skeleton h-8 w-40" />
        <div className="skeleton h-24 w-full" />
        <div className="skeleton h-24 w-full" />
        <div className="skeleton h-24 w-full" />
      </div>
    </AdminShell>
  );
}
