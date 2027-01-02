import { AdminShell } from '../../components/layout/AdminShell';
import { NotificationCenter } from '../../components/notifications/NotificationCenter';

export function AdminNotificationsPage() {
  return (
    <AdminShell active="notifications" title="Notifikasi studio">
      <div className="mb-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--v2-text-muted)]">
          Kotak masuk studio
        </p>
        <h2 className="mt-1 font-display text-xl font-semibold tracking-[-0.02em]">
          Notifikasi tim
        </h2>
      </div>
      <NotificationCenter mode="admin" />
    </AdminShell>
  );
}
