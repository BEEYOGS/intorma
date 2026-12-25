import { useState } from 'react';
import { ArrowRight, Check, Droplets, ShieldCheck, Sparkles } from './d2-icons';
import { StudioModal } from './StudioModal';
import { Button } from './Button';
import {
  PRINT_GUIDE_CATEGORIES,
  recommendPrintMaterial,
  type PrintBudget,
  type PrintCategory,
  type PrintEnvironment,
} from '../../lib/print-guide';

interface PrintGuideModalProps {
  open: boolean;
  onClose: () => void;
  onSelectService?: (serviceId: string) => void;
}

export function PrintGuideModal({ open, onClose, onSelectService }: PrintGuideModalProps) {
  const [category, setCategory] = useState<PrintCategory>('spanduk');
  const [environment, setEnvironment] = useState<PrintEnvironment>('outdoor');
  const [budget, setBudget] = useState<PrintBudget>('standar');

  const recommendation = recommendPrintMaterial({ category, environment, budget });

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      eyebrow="Panduan pintar"
      title="Pilih bahan yang pas"
      maxWidthClass="max-w-lg"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
          {onSelectService && (
            <Button
              size="sm"
              onClick={() => {
                onSelectService(recommendation.suggestedServiceId);
                onClose();
              }}
            >
              <span>Pakai layanan ini</span>
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {/* Step 1: Category */}
        <div>
          <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
            1. Mau cetak apa?
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PRINT_GUIDE_CATEGORIES.map((item) => {
              const active = category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  aria-pressed={active}
                  className={`comfort-target flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span className="text-sm font-semibold">{item.label}</span>
                  <span className="mt-0.5 text-[11px] text-[var(--text-muted)]">{item.hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2 & 3 */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
              2. Lokasi pemakaian
            </p>
            <div className="flex gap-2">
              {(
                [
                  { id: 'indoor', label: 'Indoor' },
                  { id: 'outdoor', label: 'Outdoor' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setEnvironment(item.id)}
                  aria-pressed={environment === item.id}
                  data-active={environment === item.id}
                  className="chip comfort-target flex-1 justify-center"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
              3. Prioritas anggaran
            </p>
            <div className="flex gap-1.5">
              {(
                [
                  { id: 'hemat', label: 'Hemat' },
                  { id: 'standar', label: 'Standar' },
                  { id: 'premium', label: 'Premium' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setBudget(item.id)}
                  aria-pressed={budget === item.id}
                  data-active={budget === item.id}
                  className="chip comfort-target flex-1 justify-center px-2"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Recommendation Result */}
        <div className="rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--accent-on-soft)]">
                <Sparkles aria-hidden="true" className="size-3" />
                Rekomendasi studio
              </p>
              <h3 className="mt-1 font-display text-base font-semibold text-[var(--text-primary)]">
                {recommendation.material}
              </h3>
            </div>
            <span
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                recommendation.waterproof
                  ? 'bg-[var(--success)]/15 text-[var(--success-fg)]'
                  : 'bg-[var(--warning)]/15 text-[var(--warning-fg)]'
              }`}
            >
              {recommendation.waterproof ? (
                <ShieldCheck aria-hidden="true" className="size-3" />
              ) : (
                <Droplets aria-hidden="true" className="size-3" />
              )}
              {recommendation.waterproof ? 'Tahan air' : 'Indoor kering'}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {recommendation.summary}
          </p>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-md bg-[var(--bg)]/80 px-2.5 py-2">
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Finishing</p>
              <p className="mt-0.5 font-medium text-[var(--text-primary)]">{recommendation.finish}</p>
            </div>
            <div className="rounded-md bg-[var(--bg)]/80 px-2.5 py-2">
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Daya tahan</p>
              <p className="mt-0.5 font-medium text-[var(--text-primary)]">{recommendation.durability}</p>
            </div>
          </div>

          <ul className="space-y-1.5 pt-1">
            {recommendation.tips.map((tip) => (
              <li key={tip} className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
                <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-[var(--accent-on-soft)]" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </StudioModal>
  );
}
