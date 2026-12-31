export default function GlobalLoading() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 bg-[var(--v2-bg-deep)] px-6 text-center">
      <div className="size-7 animate-spin rounded-full border-2 border-[var(--v2-border-base)] border-t-[var(--v2-bg-accent)]" />
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--v2-text-faint)]">
        Memuat in.torma…
      </p>
    </div>
  );
}
