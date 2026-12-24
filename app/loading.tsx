export default function GlobalLoading() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 bg-[var(--bg)] px-6 text-center">
      <div className="size-8 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]" />
      <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
        Memuat in.torma…
      </p>
    </div>
  );
}
