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
    <div className="space-y-2.5 border-t-[0.5px] border-[var(--v2-border-muted)] pt-5">
      <div>
        <p className="text-[13px] font-medium text-[var(--v2-text-base)]">{group.label}</p>
        <p className="mt-0.5 text-xs text-[var(--v2-text-faint)]">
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
              className={`comfort-target flex cursor-pointer flex-col rounded-[6px] border-[0.5px] p-3 text-left transition-colors duration-150 ease-[var(--ease-out-console)] ${
                active
                  ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)]/60 text-[var(--v2-text-base)]'
                  : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]'
              }`}
            >
              <span className="text-[13px] font-medium text-[var(--v2-text-base)]">{title}</span>
              <span className="mt-0.5 text-[11px] leading-snug text-[var(--v2-text-faint)]">
                {desc || '\u00a0'}
              </span>
              <span className={`mt-2.5 font-mono text-[13px] font-semibold tabular-nums ${active ? 'text-[var(--v2-text-accent)]' : 'text-[var(--v2-text-base)]'}`}>
                <AnimatedRupiah value={total} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
