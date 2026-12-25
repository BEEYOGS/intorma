import { Send } from './d2-icons';
import { Button } from './Button';
import { useToast } from './Toast';
import { copyText } from '../../lib/clipboard';
import { buildOrderShareSummary } from '../../lib/order-share-card';

interface OrderShareButtonProps {
  code: string;
  serviceLabel: string;
  statusLabel: string;
  price?: number | null;
  paid?: boolean;
}

export function OrderShareButton({
  code,
  serviceLabel,
  statusLabel,
  price,
  paid,
}: OrderShareButtonProps) {
  const { showToast } = useToast();

  const handleShare = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://in-torma.vercel.app';
    const trackUrl = `${origin}/lacak/${encodeURIComponent(code)}`;
    const text = buildOrderShareSummary({
      code,
      serviceLabel,
      statusLabel,
      price,
      paid,
      trackUrl,
    });

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Nota ${code} — in.torma`,
          text,
          url: trackUrl,
        });
        return;
      } catch {
        // Pengguna batal atau browser menolak share -> lanjut fallback salin.
      }
    }

    const result = await copyText(text);
    if (result.ok) {
      showToast('Ringkasan pesanan disalin.', 'success');
    } else {
      showToast('Gagal menyalin ringkasan pesanan.', 'error');
    }
  };

  return (
    <Button variant="secondary" size="sm" onClick={() => void handleShare()}>
      <Send aria-hidden="true" className="size-3.5" />
      <span>Bagikan</span>
    </Button>
  );
}
