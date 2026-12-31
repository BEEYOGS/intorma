import React from 'react';
import { MessageSquare } from './d2-icons';
import { tanggal } from '../../lib/format';

/** Balasan resmi studio yang tampil di bawah ulasan pelanggan. */
export function StudioReply({ reply, repliedAt }: { reply?: string; repliedAt?: string | null }) {
  const clean = (reply ?? '').trim();
  if (!clean) return null;

  return (
    <section
      aria-label="Balasan studio"
      className="space-y-1.5 rounded-[6px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] p-3.5"
    >
      <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--v2-info-fg)]">
        <MessageSquare aria-hidden="true" className="size-3" />
        <span>Balasan in.torma</span>
      </p>
      <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--v2-text-base)]">
        {clean}
      </p>
      {repliedAt && (
        <p className="font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">{tanggal(repliedAt)}</p>
      )}
    </section>
  );
}
