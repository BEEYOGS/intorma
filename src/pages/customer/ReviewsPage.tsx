import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  MessageSquareQuote,
  ShieldCheck,
  Star,
} from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { Select } from '../../components/ui/Input';
import { StudioReply } from '../../components/ui/StudioReply';
import { tanggal, waHref } from '../../lib/format';
import { isiBintang } from '../../lib/star-rating';
import { computeReviewInsights } from '../../lib/review-insights';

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

/**
 * Bintang rating kuning Geist dengan dukungan SETENGAH bintang.
 * 4,5 = 4 penuh + 1 setengah; setengah = bintang terisi yang dipotong 50%.
 */
function StarRow({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' }) {
  const isi = isiBintang(rating);
  const ukuran = size === 'md' ? 'size-4' : 'size-3.5';
  return (
    <span
      role="img"
      className="inline-flex items-center gap-0.5 text-[var(--text-primary)]"
      aria-label={rating + ' dari 5 bintang'}
    >
      {isi.map((level, index) => (
        <span key={index} aria-hidden="true" className="relative inline-flex shrink-0">
          <Star
            className={
              ukuran + (level > 0 ? ' text-[var(--star)]' : ' text-[var(--border-strong)]')
            }
          />
          {level > 0 && (
            <span
              className="absolute inset-y-0 left-0 overflow-hidden"
              style={{ width: level === 0.5 ? '50%' : '100%' }}
            >
              <Star
                className={
                  ukuran +
                  ' [&_path]:fill-current text-[var(--star)] '
                }
              />
            </span>
          )}
        </span>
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
    const insights = computeReviewInsights(reviews.map((review) => review.rating));
    const distribution = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: insights.counts[star as 1 | 2 | 3 | 4 | 5],
    }));
    return {
      distribution,
      average: insights.average,
      total: insights.total,
      satisfactionPercent: insights.satisfactionPercent,
    };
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
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        <section className="border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <div className="shell py-6 md:py-7">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--v2-text-faint)]">
              <AppLink href="/" className="hover:text-[var(--v2-text-base)]">
                Beranda
              </AppLink>
              <span aria-hidden="true">/</span>
              <span className="text-[var(--v2-text-muted)]">Ulasan</span>
            </nav>
            <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[1.75rem]">
              Ulasan klien terverifikasi
            </h1>
            <p className="mt-1 max-w-2xl text-[13px] leading-5 text-[var(--v2-text-muted)]">
              Seluruh ulasan berasal dari pesanan selesai yang telah diperiksa admin.
            </p>
          </div>
        </section>

        {reviews.length === 0 ? (
          <section className="bg-[var(--bg-subtle)]">
            <div className="shell py-8 md:py-10">
              <div className="card flex flex-col items-center px-6 py-16 text-center">
                <span className="inline-flex size-12 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-secondary)]">
                  <MessageSquareQuote aria-hidden="true" className="size-5" />
                </span>
                <h2 className="mt-5 font-display text-xl font-semibold tracking-[-0.02em]">
                  Belum ada ulasan terverifikasi.
                </h2>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
                  Jadi klien pertama yang membagikan pengalaman setelah pesanan selesai. Ulasan
                  akan tampil setelah diperiksa admin.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/lacak')}
                  className="btn btn-primary btn-sm mt-6"
                >
                  <span>Buka halaman lacak</span>
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            </div>
          </section>
        ) : (
          <>
            <section className="bg-[var(--bg-subtle)]">
              <div className="shell py-8 md:py-12">
                <div className="grid gap-8 lg:grid-cols-12">
                  <aside className="space-y-4 lg:col-span-4">
                    <div className="card p-5 md:p-6">
                      <p className="eyebrow">Rata-rata rating</p>
                      <div className="mt-3 flex items-end gap-3">
                        <p className="font-mono text-4xl font-semibold tabular-nums tracking-[-0.03em] text-[var(--v2-text-base)]">
                          {stats.average.toFixed(1)}
                        </p>
                        <div className="pb-1.5">
                          <StarRow rating={stats.average} size="md" />
                          <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">
                            {stats.total} ulasan · {stats.satisfactionPercent}% puas
                          </p>
                        </div>
                      </div>

                      <div className="mt-6 space-y-1.5">
                        {stats.distribution.map(({ star, count }) => {
                          const percent = stats.total ? (count / stats.total) * 100 : 0;
                          return (
                            <button
                              key={star}
                              type="button"
                              onClick={() => pickRating(star as RatingFilter)}
                              aria-pressed={rating === star}
                              aria-label={'Filter ' + star + ' bintang (' + count + ' ulasan)'}
                              className="comfort-target flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-[var(--surface-hover)]"
                            >
                              <span className="w-3 font-mono text-[11px] text-[var(--text-secondary)]">
                                {star}
                              </span>
                              <Star
                                aria-hidden="true"
                                className="size-3 [&_path]:fill-current text-[var(--star)]"
                              />
                              <span className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--v2-bg-layer-03)]">
                                <span
                                  aria-hidden="true"
                                  className="block h-full rounded-full bg-[var(--star)]"
                                  style={{ width: percent + '%' }}
                                />
                              </span>
                              <span className="w-6 text-right font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                                {count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="card p-5 md:p-6">
                      <p className="eyebrow">Sudah selesai mencetak?</p>
                      <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                        Buka halaman lacak, masukkan kode pesanan, lalu bagikan pengalamanmu.
                      </p>
                      <div className="mt-4 space-y-2">
                        <AppLink href="/lacak" className="btn btn-primary btn-sm w-full">
                          <span>Tulis ulasan</span>
                          <ArrowRight aria-hidden="true" className="size-3.5" />
                        </AppLink>
                        <a
                          href={waHref(settings.waNumber, 'Halo in.torma, saya ingin berbagi pengalaman.')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline btn-sm w-full"
                        >
                          <span>WhatsApp studio</span>
                          <ArrowUpRight aria-hidden="true" className="size-3.5" />
                        </a>
                      </div>
                    </div>
                  </aside>

                  <div className="min-w-0 lg:col-span-8">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div
                        className="-mx-1 flex min-w-0 flex-wrap items-center gap-2 px-1 pb-1"
                        role="group"
                        aria-label="Filter rating ulasan"
                      >
                        {RATING_FILTERS.map((value) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => pickRating(value)}
                            aria-pressed={rating === value}
                            data-active={rating === value}
                            className="chip comfort-target"
                          >
                            {ratingFilterLabels[value]}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                          Urutkan
                        </span>
                        <Select
                          value={sort}
                          onChange={(e) => {
                            setSort(e.target.value as SortKey);
                            setPage(1);
                          }}
                          options={SORT_OPTIONS}
                          aria-label="Urutkan ulasan"
                          size="sm"
                          className="w-40"
                        />
                      </div>
                    </div>

                    {filtered.length === 0 ? (
                      <div className="card mt-5 p-8 text-center">
                        <p className="font-display text-lg font-semibold">
                          Tidak ada ulasan di filter ini.
                        </p>
                        <p className="mt-2 text-sm text-[var(--text-secondary)]">
                          Belum ada ulasan {rating === 'all' ? '' : rating + ' bintang '}yang lolos
                          moderasi. Coba pilih filter lain.
                        </p>
                        <button
                          type="button"
                          onClick={() => pickRating('all')}
                          className="btn btn-outline btn-sm mt-5"
                        >
                          Tampilkan semua ulasan
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                          {visible.map((review) => (
                            <article
                              key={review.id}
                              className="card flex flex-col p-5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <StarRow rating={review.rating} />
                                {review.order_code && (
                                  <span className="inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--v2-success-fg)]">
                                    <ShieldCheck aria-hidden="true" className="size-3" />
                                    <span>Terverifikasi</span>
                                  </span>
                                )}
                              </div>
                              <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-[var(--text-primary)]">
                                “{review.comment}”
                              </blockquote>
                              <StudioReply reply={review.reply} repliedAt={review.replied_at} />
                              <div className="mt-4 border-t border-[var(--border)] pt-3">
                                <p className="text-sm font-medium text-[var(--text-primary)]">
                                  {review.name}
                                </p>
                                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                  {review.role} · {tanggal(review.created_at)}
                                </p>
                              </div>
                            </article>
                          ))}
                        </div>

                        <div className="mt-6 flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                          <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                            Menampilkan {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, filtered.length)} dari{' '}
                            {filtered.length} ulasan
                          </p>

                          <div
                            role="group"
                            className="flex items-center gap-1.5"
                            aria-label="Navigasi halaman ulasan"
                          >
                            <button
                              type="button"
                              onClick={() => setPage(Math.max(1, safePage - 1))}
                              disabled={safePage === 1}
                              aria-label="Halaman sebelumnya"
                              className="btn btn-outline btn-sm size-9 px-0"
                            >
                              <ChevronLeft aria-hidden="true" className="size-3.5" />
                            </button>

                            {pageNumbers.map((number) => (
                              <button
                                key={number}
                                type="button"
                                onClick={() => setPage(number)}
                                aria-current={number === safePage ? 'page' : undefined}
                                aria-label={'Halaman ' + number}
                                data-active={number === safePage}
                                className="chip comfort-target size-9 justify-center px-0 font-mono tabular-nums"
                              >
                                {number}
                              </button>
                            ))}

                            <button
                              type="button"
                              onClick={() => setPage(Math.min(totalPages, safePage + 1))}
                              disabled={safePage === totalPages}
                              aria-label="Halaman berikutnya"
                              className="btn btn-outline btn-sm size-9 px-0"
                            >
                              <ChevronRight aria-hidden="true" className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
