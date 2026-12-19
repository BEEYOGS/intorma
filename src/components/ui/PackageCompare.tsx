import { calculateQuote } from '../../lib/pricing';
import type { QuoteSelection, Service, ServiceOptionGroup } from '../../lib/types';
import { AnimatedRupiah } from './AnimatedRupiah';

interface PackageCompareProps {
  service: Service;
  group: ServiceOptionGroup;
  selected: QuoteSelection;
  onPick: (groupCode: string, optCode: string) => void;
}

/** Perbandingan paket (flat): setiap paket ditampilkan dengan total masing-masing. */
export function PackageCompare({ service, group, selected, onPick }: PackageCompareProps) {
  const chosen = Array.isArray(selected[group.code]) ? (selected[group.code] as string[])[0] : undefined;

  return (
    <div className="space-y-2.5 border-t border-[var(--border)] pt-5">
      <div>
        <p className="text-sm font-medium text-[var(--text-primary)]">{group.label}</p>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          {group.help ?? 'Total di bawah sudah termasuk tambahan yang dipilih.'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {group.options.map((opt) => {
          const [title, ...rest] = opt.label.split(' — ');
          const desc = rest.join(' — ');
          const total = calculateQuote(service, {
            selected: { ...selected, [group.code]: [opt.code] },
          }).price;
          const active = chosen === opt.code;

          return (
            <button
              key={opt.code}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(group.code, opt.code)}
              className={`comfort-target flex cursor-pointer flex-col rounded-md border p-3 text-left transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[image:var(--gradient-brand)]/8 text-[var(--text-primary)]'
                  : 'border-[var(--border)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span className="text-sm font-medium">{title}</span>
              <span className="mt-0.5 text-xs leading-snug text-[var(--text-muted)]">
                {desc || '\u00a0'}
              </span>
              <span className="mt-2 font-mono text-sm tabular-nums text-[var(--text-primary)]">
                <AnimatedRupiah value={total} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
