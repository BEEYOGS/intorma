import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MessageSquareQuote,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { GeistSection } from '../../components/ui/GeistGrid';
import { Select } from '../../components/ui/Input';
import { StudioReply } from '../../components/ui/StudioReply';
import { tanggal, waHref } from '../../lib/format';

const PAGE_SIZE = 6;
const RATING_FILTERS = ['all', 5, 4, 3, 2, 1] as const;
type RatingFilter = (typeof RATING_FILTERS)[number];
type SortKey = 'newest' | 'highest' | 'oldest';

const SORT_OPTIONS = [
  { value: 'newest', label: 'Terbaru' },
  { value: 'highest', label: 'Rating tertinggi' },
  { value: 'oldest', label: 'Terlama' },
];

const ratingFilterLabels: Record<RatingFilter, string> = {
  all: 'Semua',
  5: '5 bintang',
  4: '4 bintang',
  3: '3 bintang',
  2: '2 bintang',
  1: '1 bintang',
};

function StarRow({ rating }: { rating: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5 text-amber-500"
      aria-label={`${rating} dari 5 bintang`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden="true"
          className={`size-3.5 ${
            star <= rating ? 'fill-current' : 'text-neutral-300 dark:text-neutral-700'
          }`}
        />
      ))}
    </span>
  );
}

function timestamp(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function ReviewsPage() {
  const { bootstrap, navigate } = useApp();
  const { reviews, settings } = bootstrap;
  const [rating, setRating] = useState<RatingFilter>('all');
  const [sort, setSort] = useState<SortKey>('newest');
  const [page, setPage] = useState(1);

  const stats = useMemo(() => {
    const distribution = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: reviews.filter((review) => review.rating === star).length,
    }));
    const average = reviews.length
      ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
      : 0;
    return { distribution, average, total: reviews.length };
  }, [reviews]);

  const filtered = useMemo(() => {
    const base =
      rating === 'all' ? reviews : reviews.filter((review) => review.rating === rating);
    const ordered = base.map((review, index) => ({ review, index }));
    ordered.sort((a, b) => {
      if (sort === 'highest') {
        return (
          b.review.rating - a.review.rating ||
          timestamp(b.review.created_at) - timestamp(a.review.created_at) ||
          a.index - b.index
        );
      }
      if (sort === 'oldest') {
        return (
          timestamp(a.review.created_at) - timestamp(b.review.created_at) ||
          a.index - b.index
        );
      }
      return (
        timestamp(b.review.created_at) - timestamp(a.review.created_at) ||
        a.index - b.index
      );
    });
    return ordered.map((entry) => entry.review);
  }, [reviews, rating, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const visible = filtered.slice(startIndex, startIndex + PAGE_SIZE);

  const pageNumbers = useMemo(() => {
    const max = Math.min(totalPages, 5);
    const start = Math.max(1, Math.min(safePage - 2, totalPages - max + 1));
    return Array.from({ length: max }, (_, index) => start + index);
  }, [safePage, totalPages]);

  const pickRating = (next: RatingFilter) => {
    setRating(next);
    setPage(1);
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        <GeistSection>
          <div className="px-6 py-10 sm:px-10 sm:py-12">
            <p className="font-mono text-xs text-[var(--text-muted)]">Ulasan Klien Terverifikasi</p>
            <h1 className="mt-2 max-w-2xl font-display text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
              Cerita dari klien yang sudah mencetak.
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Semua ulasan di halaman ini berasal dari pesanan yang sudah selesai dan telah
              diperiksa admin. Rating, profesi, dan pengalaman ditampilkan apa adanya.
            </p>
          </div>
        </GeistSection>

        {reviews.length === 0 ? (
          <GeistSection subtle>
            <div className="p-6 sm:p-10">
              <EmptyState
                title="Belum ada ulasan terverifikasi"
                description="Jadi klien pertama yang membagikan pengalaman setelah pesanan selesai. Ulasan akan tampil setelah diperiksa admin."
                actionLabel="Buka halaman lacak"
                onAction={() => navigate('/lacak')}
              />
            </div>
          </GeistSection>
        ) : (
          <>
            <GeistSection subtle>
              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="border-b border-[var(--border)] p-6 sm:p-10 lg:col-span-4 lg:border-b-0 lg:border-r">
                  <p className="font-mono text-xs text-[var(--text-muted)]">Rata-rata rating</p>
                  <p className="mt-1 font-display text-5xl font-semibold tracking-[-0.03em]">
                    {stats.average.toFixed(1)}
                  </p>
                  <div className="mt-2">
                    <StarRow rating={Math.round(stats.average)} />
                  </div>
                  <p className="mt-2 text-xs text-[var(--text-secondary)]">
                    Dari {stats.total} ulasan terverifikasi
                  </p>
                </div>

                <div className="p-6 sm:p-10 lg:col-span-8">
                  <p className="font-mono text-xs text-[var(--text-muted)]">Sebaran rating</p>
                  <div className="mt-3 space-y-1.5">
                    {stats.distribution.map(({ star, count }) => {
                      const percent = stats.total ? (count / stats.total) * 100 : 0;
                      return (
                        <button
                          key={star}
                          type="button"
                          onClick={() => pickRating(star as RatingFilter)}
                          aria-pressed={rating === star}
                          aria-label={`Filter ${star} bintang (${count} ulasan)`}
                          className={`comfort-target flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer hover:bg-[var(--surface-hover)] ${
                            rating === star ? 'bg-[var(--surface-hover)]' : ''
                          }`}
                        >
                          <span className="w-3 font-mono text-xs text-[var(--text-secondary)]">
                            {star}
                          </span>
                          <Star aria-hidden="true" className="size-3.5 fill-amber-500 text-amber-500" />
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--border)]">
                            <span
                              aria-hidden="true"
                              className="block h-full rounded-full bg-amber-500"
                              style={{ width: `${percent}%` }}
                            />
                          </span>
                          <span className="w-8 text-right font-mono text-xs text-[var(--text-muted)]">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </GeistSection>

            <GeistSection>
              <div className="p-6 sm:p-10 space-y-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter rating ulasan">
                    {RATING_FILTERS.map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => pickRating(value)}
                        aria-pressed={rating === value}
                        className={`comfort-target inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          rating === value
                            ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
                            : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        {ratingFilterLabels[value]}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-[var(--text-muted)]">Urutkan</span>
                    <Select
                      value={sort}
                      onChange={(e) => {
                        setSort(e.target.value as SortKey);
                        setPage(1);
                      }}
                      options={SORT_OPTIONS}
                      aria-label="Urutkan ulasan"
                      size="sm"
                      className="w-44"
                    />
                  </div>
                </div>

                {filtered.length === 0 ? (
                  <EmptyState
                    title="Tidak ada ulasan di filter ini"
                    description={`Belum ada ulasan ${rating === 'all' ? '' : `${rating} bintang `}yang lolos moderasi. Coba pilih filter lain.`}
                    actionLabel="Tampilkan semua ulasan"
                    onAction={() => pickRating('all')}
                  />
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {visible.map((review) => (
                        <article
                          key={review.id}
                          className="flex flex-col rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <StarRow rating={review.rating} />
                            {review.order_code && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
                                <ShieldCheck aria-hidden="true" className="size-3" />
                                <span>Terverifikasi</span>
                              </span>
                            )}
                          </div>
                          <blockquote className="flex-1 text-sm leading-relaxed text-[var(--text-primary)]">
                            “{review.comment}”
                          </blockquote>
                          <StudioReply reply={review.reply} repliedAt={review.replied_at} />
                          <div className="border-t border-[var(--border)] pt-3">
                            <p className="text-sm font-medium text-[var(--text-primary)]">
                              {review.name}
                            </p>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {review.role} · {tanggal(review.created_at)}
                            </p>
                          </div>
                        </article>
                      ))}
                    </div>

                    <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <p className="font-mono text-xs text-[var(--text-muted)]">
                        Menampilkan {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, filtered.length)} dari{' '}
                        {filtered.length} ulasan
                      </p>

                      <div className="flex items-center gap-1.5" aria-label="Navigasi halaman ulasan">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setPage(Math.max(1, safePage - 1))}
                          disabled={safePage === 1}
                          aria-label="Halaman sebelumnya"
                        >
                          <ChevronLeft aria-hidden="true" className="size-3.5" />
                        </Button>

                        {pageNumbers.map((number) => (
                          <button
                            key={number}
                            type="button"
                            onClick={() => setPage(number)}
                            aria-current={number === safePage ? 'page' : undefined}
                            aria-label={`Halaman ${number}`}
                            className={`comfort-target inline-flex size-9 items-center justify-center rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                              number === safePage
                                ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
                                : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                            }`}
                          >
                            {number}
                          </button>
                        ))}

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setPage(Math.min(totalPages, safePage + 1))}
                          disabled={safePage === totalPages}
                          aria-label="Halaman berikutnya"
                        >
                          <ChevronRight aria-hidden="true" className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </GeistSection>

            <GeistSection subtle noBorderBottom>
              <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 sm:items-center sm:p-10">
                <div className="flex items-start gap-3">
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]">
                    <MessageSquareQuote aria-hidden="true" className="size-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-base font-semibold">
                      Sudah selesai mencetak bersama kami?
                    </h2>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Buka halaman lacak, masukkan kode pesanan, lalu bagikan pengalamanmu di sana.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <a
                    href={waHref(settings.waNumber, 'Halo in.torma, saya ingin berbagi pengalaman.')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="comfort-target inline-flex items-center gap-2 rounded-md border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                  >
                    <span>WhatsApp</span>
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                  </a>
                  <AppLink
                    href="/lacak"
                    className="comfort-target inline-flex items-center gap-2 rounded-md bg-neutral-950 dark:bg-white px-4 py-2 text-xs font-medium text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
                  >
                    <span>Tulis Ulasan</span>
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </AppLink>
                </div>
              </div>
            </GeistSection>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
