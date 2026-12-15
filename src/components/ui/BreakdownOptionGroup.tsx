import type { Service, ServiceOptionGroup } from '../../lib/types';
import {
  MAX_COUNT_PIECES,
  encodeBreakdown,
  optionPriceLabel,
  parseBreakdown,
} from '../../lib/pricing';

interface BreakdownOptionGroupProps {
  service: Service;
  group: ServiceOptionGroup;
  value: string[] | undefined;
  /** Menerima nilai tersimpan ("kode:jumlah") dan total pcs; total menjadi jumlah pesanan. */
  onChange: (values: string[], total: number) => void;
  className?: string;
}

/** Grup rincian jumlah per pilihan (mis. pcs per ukuran kaos). Total pcs = jumlah pesanan. */
export function BreakdownOptionGroup({
  service,
  group,
  value,
  onChange,
  className,
}: BreakdownOptionGroupProps) {
  const active = group.options.filter((o) => o.active !== false);
  const parsed = parseBreakdown(group, value);
  const stored = typeof parsed === 'string' ? {} : parsed;
  const counts: Record<string, number> = {};
  for (const opt of active) counts[opt.code] = stored[opt.code] ?? 0;
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);

  const setCount = (code: string, raw: string) => {
    const n = Math.min(MAX_COUNT_PIECES, Math.max(0, Math.floor(Number(raw) || 0)));
    const next = { ...counts, [code]: n };
    const total = Object.values(next).reduce((sum, v) => sum + v, 0);
    onChange(encodeBreakdown(next), total);
  };

  return (
    <div className={className ?? 'space-y-2.5 border-t border-[var(--border)] pt-5'}>
      <div>
        <p className="text-sm font-medium text-[var(--text-primary)]">{group.label}</p>
        {group.help && <p className="text-xs text-[var(--text-muted)] mt-0.5">{group.help}</p>}
      </div>
      <div className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
        {active.map((opt) => (
          <label
            key={opt.code}
            className="comfort-target flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
          >
            <span className="leading-snug">
              {opt.label}
              <span className="block font-mono text-xs tabular-nums text-[var(--text-muted)]">
                {optionPriceLabel(service, opt)}
              </span>
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_COUNT_PIECES}
              step={1}
              value={counts[opt.code]}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setCount(opt.code, e.target.value)}
              aria-label={`Jumlah pcs ${opt.label}`}
              className="w-24 shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-right font-mono text-sm tabular-nums focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            />
          </label>
        ))}
      </div>
      <p
        className={`font-mono text-xs tabular-nums ${
          total === 0 ? 'text-[var(--destructive)]' : 'text-[var(--text-muted)]'
        }`}
      >
        {total === 0 ? 'Isi minimal 1 pcs.' : `Total ${total} pcs (jumlah pesanan).`}
      </p>
    </div>
  );
}
