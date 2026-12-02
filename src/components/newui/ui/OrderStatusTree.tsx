import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  GitBranch,
  Layers,
  PenTool,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { jam, rupiah } from '../../../lib/newui/format';
import { MOTION_EASE, setupMotion } from '../../../lib/newui/motion';
import type { Order } from '../../../lib/newui/types';

type NodeState = 'done' | 'active' | 'pending' | 'cancelled';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function stateBorderCls(state: NodeState): string {
  switch (state) {
    case 'done':
      return 'border-emerald-500/40 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]';
    case 'active':
      return 'border-[#0070f3] bg-[#0070f3]/[0.07] dark:bg-[#0070f3]/[0.12]';
    case 'cancelled':
      return 'border-red-500/40 bg-red-500/[0.06]';
    default:
      return 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 opacity-65';
  }
}

function stateBadgeCls(state: NodeState): string {
  switch (state) {
    case 'done':
      return 'text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10';
    case 'active':
      return 'text-[#0070f3] dark:text-[#38bdf8] border-[#0070f3]/35 bg-[#0070f3]/12';
    case 'cancelled':
      return 'text-red-600 dark:text-red-400 border-red-500/30 bg-red-500/10';
    default:
      return 'text-zinc-500 border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900';
  }
}

function stateLabel(state: NodeState): string {
  switch (state) {
    case 'done':
      return 'Selesai';
    case 'active':
      return 'Aktif';
    case 'cancelled':
      return 'Batal';
    default:
      return 'Berikutnya';
  }
}

function TreeNode({
  code,
  title,
  meta,
  state,
  icon,
}: {
  code: string;
  title: string;
  meta: string;
  state: NodeState;
  icon: React.ReactNode;
}) {
  return (
    <div
      data-tree-node
      className={`intorma-frame relative border p-3.5 transition-colors ${stateBorderCls(state)}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className={`intorma-pill inline-flex size-7 shrink-0 items-center justify-center border ${stateBadgeCls(state)}`}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <p className="font-mono text-2xs text-zinc-500">{code}</p>
            <p className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
              {title}
            </p>
          </div>
        </div>
        <span
          className={`font-mono text-2xs font-medium shrink-0 ${
            state === 'done'
              ? 'text-emerald-600 dark:text-emerald-400'
              : state === 'active'
                ? 'text-[#0070f3] dark:text-sky-400'
                : state === 'cancelled'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-zinc-500'
          }`}
        >
          {stateLabel(state)}
        </span>
      </div>
      <p className="mt-2 font-mono text-2xs text-zinc-500 dark:text-zinc-400 truncate">
        {meta}
      </p>
    </div>
  );
}

/**
 * Branching Order Status Tree (Produksi + Pembayaran) dengan official icon mark & GSAP stagger reveal.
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
      { opacity: 0, y: 10 },
      {
        opacity: 1,
        y: 0,
        duration: 0.34,
        stagger: 0.045,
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
  const payLunasState: NodeState = isCancelled
    ? 'cancelled'
    : order.paid
      ? 'done'
      : 'pending';

  return (
    <div
      ref={treeRef}
      data-testid="order-status-tree"
      className="mt-6 border-t border-zinc-200 dark:border-zinc-800 pt-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitBranch aria-hidden="true" className="size-4 text-[#0070f3]" />
          <span className="font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Pohon Alur Pesanan Â· 2 Cabang Aktif
          </span>
        </div>
        <span className="font-mono text-2xs text-zinc-500">
          {order.code}
        </span>
      </div>

      {/* Root Node with Official App Icon */}
      <div className="mx-auto max-w-md">
        <div
          data-tree-node
          className="intorma-frame border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/70 px-4 py-3 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icon.svg"
              alt="in.torma"
              className="intorma-pill size-8 shrink-0 object-cover border border-zinc-200 dark:border-zinc-700"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                Pesanan Terdaftar Â· {order.service_label}
              </p>
              <p className="font-mono text-2xs text-zinc-500">
                Masuk {jam(order.created_at)}
              </p>
            </div>
          </div>
          <span className="font-mono text-2xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
            Aktif
          </span>
        </div>
      </div>

      {/* Orthogonal Split Connector */}
      <div aria-hidden="true" className="mx-auto flex flex-col items-center">
        <div className="h-5 w-px bg-zinc-300 dark:bg-zinc-700" />
        <div className="hidden lg:block h-px w-1/2 bg-zinc-300 dark:bg-zinc-700" />
        <div className="hidden lg:grid lg:grid-cols-2 lg:w-full">
          <div className="flex justify-center">
            <div className="h-4 w-px bg-zinc-300 dark:bg-zinc-700" />
          </div>
          <div className="flex justify-center">
            <div className="h-4 w-px bg-zinc-300 dark:bg-zinc-700" />
          </div>
        </div>
      </div>

      {/* Dual Branch Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Branch A: Jalur Produksi */}
        <div className="intorma-card border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/60 p-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <Layers aria-hidden="true" className="size-3.5 text-[#0070f3]" />
              <span className="font-mono text-2xs font-semibold text-zinc-700 dark:text-zinc-300">
                Cabang 01 Â· Jalur Produksi
              </span>
            </div>
            <span className="font-mono text-2xs text-zinc-500">
              {isCancelled ? 'Dihentikan' : `Tahap ${Math.max(1, prodRank + 1)}/4`}
            </span>
          </div>

          <div className="relative mt-4 pl-5 space-y-2.5">
            <div
              aria-hidden="true"
              className="absolute left-1.5 top-2 bottom-4 w-px bg-zinc-300 dark:bg-zinc-800"
            />

            <div className="relative">
              <span
                aria-hidden="true"
                className="absolute -left-5 top-5 h-px w-5 bg-zinc-300 dark:bg-zinc-700"
              />
              <TreeNode
                code="01 Â· Antrian"
                title="Menunggu & Cek Brief"
                meta="Validasi ukuran, file, dan jadwal"
                state={menungguState}
                icon={<Clock className="size-3.5" />}
              />
            </div>

            <div className="relative">
              <span
                aria-hidden="true"
                className="absolute -left-5 top-5 h-px w-5 bg-zinc-300 dark:bg-zinc-700"
              />
              <TreeNode
                code="02 Â· Eksekusi"
                title="Dikerjakan Studio"
                meta="Desain / cetak sedang diproses tim"
                state={dikerjakanState}
                icon={<PenTool className="size-3.5" />}
              />
            </div>

            <div className="relative pl-5 border-l border-dashed border-zinc-300 dark:border-zinc-700 ml-2 space-y-2">
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-5 top-5 h-px w-5 border-t border-dashed border-zinc-300 dark:border-zinc-700"
                />
                <TreeNode
                  code="03 Â· Cabang Revisi"
                  title="Revisi / Penyesuaian"
                  meta={
                    order.status === 'revisi'
                      ? 'Penyesuaian detail sedang dikerjakan'
                      : order.status === 'selesai'
                        ? 'Finalisasi / QC lolos'
                        : 'Opsional sebelum finalisasi'
                  }
                  state={revisiState}
                  icon={<RotateCcw className="size-3.5" />}
                />
              </div>
            </div>

            <div className="relative">
              <span
                aria-hidden="true"
                className="absolute -left-5 top-5 h-px w-5 bg-zinc-300 dark:bg-zinc-700"
              />
              {isCancelled ? (
                <TreeNode
                  code="Dihentikan"
                  title="Pesanan Dibatalkan"
                  meta="Hubungi WhatsApp studio untuk info lanjut"
                  state="cancelled"
                  icon={<XCircle className="size-3.5" />}
                />
              ) : (
                <TreeNode
                  code="04 Â· Final"
                  title="Selesai & Serah Terima"
                  meta="File final siap / barang siap kirim"
                  state={selesaiState}
                  icon={<CheckCircle2 className="size-3.5" />}
                />
              )}
            </div>
          </div>
        </div>

        {/* Branch B: Jalur Pembayaran */}
        <div className="intorma-card border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/60 p-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <CreditCard aria-hidden="true" className="size-3.5 text-[#0070f3]" />
              <span className="font-mono text-2xs font-semibold text-zinc-700 dark:text-zinc-300">
                Cabang 02 Â· Jalur Pembayaran
              </span>
            </div>
            <span className="font-mono text-2xs text-zinc-500">
              {order.paid
                ? 'Lunas'
                : order.payment_status === 'pending_review'
                  ? 'Cek Bukti'
                  : 'Menunggu'}
            </span>
          </div>

          <div className="relative mt-4 pl-5 space-y-2.5">
            <div
              aria-hidden="true"
              className="absolute left-1.5 top-2 bottom-4 w-px bg-zinc-300 dark:bg-zinc-800"
            />

            <div className="relative">
              <span
                aria-hidden="true"
                className="absolute -left-5 top-5 h-px w-5 bg-zinc-300 dark:bg-zinc-700"
              />
              <TreeNode
                code="01 Â· Tagihan"
                title="Tagihan & Nota Diterbitkan"
                meta={
                  order.price != null
                    ? `Total ${rupiah(order.price)}`
                    : 'Menunggu konfirmasi nominal'
                }
                state={payTagihanState}
                icon={<FileCheck2 className="size-3.5" />}
              />
            </div>

            <div className="relative">
              <span
                aria-hidden="true"
                className="absolute -left-5 top-5 h-px w-5 bg-zinc-300 dark:bg-zinc-700"
              />
              <TreeNode
                code="02 Â· Konfirmasi"
                title="Pengecekan Bukti Transfer"
                meta={
                  order.payment_proof_note
                    ? order.payment_proof_note
                    : 'Kirim bukti transfer di panel kanan'
                }
                state={payCekState}
                icon={<CreditCard className="size-3.5" />}
              />
            </div>

            <div className="relative">
              <span
                aria-hidden="true"
                className="absolute -left-5 top-5 h-px w-5 bg-zinc-300 dark:bg-zinc-700"
              />
              <TreeNode
                code="03 Â· Validasi Studio"
                title="Pembayaran Lunas Terverifikasi"
                meta={
                  order.paid
                    ? 'Nota resmi LUNAS siap diunduh'
                    : order.payment_status === 'rejected'
                      ? 'Konfirmasi ditolak â€” silakan kirim ulang'
                      : 'Diverifikasi setelah transfer masuk'
                }
                state={payLunasState}
                icon={<ShieldCheck className="size-3.5" />}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

