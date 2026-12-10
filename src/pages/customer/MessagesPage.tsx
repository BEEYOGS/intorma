import { useApp } from '../../lib/router';
import { getSavedCustomer } from '../../lib/api';
import { InboxList } from '../../components/ui/InboxList';

export function MessagesPage() {
  const { navigate } = useApp();
  const customer = getSavedCustomer();

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-28 pt-24 sm:px-6">
      <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
        Pesan
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
        Percakapan dari semua pesananmu ada di satu tempat.
      </p>
      <div className="mt-6">
        {customer?.wa ? (
          <InboxList viewer="customer" customerWa={customer.wa} />
        ) : (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] p-8 text-center">
            <p className="text-sm text-[var(--text-secondary)]">
              Buka portal dengan nomor WhatsApp yang dipakai saat memesan untuk melihat pesan.
            </p>
            <button
              type="button"
              className="btn btn-primary mt-4"
              onClick={() => navigate('/masuk')}
            >
              Buka portal
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
