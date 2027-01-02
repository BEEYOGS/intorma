/**
 * Gerbang ACC Desain publik (`/acc/:token`).
 *
 * Pelanggan meninjau mockup final, klik **Setuju Cetak** (mengunci file +
 * timestamp dan memindahkan status ke siap cetak), atau **Ajukan Revisi**
 * selama kuota revisi masih tersedia.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { Button } from '../../components/ui/Button';
import { ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { FormField, Textarea } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { AppLink } from '../../lib/router';
import { api } from '../../lib/api';
import { tanggalJam } from '../../lib/format';
import type { PublicApprovalResponse } from '../../lib/types';

function isImageUrl(url: string): boolean {
  return /\.(png|jpe?g|webp|gif)(?:[?#]|$)/i.test(url);
}

export function PublicApprovalPage({ token }: { token: string }) {
  const { showToast } = useToast();
  const [data, setData] = useState<PublicApprovalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [feedbackError, setFeedbackError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getPublicApproval(token);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tautan ACC tidak ditemukan atau sudah tidak berlaku.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitDecision = async (decision: 'approve' | 'revisi') => {
    if (!data) return;
    setFeedbackError('');
    if (decision === 'revisi' && feedback.trim().length < 3) {
      setFeedbackError('Tulis catatan revisi minimal 3 karakter agar tim desain paham.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.submitPublicApprovalDecision(token, {
        decision,
        feedback: decision === 'revisi' ? feedback.trim() : undefined,
      });
      setData(res);
      setFeedback('');
      showToast(
        decision === 'approve'
          ? 'Desain disetujui & file dikunci untuk produksi.'
          : 'Permintaan revisi terkirim ke tim desain.',
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim keputusan ACC.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const approval = data?.approval;
  const canDecide = approval?.status === 'menunggu';
  const canRevise = Boolean(canDecide && approval && approval.revision_remaining > 0);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />

      <main id="konten" className="shell flex-1 py-8 md:py-12">
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                Gerbang ACC Desain
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] md:text-[1.75rem]">
                Konfirmasi Final Sebelum Cetak
              </h1>
            </div>
            <Button size="sm" variant="secondary" onClick={() => void load()} loading={loading}>
              <RefreshCw aria-hidden="true" className="size-3.5" />
              Muat ulang
            </Button>
          </div>

          {loading && !approval ? (
            <LoadingSkeleton rows={6} />
          ) : error ? (
            <ErrorState title="Tautan ACC tidak ditemukan" description={error} onRetry={() => void load()} />
          ) : approval ? (
            <>
              <section className="space-y-4 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-5 md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-[var(--v2-text-faint)]">
                      {approval.order_code} · Proof v{approval.version}
                    </p>
                    <h2 className="mt-0.5 text-lg font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">{approval.service_label}</h2>
                    <p className="mt-0.5 text-[13px] text-[var(--v2-text-muted)]">{approval.customer_name}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-[var(--v2-text-muted)]">
                    Kuota revisi: {approval.revision_used}/{approval.revision_quota}
                  </span>
                </div>

                {approval.studio_note && (
                  <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-[13px] text-[var(--v2-text-muted)]">
                    {approval.studio_note}
                  </p>
                )}

                <div className="space-y-3 border-t-[0.5px] border-[var(--v2-border-muted)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[var(--v2-text-muted)]">Mockup / File Final</p>
                    <a
                      href={approval.mockup_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--v2-text-accent)] hover:underline"
                    >
                      Buka file penuh
                      <ExternalLink aria-hidden="true" className="size-3.5" />
                    </a>
                  </div>
                  {isImageUrl(approval.mockup_url) && (
                    <img
                      src={approval.mockup_url}
                      alt={`Mockup desain ${approval.order_code} versi ${approval.version}`}
                      className="max-h-96 w-full rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] object-contain"
                    />
                  )}
                </div>
              </section>

              {approval.status === 'disetujui' && (
                <section className="space-y-2 rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)]/70 p-5">
                  <p className="flex items-center gap-2 text-sm font-semibold text-[var(--v2-success-fg)]">
                    <Lock aria-hidden="true" className="size-4" />
                    Desain Disetujui &amp; File Terkunci
                  </p>
                  <p className="text-xs text-[var(--v2-text-muted)]">
                    Disetujui pada {approval.approved_at ? tanggalJam(approval.approved_at) : '-'}. Pesanan sudah dipindahkan ke status siap cetak.
                  </p>
                  {approval.locked_file_url && (
                    <a
                      href={approval.locked_file_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--v2-text-accent)] hover:underline"
                    >
                      Lihat file final terkunci
                      <ExternalLink aria-hidden="true" className="size-3" />
                    </a>
                  )}
                </section>
              )}

              {approval.status === 'revisi' && (
                <section className="space-y-2 rounded-[6px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)]/70 p-5">
                  <p className="flex items-center gap-2 text-sm font-semibold text-[var(--v2-warning-fg)]">
                    <RotateCcw aria-hidden="true" className="size-4" />
                    Revisi Diajukan
                  </p>
                  <p className="text-[13px] text-[var(--v2-text-base)]">{approval.customer_note}</p>
                  <p className="text-xs text-[var(--v2-text-muted)]">
                    Tim desain sedang menyiapkan versi proof berikutnya.
                  </p>
                </section>
              )}

              {canDecide && (
                <section className="space-y-5 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-5 md:p-6">
                  <div className="space-y-1">
                    <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--v2-text-base)]">Keputusan Anda</h2>
                    <p className="text-xs text-[var(--v2-text-muted)]">
                      Periksa ejaan nama, nomor, ukuran, dan warna. Setelah klik Setuju Cetak, file otomatis terkunci dan langsung masuk produksi.
                    </p>
                  </div>

                  <Button
                    type="button"
                    className="w-full"
                    loading={submitting}
                    onClick={() => void submitDecision('approve')}
                  >
                    <CheckCircle2 aria-hidden="true" className="size-4" />
                    Setuju Cetak &amp; Kunci File
                  </Button>

                  <div className="space-y-3 border-t-[0.5px] border-[var(--v2-border-muted)] pt-4">
                    <FormField
                      id="acc-revision-note"
                      label="Ajukan Revisi (opsional bila perlu perubahan)"
                      hint={
                        canRevise
                          ? `Sisa kuota revisi: ${approval.revision_remaining}x.`
                          : 'Kuota revisi telah habis. Hubungi studio bila perlu perubahan tambahan.'
                      }
                      error={feedbackError}
                    >
                      <Textarea
                        id="acc-revision-note"
                        value={feedback}
                        onChange={(e) => setFeedback(e.target.value)}
                        disabled={!canRevise || submitting}
                        placeholder="Jelaskan bagian yang perlu diperbaiki secara spesifik..."
                      />
                    </FormField>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!canRevise || submitting}
                      loading={submitting}
                      onClick={() => void submitDecision('revisi')}
                    >
                      <RotateCcw aria-hidden="true" className="size-4" />
                      Kirim Permintaan Revisi
                    </Button>
                  </div>
                </section>
              )}

              <p className="text-center text-xs text-[var(--v2-text-faint)]">
                Ingin melihat histori pesanan?{' '}
                <AppLink href={`/lacak/${encodeURIComponent(approval.order_code)}`} className="font-medium text-[var(--v2-text-accent)] hover:underline">
                  Buka {approval.order_code}
                </AppLink>
                .
              </p>
            </>
          ) : null}
        </div>
      </main>

      <Footer />
    </div>
  );
}
