import React, { useState } from 'react';
import { Send, Star } from './d2-icons';
import { api } from '../../lib/api';
import { Button } from './Button';
import { FormField, Input, Textarea } from './Input';
import { useToast } from './Toast';
import type { Review } from '../../lib/types';

interface ReviewFormProps {
  orderCode: string;
  customerWa: string;
  defaultName: string;
  title?: string;
  className?: string;
  onSubmitted?: (review: Review) => void;
}

/**
 * Form ulasan yang dipakai di halaman Lacak dan Nota setelah pesanan selesai.
 * Ulasan dikirim ke /api/reviews dan baru tampil di beranda publik setelah
 * admin menyetujuinya.
 */
export function ReviewForm({
  orderCode,
  customerWa,
  defaultName,
  title = 'Beri Ulasan',
  className = '',
  onSubmitted,
}: ReviewFormProps) {
  const { showToast } = useToast();
  const [rating, setRating] = useState(5);
  const [role, setRole] = useState('');
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (comment.trim().length < 8) {
      showToast('Tulis ulasan minimal 8 karakter.', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await api.submitReview({
        orderCode,
        name: defaultName,
        role: role.trim() || 'Pelanggan in.torma',
        rating,
        comment: comment.trim(),
        customerWa,
      });
      setSubmitted(true);
      showToast('Terima kasih! Ulasanmu dikirim dan menunggu pemeriksaan admin.', 'success');
      onSubmitted?.(res.review);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim ulasan.', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <p
        role="status"
        className="rounded-lg border border-[var(--v2-success-border)] bg-[var(--v2-success-fg)]/[0.08] p-4 text-sm text-[var(--v2-success-fg)]"
      >
        Ulasan terkirim dan menunggu pemeriksaan admin sebelum ditampilkan.
      </p>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-6 space-y-4 ${className}`}
    >
      <h3 className="font-display text-base font-semibold">{title}</h3>
      <div>
        <p className="text-xs font-medium text-[var(--v2-text-muted)]">Nilai pengalamanmu</p>
        <div className="mt-1.5 flex items-center gap-1.5" role="group" aria-label="Pilih rating bintang">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              aria-label={`${star} bintang`}
              aria-pressed={star === rating}
              className="comfort-target p-1 cursor-pointer"
            >
              <Star
                aria-hidden="true"
                className={`size-5 ${
                  star <= rating
                    ? '[&_path]:fill-[var(--v2-warning-fg)] text-[var(--v2-warning-fg)]'
                    : 'text-[var(--v2-border-strong)]'
                }`}
              />
            </button>
          ))}
        </div>
      </div>
      <FormField id="review-role" label="Profesi / Usaha (opsional)">
        <Input
          id="review-role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          placeholder="Mis. Pemilik Brand Kopi"
          maxLength={80}
        />
      </FormField>
      <FormField id="review-comment" label="Pengalamanmu" hint="Minimal 8 karakter.">
        <Textarea
          id="review-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Bagaimana hasil desain atau cetaknya?"
          maxLength={1000}
        />
      </FormField>
      <Button type="submit" size="sm" variant="secondary" loading={loading} className="w-full">
        <Send aria-hidden="true" className="size-3.5" />
        <span>Kirim Ulasan</span>
      </Button>
    </form>
  );
}
