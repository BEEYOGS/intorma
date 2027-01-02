import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from './d2-icons';
import { Select } from './Input';
import { TimePicker } from './TimePicker';
import { useFloatingPanel } from './useFloatingPanel';
import {
  WEEKDAYS_SHORT_MON_ID,
  buildCalendarGrid,
  getMonthNamesId,
  pad2,
  parseIsoParts,
  shiftMonth,
  toIsoLocal,
} from '../../lib/calendar';

const PANEL_WIDTH = 296;
const DEFAULT_TIME = '17:00';
// Dropdown Select di dalam kalender dirender lewat portal; penanda ini mencegah kalender menutup saat dropdown itu diklik.
const SELECT_PANEL_SELECTOR = '[data-floating-panel="select"]';

export interface DatePickerProps {
  id?: string;
  /** Nilai dalam format ISO `YYYY-MM-DD`, atau string kosong bila belum dipilih. */
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  size?: 'sm' | 'md';
  hasError?: boolean;
  disabled?: boolean;
  clearable?: boolean;
  className?: string;
  'aria-label'?: string;
}

function formatDisplay(iso: string): string {
  const parts = parseIsoParts(iso);
  if (!parts) return '';
  return `${parts.day} ${getMonthNamesId()[parts.month]} ${parts.year}`;
}

export function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  placeholder = 'Pilih tanggal',
  size = 'md',
  hasError = false,
  disabled = false,
  clearable = true,
  className = '',
  'aria-label': ariaLabel,
}: DatePickerProps) {
  const generatedId = useId();
  const panelId = `${id || generatedId}-panel`;
  const months = useMemo(() => getMonthNamesId(), []);
  const todayIso = useMemo(() => toIsoLocal(new Date()), []);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(
    () => (parseIsoParts(value) ?? parseIsoParts(todayIso))!.year,
  );
  const [viewMonth, setViewMonth] = useState(
    () => (parseIsoParts(value) ?? parseIsoParts(todayIso))!.month,
  );
  const [focusIso, setFocusIso] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const position = useFloatingPanel(open, containerRef, panelRef, PANEL_WIDTH);

  const cells = useMemo(
    () => buildCalendarGrid(viewYear, viewMonth, { minIso: min, maxIso: max, todayIso }),
    [viewYear, viewMonth, min, max, todayIso],
  );

  const years = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const minYear = min ? parseIsoParts(min)?.year : undefined;
    const maxYear = max ? parseIsoParts(max)?.year : undefined;
    const start = Math.min(currentYear - 5, viewYear, minYear ?? currentYear);
    const end = Math.max(currentYear + 5, viewYear, maxYear ?? currentYear);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }, [viewYear, min, max]);

  const monthOptions = useMemo(
    () => months.map((name, idx) => ({ value: String(idx), label: name })),
    [months],
  );
  const yearOptions = useMemo(
    () => years.map((year) => ({ value: String(year), label: String(year) })),
    [years],
  );

  const todayAllowed = !(min && todayIso < min) && !(max && todayIso > max);

  const openPicker = () => {
    if (disabled) return;
    const base = (parseIsoParts(value) ?? parseIsoParts(todayIso))!;
    setViewYear(base.year);
    setViewMonth(base.month);
    setFocusIso(value || todayIso);
    setOpen(true);
  };

  const closePicker = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  };

  const selectDate = (iso: string) => {
    onChange(iso);
    closePicker(true);
  };

  const shiftView = (delta: number) => {
    const next = shiftMonth(viewYear, viewMonth, delta);
    setViewYear(next.year);
    setViewMonth(next.month);
  };

  // Fokus pindah ke tanggal yang aktif saat kalender dibuka atau saat navigasi keyboard.
  useEffect(() => {
    if (!open || !focusIso) return;
    const target = panelRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focusIso}"]`);
    if (target && !target.disabled) target.focus();
  }, [open, focusIso]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest(SELECT_PANEL_SELECTOR)) return;
      setOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Dropdown bulan/tahun yang sedang terbuka menutup dirinya sendiri lebih dulu.
      if (document.querySelector(SELECT_PANEL_SELECTOR)) return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleGridKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const step = steps[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const current = (e.target as HTMLElement).closest<HTMLElement>('[data-date]')?.dataset.date;
    const base = (parseIsoParts(current ?? focusIso ?? todayIso) ?? parseIsoParts(todayIso))!;
    let nextIso = toIsoLocal(new Date(base.year, base.month, base.day + step));
    if (min && nextIso < min) nextIso = min;
    if (max && nextIso > max) nextIso = max;
    const next = parseIsoParts(nextIso)!;
    setViewYear(next.year);
    setViewMonth(next.month);
    setFocusIso(nextIso);
  };

  const rovingIso = focusIso ?? (value || todayIso);
  const sizeCls = size === 'sm' ? 'h-9 px-2.5 text-xs' : 'comfort-target min-h-11 px-3 text-xs';
  const borderCls = hasError
    ? 'border-[var(--v2-danger-border)]'
    : open
      ? 'border-[var(--v2-border-focus)]'
      : 'border-[var(--v2-border-base)] hover:border-[var(--v2-border-strong)]';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? closePicker() : openPicker())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            openPicker();
          }
        }}
        className={`flex w-full items-center gap-2 rounded-[6px] border-[0.5px] bg-[var(--v2-bg-base)] text-left font-medium text-[var(--v2-text-base)] shadow-[var(--v2-elevation-input)] transition-colors duration-150 ease-[var(--ease-out-console)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${sizeCls} ${borderCls}`}
      >
        <CalendarDays aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-faint)]" />
        <span className={`truncate font-mono tabular-nums ${value ? '' : 'font-normal font-sans text-[var(--v2-text-faint)]'}`}>
          {value ? formatDisplay(value) : placeholder}
        </span>
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={ariaLabel ? `Kalender ${ariaLabel}` : 'Kalender'}
            onClick={(e) => e.stopPropagation()}
            style={
              position
                ? { top: position.top, left: position.left, width: position.width }
                : { top: 0, left: 0, width: PANEL_WIDTH, visibility: 'hidden' }
            }
            className="fixed z-[80] space-y-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-01)] p-3 text-[var(--v2-text-base)] shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => shiftView(-1)}
                aria-label="Bulan sebelumnya"
                className="inline-flex size-8 items-center justify-center rounded-md text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-02)] cursor-pointer"
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </button>
              <div className="flex items-center gap-1.5">
                <Select
                  size="sm"
                  aria-label="Pilih bulan"
                  value={String(viewMonth)}
                  options={monthOptions}
                  onValueChange={(val) => setViewMonth(Number(val))}
                  className="w-[118px]"
                />
                <Select
                  size="sm"
                  aria-label="Pilih tahun"
                  value={String(viewYear)}
                  options={yearOptions}
                  onValueChange={(val) => setViewYear(Number(val))}
                  className="w-[84px]"
                />
              </div>
              <button
                type="button"
                onClick={() => shiftView(1)}
                aria-label="Bulan berikutnya"
                className="inline-flex size-8 items-center justify-center rounded-md text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-02)] cursor-pointer"
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
            </div>

            <div>
              <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-medium uppercase tracking-wide text-[var(--v2-text-muted)]">
                {WEEKDAYS_SHORT_MON_ID.map((day) => (
                  <span key={day}>{day}</span>
                ))}
              </div>
              <div
                role="group"
                aria-label="Pilih tanggal"
                onKeyDown={handleGridKeyDown}
                className="grid grid-cols-7 gap-1"
              >
                {cells.map((cell) => {
                  const isSelected = cell.iso === value;
                  const cellCls = cell.isDisabled
                    ? 'cursor-not-allowed text-[var(--v2-text-muted)] opacity-40'
                    : isSelected
                      ? 'bg-[var(--v2-bg-accent)] font-semibold text-[#fafafa]'
                      : cell.isToday
                        ? 'border border-[var(--v2-border-strong)] font-medium text-[var(--v2-text-base)] hover:bg-[var(--v2-bg-layer-02)] cursor-pointer'
                        : cell.inMonth
                          ? 'text-[var(--v2-text-base)] hover:bg-[var(--v2-bg-layer-02)] cursor-pointer'
                          : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] cursor-pointer';
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      data-date={cell.iso}
                      tabIndex={cell.iso === rovingIso ? 0 : -1}
                      aria-pressed={isSelected}
                      aria-label={formatDisplay(cell.iso)}
                      disabled={cell.isDisabled}
                      onClick={() => selectDate(cell.iso)}
                      className={`flex aspect-square items-center justify-center rounded-md text-xs transition-colors ${cellCls} ${
                        cell.inMonth ? '' : 'opacity-60'
                      }`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--v2-border-base)] pt-2.5">
              <button
                type="button"
                disabled={!todayAllowed}
                onClick={() => selectDate(todayIso)}
                className="rounded-md px-2 py-1 text-xs font-medium text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-02)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
              >
                Hari ini
              </button>
              {clearable && (
                <button
                  type="button"
                  disabled={!value}
                  onClick={() => {
                    onChange('');
                    closePicker(true);
                  }}
                  className="rounded-md px-2 py-1 text-xs font-medium text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-02)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Hapus
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export interface DateTimePickerProps {
  id?: string;
  /** Nilai dalam format `YYYY-MM-DDTHH:mm` (sama dengan `datetime-local`), atau string kosong. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  size?: 'sm' | 'md';
  hasError?: boolean;
  className?: string;
  'aria-label'?: string;
}

export function DateTimePicker({
  id,
  value,
  onChange,
  placeholder = 'Pilih tanggal',
  size = 'md',
  hasError = false,
  disabled = false,
  className = '',
  'aria-label': ariaLabel,
}: DateTimePickerProps & { disabled?: boolean }) {
  const [datePart, timePart = ''] = value ? value.split('T') : ['', ''];

  return (
    <div className={`flex items-stretch gap-1.5 ${className}`}>
      <DatePicker
        id={id}
        size={size}
        hasError={hasError}
        disabled={disabled}
        className="min-w-0 flex-1"
        value={datePart}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(iso) => onChange(iso ? `${iso}T${timePart || DEFAULT_TIME}` : '')}
      />
      <TimePicker
        size={size}
        aria-label={ariaLabel ? `Jam ${ariaLabel}` : 'Pilih jam'}
        value={timePart || DEFAULT_TIME}
        disabled={disabled || !datePart}
        className="w-[96px] shrink-0"
        onChange={(time) => onChange(`${datePart}T${time}`)}
      />
    </div>
  );
}
