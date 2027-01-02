import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import {
  Banknote,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Hammer,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Wallet,
  Workflow,
  XCircle,
} from './d2-icons';
import { jam, rupiah } from '../../lib/format';
import { MOTION_EASE, setupMotion } from '../../lib/motion';
import type { Order } from '../../lib/types';

type NodeState = 'done' | 'active' | 'pending' | 'cancelled';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const TOTAL_STEPS = 7;

function markerCls(state: NodeState): string {
  switch (state) {
    case 'done':
      return 'border-[var(--v2-success-border)] bg-[var(--v2-success-fg)] text-[var(--v2-text-inverse)]';
    case 'active':
      return 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-base)] text-[var(--v2-text-accent)]';
    case 'cancelled':
      return 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-fg)] text-[var(--v2-text-inverse)]';
    default:
      return 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)]';
  }
}

function stateTextCls(state: NodeState): string {
  switch (state) {
    case 'done':
      return 'text-[var(--v2-success-fg)]';
    case 'active':
      return 'text-[var(--v2-text-accent)] ';
    case 'cancelled':
      return 'text-[var(--v2-danger-fg)]';
    default:
      return 'text-[var(--v2-text-muted)]';
  }
}

function stateLabel(state: NodeState): string {
  switch (state) {
    case 'done':
      return 'Selesai';
    case 'active':
      return 'Sedang berjalan';
    case 'cancelled':
      return 'Batal';
    default:
      return 'Menunggu';
  }
}

function Step({
  code,
  title,
  meta,
  state,
  icon,
  isLast = false,
}: {
  code: string;
  title: string;
  meta: string;
  state: NodeState;
  icon: React.ReactNode;
  isLast?: boolean;
}) {
  return (
    <li data-tree-node className="relative pb-5 pl-12 last:pb-0">
      {!isLast && (
        <span
          aria-hidden="true"
          className={`absolute left-[15px] top-8 bottom-0 w-0.5 rounded-full ${
            state === 'done' ? 'bg-[var(--v2-success-fg)]' : 'bg-[var(--v2-border-base)]'
          }`}
        />
      )}
      <span
        aria-hidden="true"
        className={`absolute left-0 top-0 inline-flex size-8 items-center justify-center rounded-full border-2 ${markerCls(state)}`}
      >
        {state === 'active' && (
          <span className="absolute inset-0 rounded-full border-2 border-[var(--v2-success-border)] opacity-40 motion-safe:animate-ping" />
        )}
        {state === 'done' ? (
          <CheckCircle2 className="size-4" />
        ) : state === 'cancelled' ? (
          <XCircle className="size-4" />
        ) : (
          icon
        )}
      </span>
      <div
        className={`rounded-lg border p-3 transition-colors ${
          state === 'active'
            ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)]'
            : state === 'cancelled'
              ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-fg)]/[0.05]'
              : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">{code}</p>
            <p
              className={`truncate text-xs font-semibold sm:text-sm ${
                state === 'pending' ? 'text-[var(--v2-text-muted)]' : 'text-[var(--v2-text-base)]'
              }`}
            >
              {title}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full bg-[var(--v2-bg-deep)] px-2 py-0.5 font-mono text-[10px] font-medium ${stateTextCls(state)}`}
          >
            {stateLabel(state)}
          </span>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">{meta}</p>
      </div>
    </li>
  );
}

function Branch({
  icon,
  title,
  summary,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  summary: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-[var(--v2-bg-base)] p-4 sm:p-5">
      <header className="mb-4 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-accent)] ">
            {icon}
          </span>
          <span className="truncate text-xs font-semibold text-[var(--v2-text-base)]">{title}</span>
        </div>
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)]">{summary}</span>
      </header>
      <ol className="m-0 list-none p-0">{children}</ol>
    </section>
  );
}

/**
 * Timeline pesanan bercabang: jalur produksi dan jalur pembayaran.
 * Animasi masuk bertahap via GSAP; dinonaktifkan jika pengguna memilih reduced motion.
 */
export function OrderStatusTree({ order }: { order: Order }) {
  const treeRef = useRef<HTMLDivElement>(null);

  useIsoLayoutEffect(() => {
    const el = treeRef.current;
    if (!el) return;
    setupMotion();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const nodes = Array.from(el.querySelectorAll<HTMLElement>('[data-tree-node]'));
    if (!nodes.length) return;

    const tween = gsap.fromTo(
      nodes,
      { opacity: 0, y: 8 },
      {
        opacity: 1,
        y: 0,
        duration: 0.34,
        stagger: 0.05,
        ease: MOTION_EASE,
        clearProps: 'opacity,transform',
      },
    );

    return () => {
      tween.kill();
    };
  }, [order.code, order.status, order.paid, order.payment_status]);

  const isCancelled = order.status === 'batal';
  const prodRank =
    order.status === 'menunggu'
      ? 0
      : order.status === 'dikerjakan'
        ? 1
        : order.status === 'revisi'
          ? 2
          : order.status === 'selesai'
            ? 3
            : -1;

  const menungguState: NodeState = isCancelled ? 'done' : prodRank > 0 ? 'done' : 'active';
  const dikerjakanState: NodeState = isCancelled
    ? 'cancelled'
    : prodRank > 1
      ? 'done'
      : prodRank === 1
        ? 'active'
        : 'pending';
  const revisiState: NodeState = isCancelled
    ? 'pending'
    : order.status === 'revisi'
      ? 'active'
      : order.status === 'selesai'
        ? 'done'
        : 'pending';
  const selesaiState: NodeState = isCancelled
    ? 'cancelled'
    : order.status === 'selesai'
      ? 'done'
      : 'pending';

  const payTagihanState: NodeState = isCancelled ? 'cancelled' : 'done';
  const payCekState: NodeState = isCancelled
    ? 'cancelled'
    : order.paid
      ? 'done'
      : order.payment_status === 'pending_review'
        ? 'active'
        : 'pending';
  const payLunasState: NodeState = isCancelled ? 'cancelled' : order.paid ? 'done' : 'pending';

  const allStates = [
    menungguState,
    dikerjakanState,
    revisiState,
    selesaiState,
    payTagihanState,
    payCekState,
    payLunasState,
  ];
  const doneCount = allStates.filter((s) => s === 'done').length;
  const progressPct = isCancelled ? 0 : Math.round((doneCount / TOTAL_STEPS) * 100);

  return (
    <div ref={treeRef} data-testid="order-status-tree" className="mt-6 border-t border-[var(--v2-border-base)] pt-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--v2-text-base)]">
            <Workflow aria-hidden="true" className="size-4 text-[var(--v2-text-accent)]" />
            Alur Pesanan
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">Produksi dan pembayaran berjalan bersamaan</p>
        </div>
        <div className="flex items-center gap-3">
          <div
            role="progressbar"
            aria-label="Progres pesanan"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={isCancelled ? 0 : progressPct}
            className="h-1.5 w-28 overflow-hidden rounded-full bg-[var(--v2-bg-deep)]"
          >
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${isCancelled ? 'bg-[var(--v2-danger-fg)]' : 'bg-[var(--v2-success-fg)]'}`}
              style={{ width: `${isCancelled ? 100 : progressPct}%` }}
            />
          </div>
          <span className="font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)]">
            {isCancelled ? 'Dibatalkan' : `${doneCount}/${TOTAL_STEPS} tahap`}
          </span>
        </div>
      </div>

      <div data-tree-node className="flex items-center gap-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-4 py-3">
        <img src="/icon.svg" alt="in.torma" className="size-9 shrink-0 rounded-md border border-[var(--v2-border-base)] object-cover" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-[var(--v2-text-base)]">
            Pesanan terdaftar · {order.service_label}
          </p>
          <p className="font-mono text-[11px] text-[var(--v2-text-muted)]">Masuk {jam(order.created_at)}</p>
        </div>
        <span className="shrink-0 rounded-full border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-success-fg)]">
          Diterima
        </span>
      </div>

      <div className="mx-auto my-2 h-5 w-px bg-[var(--v2-border-strong)]" aria-hidden="true" />

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-border-base)] lg:grid-cols-2">
        <Branch
          icon={<Hammer className="size-3.5" />}
          title="Jalur Produksi"
          summary={isCancelled ? 'Dihentikan' : `Tahap ${Math.max(1, prodRank + 1)}/4`}
        >
          <Step
            code="01 · Antrian"
            title="Menunggu & cek brief"
            meta="Validasi ukuran, file, dan jadwal pengerjaan."
            state={menungguState}
            icon={<Clock className="size-4" />}
          />
          <Step
            code="02 · Eksekusi"
            title="Dikerjakan studio"
            meta="Desain atau cetak sedang diproses tim kami."
            state={dikerjakanState}
            icon={<Hammer className="size-4" />}
          />
          <Step
            code="03 · Revisi"
            title="Revisi & penyesuaian"
            meta={
              order.status === 'revisi'
                ? 'Penyesuaian detail sedang dikerjakan.'
                : order.status === 'selesai'
                  ? 'Revisi selesai, finalisasi lolos QC.'
                  : 'Opsional, sebelum finalisasi.'
            }
            state={revisiState}
            icon={<RotateCcw className="size-4" />}
          />
          {isCancelled ? (
            <Step
              isLast
              code="Dihentikan"
              title="Pesanan dibatalkan"
              meta="Hubungi WhatsApp studio untuk info lanjut."
              state="cancelled"
              icon={<XCircle className="size-4" />}
            />
          ) : (
            <Step
              isLast
              code="04 · Final"
              title="Selesai & serah terima"
              meta="File final siap diunduh atau barang siap dikirim."
              state={selesaiState}
              icon={<BadgeCheck className="size-4" />}
            />
          )}
        </Branch>

        <Branch
          icon={<Wallet className="size-3.5" />}
          title="Jalur Pembayaran"
          summary={order.paid ? 'Lunas' : order.payment_status === 'pending_review' ? 'Cek bukti' : 'Menunggu'}
        >
          <Step
            code="01 · Tagihan"
            title="Tagihan & nota diterbitkan"
            meta={order.price != null ? `Total ${rupiah(order.price)}` : 'Menunggu konfirmasi nominal.'}
            state={payTagihanState}
            icon={<Receipt className="size-4" />}
          />
          <Step
            code="02 · Konfirmasi"
            title="Pengecekan bukti transfer"
            meta={order.payment_proof_note ? order.payment_proof_note : 'Kirim bukti transfer di panel lacak.'}
            state={payCekState}
            icon={<Banknote className="size-4" />}
          />
          <Step
            isLast
            code="03 · Validasi"
            title="Pembayaran lunas terverifikasi"
            meta={
              order.paid
                ? 'Nota resmi LUNAS siap diunduh.'
                : order.payment_status === 'rejected'
                  ? 'Konfirmasi ditolak, silakan kirim ulang.'
                  : 'Diverifikasi setelah transfer masuk.'
            }
            state={payLunasState}
            icon={<ShieldCheck className="size-4" />}
          />
        </Branch>
      </div>
    </div>
  );
}
