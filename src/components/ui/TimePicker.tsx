'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock } from './d2-icons';
import { useFloatingPanel } from './useFloatingPanel';
import { pad2 } from '../../lib/calendar';

const PANEL_WIDTH = 224;
const HOURS = Array.from({ length: 24 }, (_, i) => pad2(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad2(i));
const PRESETS = ['08:00', '09:00', '12:00', '17:00', '20:00'] as const;

export interface TimePickerProps {
  id?: string;
  /** Format 24 jam `HH:mm`, mis. `08:00` atau `17:30`. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  required?: boolean;
  className?: string;
  'aria-label'?: string;
}

function parseTime(raw: string): { hour: string; minute: string } {
  const m = /^(\d{1,2}):(\d{1,2})/.exec((raw || '').trim());
  if (!m) return { hour: '08', minute: '00' };
  const h = Math.min(23, Math.max(0, Number.parseInt(m[1], 10) || 0));
  const min = Math.min(59, Math.max(0, Number.parseInt(m[2], 10) || 0));
  return { hour: pad2(h), minute: pad2(min) };
}

export function TimePicker({
  id,
  value,
  onChange,
  placeholder = '00:00',
  size = 'md',
  disabled = false,
  className = '',
  'aria-label': ariaLabel,
}: TimePickerProps) {
  const generatedId = useId();
  const panelId = `${id || generatedId}-time-panel`;
  const [open, setOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const hourListRef = useRef<HTMLDivElement>(null);
  const minuteListRef = useRef<HTMLDivElement>(null);

  const position = useFloatingPanel(open, containerRef, panelRef, PANEL_WIDTH);
  const { hour, minute } = useMemo(() => parseTime(value), [value]);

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

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const activeH = hourListRef.current?.querySelector<HTMLElement>('[data-active="true"]');
      const activeM = minuteListRef.current?.querySelector<HTMLElement>('[data-active="true"]');
      activeH?.scrollIntoView({ block: 'center' });
      activeM?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const pickHour = (h: string) => onChange(`${h}:${minute}`);
  const pickMinute = (m: string) => onChange(`${hour}:${m}`);
  const heightCls = size === 'sm' ? 'h-9 px-2.5 text-xs' : 'min-h-11 px-3 text-xs';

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
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-[6px] border-[0.5px] bg-[var(--v2-bg-base)] font-mono tabular-nums shadow-[var(--v2-elevation-input)] transition-colors duration-150 ease-[var(--ease-out-console)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${heightCls} ${
          open
            ? 'border-[var(--v2-border-focus)] text-[var(--v2-text-base)]'
            : 'border-[var(--v2-border-base)] text-[var(--v2-text-base)] hover:border-[var(--v2-border-strong)]'
        }`}
      >
        <span className={value ? 'text-[var(--v2-text-base)]' : 'text-[var(--v2-text-faint)]'}>
          {value ? `${hour}:${minute}` : placeholder}
        </span>
        <Clock aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-faint)]" />
      </button>

      {open &&
        position &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={ariaLabel || 'Pilih waktu (24 jam)'}
            data-floating-panel="time"
            style={{ top: position.top, left: position.left, width: PANEL_WIDTH }}
            className="fixed z-50 overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                Format 24 Jam
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--v2-text-base)]">
                {hour}:{minute} WIB
              </span>
            </div>

            <div className="grid grid-cols-2 divide-x divide-[var(--v2-border-muted)]">
              <div className="p-1.5">
                <p className="px-2 pb-1 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
                  Jam
                </p>
                <div ref={hourListRef} className="max-h-44 space-y-0.5 overflow-y-auto overscroll-contain">
                  {HOURS.map((h) => {
                    const active = h === hour;
                    return (
                      <button
                        key={h}
                        type="button"
                        data-active={active}
                        aria-pressed={active}
                        onClick={() => pickHour(h)}
                        className={`flex h-7 w-full items-center justify-center rounded-[4px] border-[0.5px] font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] font-semibold text-[var(--v2-text-accent)]'
                            : 'border-transparent text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]'
                        }`}
                      >
                        {h}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-1.5">
                <p className="px-2 pb-1 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
                  Menit
                </p>
                <div ref={minuteListRef} className="max-h-44 space-y-0.5 overflow-y-auto overscroll-contain">
                  {MINUTES.map((m) => {
                    const active = m === minute;
                    return (
                      <button
                        key={m}
                        type="button"
                        data-active={active}
                        aria-pressed={active}
                        onClick={() => pickMinute(m)}
                        className={`flex h-7 w-full items-center justify-center rounded-[4px] border-[0.5px] font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] font-semibold text-[var(--v2-text-accent)]'
                            : 'border-transparent text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-2">
              <div className="flex flex-wrap gap-1">
                {PRESETS.map((preset) => {
                  const active = `${hour}:${minute}` === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        onChange(preset);
                        setOpen(false);
                        triggerRef.current?.focus();
                      }}
                      className={`rounded-[4px] border-[0.5px] px-1.5 py-0.5 font-mono text-[10px] tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-text-accent)]'
                          : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="oc-btn-primary h-7 w-full justify-center text-[11px] font-semibold cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
