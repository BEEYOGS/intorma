import { AdminShell } from '../../components/layout/AdminShell';
import { InboxList } from '../../components/ui/InboxList';

export function AdminInboxPage() {
  return (
    <AdminShell active="messages" title="Pesan pelanggan">
      <div className="space-y-5">
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Semua percakapan dari pesanan terkumpul di sini. Pilih salah satu untuk membalas di
          halaman pesanan.
        </p>
        <InboxList viewer="studio" />
      </div>
    </AdminShell>
  );
}
