export default function AdminLoading() {
  return (
    <div className="shell space-y-4 py-10">
      <div className="h-7 w-48 animate-pulse rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]" />
    </div>
  );
}
