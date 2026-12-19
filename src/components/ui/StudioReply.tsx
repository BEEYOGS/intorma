import React from 'react';
import { MessageSquare } from 'lucide-react';
import { tanggal } from '../../lib/format';

/** Balasan resmi studio yang tampil di bawah ulasan pelanggan. */
export function StudioReply({ reply, repliedAt }: { reply?: string; repliedAt?: string | null }) {
  const clean = (reply ?? '').trim();
  if (!clean) return null;

  return (
    <section
      aria-label="Balasan studio"
      className="rounded-md border border-[var(--accent)]/25 bg-[image:var(--gradient-brand)]/[0.05] p-3.5 space-y-1.5"
    >
      <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)] dark:text-[var(--accent)]">
        <MessageSquare aria-hidden="true" className="size-3" />
        <span>Balasan in.torma</span>
      </p>
      <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
        {clean}
      </p>
      {repliedAt && (
        <p className="text-[10px] text-[var(--text-muted)]">{tanggal(repliedAt)}</p>
      )}
    </section>
  );
}
