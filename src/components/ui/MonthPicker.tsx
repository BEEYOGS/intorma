'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from './d2-icons';
import { useFloatingPanel } from './useFloatingPanel';
import { getMonthNamesId, pad2 } from '../../lib/calendar';

const PANEL_WIDTH = 248;

export interface MonthPickerProps {
  id?: string;
  /** Format `YYYY-MM`, mis. `2026-12`. */
  value: string;
  onChange: (value: string) => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

function parseMonth(raw: string): { year: number; month: number } {
  const m = /^(\d{4})-(\d{2})$/.exec((raw || '').trim());
  const now = new Date();
  if (!m) return { year: now.getFullYear(), month: now.getMonth() };
  return {
    year: Number.parseInt(m[1], 10),
    month: Math.min(11, Math.max(0, Number.parseInt(m[2], 10) - 1)),
  };
}

export function MonthPicker({
  id,
  value,
  onChange,
  size = 'md',
  disabled = false,
  className = '',
  'aria-label': ariaLabel,
}: MonthPickerProps) {
  const generatedId = useId();
  const panelId = `${id || generatedId}-month-panel`;
  const months = useMemo(() => getMonthNamesId(), []);
  const now = useMemo(() => new Date(), []);
  const selected = useMemo(() => parseMonth(value), [value]);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(selected.year);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const position = useFloatingPanel(open, containerRef, panelRef, PANEL_WIDTH);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const heightCls = size === 'sm' ? 'h-9 px-2.5 text-xs' : 'min-h-11 px-3 text-xs';
  const displayLabel = value ? `${months[selected.month]} ${selected.year}` : 'Pilih periode';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={ariaLabel || 'Pilih periode bulan'}
        onClick={() => {
          if (disabled) return;
          setViewYear(selected.year);
          setOpen((v) => !v);
        }}
        className={`flex w-full min-w-[168px] items-center justify-between gap-2 rounded-[6px] border-[0.5px] bg-[var(--v2-bg-base)] font-mono tabular-nums shadow-[var(--v2-elevation-input)] transition-colors duration-150 ease-[var(--ease-out-console)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${heightCls} ${
          open
            ? 'border-[var(--v2-border-focus)] text-[var(--v2-text-base)]'
            : 'border-[var(--v2-border-base)] text-[var(--v2-text-base)] hover:border-[var(--v2-border-strong)]'
        }`}
      >
        <span className="truncate">{displayLabel}</span>
        <CalendarDays aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-faint)]" />
      </button>

      {open &&
        position &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={ariaLabel || 'Pilih bulan'}
            data-floating-panel="month"
            style={{ top: position.top, left: position.left, width: PANEL_WIDTH }}
            className="fixed z-50 overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2 py-2">
              <button
                type="button"
                aria-label="Tahun sebelumnya"
                onClick={() => setViewYear((y) => y - 1)}
                className="inline-flex size-7 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)] cursor-pointer"
              >
                <ChevronLeft aria-hidden="true" className="size-3.5" />
              </button>
              <span className="font-mono text-xs font-semibold tabular-nums">{viewYear}</span>
              <button
                type="button"
                aria-label="Tahun berikutnya"
                onClick={() => setViewYear((y) => y + 1)}
                className="inline-flex size-7 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)] cursor-pointer"
              >
                <ChevronRight aria-hidden="true" className="size-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 p-2">
              {months.map((label, idx) => {
                const isSelected = selected.year === viewYear && selected.month === idx;
                const isCurrent = now.getFullYear() === viewYear && now.getMonth() === idx;
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      onChange(`${viewYear}-${pad2(idx + 1)}`);
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={`h-8 rounded-[4px] border-[0.5px] font-mono text-[11px] transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] font-semibold text-[var(--v2-text-accent)]'
                        : isCurrent
                          ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] hover:border-[var(--v2-info-border)]'
                          : 'border-transparent text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]'
                    }`}
                  >
                    {label.slice(0, 3)}
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end border-t-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2 py-1.5">
              <button
                type="button"
                onClick={() => {
                  onChange(`${now.getFullYear()}-${pad2(now.getMonth() + 1)}`);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="rounded-[4px] px-2 py-1 font-mono text-[10px] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] cursor-pointer"
              >
                Bulan ini
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
