"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Clock, ChevronDown, X } from "lucide-react";
import { MobileSheet } from "@/components/MobileSheet";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useOverlayRegistration } from "@/hooks/useOverlayRegistration";
import { DIAL_STEPS, dialAngle, dialIndexFromPoint, dialPosition } from "@/lib/time-dial";

const MINUTES = Array.from({ length: DIAL_STEPS }, (_, i) => i * 5);
const HOURS = Array.from({ length: DIAL_STEPS }, (_, i) => i + 1);

function normalize(value: string | undefined): [number, number] {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value ?? "");
  if (!match) return [17, 0];
  const hour = Math.min(23, Math.max(0, Number(match[1])));
  const minute = Math.min(59, Math.max(0, Number(match[2])));
  const snapped = Math.round(minute / 5) * 5;
  return [hour, snapped === 60 ? 55 : snapped];
}

function to24(hour12: number, period: "AM" | "PM") {
  const base = hour12 % 12;
  return period === "PM" ? base + 12 : base;
}

function to12(hour24: number): { hour: number; period: "AM" | "PM" } {
  const period = hour24 >= 12 ? "PM" : "AM";
  return { hour: hour24 % 12 || 12, period };
}

export function TimeField({ name, defaultValue = "17:00" }: { name: string; defaultValue?: string }) {
  const isMobile = useIsMobile();
  const [h24, m] = normalize(defaultValue);
  const initial = to12(h24);
  const [hour12, setHour12] = useState(initial.hour);
  const [period, setPeriod] = useState<"AM" | "PM">(initial.period);
  const [minute, setMinute] = useState(m);
  const [mode, setMode] = useState<"hour" | "minute">("hour");
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const close = useCallback(() => setOpen(false), []);
  useOverlayRegistration("time-field", open && !isMobile, close);
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const dialRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const justDraggedRef = useRef(false);

  const hour24 = to24(hour12, period);
  const value = `${String(hour24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

  useEffect(() => {
    if (!open || isMobile) return;
    const restoreFocus = document.activeElement as HTMLElement | null;
    const focusablesSelector =
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const frame = requestAnimationFrame(() => {
      const panel = popoverRef.current;
      (panel?.querySelector<HTMLElement>(focusablesSelector) ?? panel)?.focus();
    });
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const panel = popoverRef.current;
      if (!panel) return;
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(focusablesSelector)).filter(
        (el) => el.offsetParent !== null,
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      restoreFocus?.focus();
    };
  }, [close, isMobile, open]);

  const selectedHourIndex = HOURS.indexOf(hour12);
  const selectedMinuteIndex = MINUTES.indexOf(minute);
  const selectedIndex = mode === "hour" ? selectedHourIndex : selectedMinuteIndex;
  const needleAngle = dialAngle(Math.max(0, selectedIndex), HOURS.length);

  const applyIndex = useCallback(
    (index: number) => {
      if (mode === "hour") setHour12(HOURS[index]);
      else setMinute(MINUTES[index]);
    },
    [mode],
  );

  const indexFromEvent = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = dialRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return dialIndexFromPoint(
      event.clientX,
      event.clientY,
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      DIAL_STEPS,
      rect.width * 0.12,
    );
  }, []);

  function onDialDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    draggingRef.current = true;
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Pointer sudah dilepas browser (mis. event sintetis); geseran tetap dihitung.
    }
    const index = indexFromEvent(event);
    if (index !== null) applyIndex(index);
  }

  function onDialMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    const index = indexFromEvent(event);
    if (index !== null) applyIndex(index);
  }

  function onDialUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const dial = event.currentTarget;
    try {
      if (dial.hasPointerCapture?.(event.pointerId)) dial.releasePointerCapture(event.pointerId);
    } catch {
      // Capture sudah dilepas; tidak perlu dibersihkan lagi.
    }
    // Pointer-up mendahului click; tandai agar click tombol tidak menggandakan aksi.
    justDraggedRef.current = true;
    window.setTimeout(() => {
      justDraggedRef.current = false;
    }, 0);
    if (mode === "hour") window.setTimeout(() => setMode("minute"), 180);
  }

  function onDialKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowUp"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowDown"
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const list = mode === "hour" ? HOURS : MINUTES;
    const current = mode === "hour" ? selectedHourIndex : selectedMinuteIndex;
    const next = (current + step + list.length) % list.length;
    applyIndex(next);
    const label = mode === "hour" ? `Jam ${list[next]}` : `Menit ${String(list[next]).padStart(2, "0")}`;
    requestAnimationFrame(() => {
      dialRef.current?.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)?.focus();
    });
  }

  function selectHour(next: number) {
    setHour12(next);
    window.setTimeout(() => setMode("minute"), 180);
  }

  const clock = (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="inline-flex rounded-tag-sm border border-line bg-panel/60 p-1">
          <button
            type="button"
            onClick={() => setMode("hour")}
            aria-pressed={mode === "hour"}
            className={`min-h-12 rounded-tag-sm px-3 text-xs font-semibold transition-colors sm:min-h-10 ${
              mode === "hour" ? "bg-accent text-white" : "text-mute hover:text-ink"
            }`}
          >
            Jam
          </button>
          <button
            type="button"
            onClick={() => setMode("minute")}
            aria-pressed={mode === "minute"}
            className={`min-h-12 rounded-tag-sm px-3 text-xs font-semibold transition-colors sm:min-h-10 ${
              mode === "minute" ? "bg-accent text-white" : "text-mute hover:text-ink"
            }`}
          >
            Menit
          </button>
        </div>
        <div className="inline-flex rounded-tag-sm border border-line bg-panel/60 p-1">
          <button
            type="button"
            onClick={() => setPeriod("AM")}
            aria-pressed={period === "AM"}
            className={`min-h-12 rounded-tag-sm px-3 text-xs font-semibold transition-colors sm:min-h-10 ${
              period === "AM" ? "bg-accent text-white" : "text-mute hover:text-ink"
            }`}
          >
            AM
          </button>
          <button
            type="button"
            onClick={() => setPeriod("PM")}
            aria-pressed={period === "PM"}
            className={`min-h-12 rounded-tag-sm px-3 text-xs font-semibold transition-colors sm:min-h-10 ${
              period === "PM" ? "bg-accent text-white" : "text-mute hover:text-ink"
            }`}
          >
            PM
          </button>
        </div>
      </div>

      <div
        ref={dialRef}
        role="group"
        aria-label={mode === "hour" ? "Dial jam, geser atau pakai panah" : "Dial menit, geser atau pakai panah"}
        onPointerDown={onDialDown}
        onPointerMove={onDialMove}
        onPointerUp={onDialUp}
        onPointerCancel={onDialUp}
        onKeyDown={onDialKeyDown}
        className="relative mx-auto aspect-square w-full max-w-[15.5rem] touch-none select-none"
      >
        <div className="pointer-events-none absolute inset-0 rounded-full border border-line bg-panel/60" />
        <div
          className="pointer-events-none absolute inset-0 transition-transform duration-150 ease-out"
          style={{
            transform: `rotate(${needleAngle}deg)`,
            transitionDuration: draggingRef.current ? "0ms" : undefined,
          }}
        >
          <span className="absolute left-1/2 top-[12%] h-[38%] w-0.5 -translate-x-1/2 rounded-full bg-accent" />
        </div>
        <span className="pointer-events-none absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" />

        {(mode === "hour" ? HOURS : MINUTES).map((num, index, list) => {
          const pos = dialPosition(index, list.length);
          const selected = mode === "hour" ? num === hour12 : num === minute;
          const label = mode === "hour" ? String(num) : String(num).padStart(2, "0");
          return (
            <button
              key={label}
              type="button"
              onClick={() => {
                if (justDraggedRef.current) return;
                if (mode === "hour") selectHour(num);
                else setMinute(num);
              }}
              aria-label={mode === "hour" ? `Jam ${label}` : `Menit ${label}`}
              aria-pressed={selected}
              className={`absolute grid size-12 place-items-center rounded-full text-xs font-semibold transition-colors sm:size-9 ${
                selected ? "bg-accent text-white" : "text-mute hover:bg-white/[0.06] hover:text-ink"
              }`}
              style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: "translate(-50%, -50%)" }}
            >
              {label}
            </button>
          );
        })}
      </div>

      <p className="mt-2 text-center text-xs text-mute">
        Geser atau putar dial, ketuk angka, atau pakai tombol panah.
      </p>

      <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
        <span className="mono text-sm font-semibold tabular-nums">{value}</span>
        <button type="button" onClick={close} className="btn btn-primary min-h-12 px-4 text-sm sm:min-h-10">
          Selesai
        </button>
      </div>
    </>
  );

  return (
    <div ref={rootRef} className="relative">
      <input type="hidden" name={name} value={value} required />
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={open && !isMobile ? popoverId : undefined}
        className="field flex min-h-12 items-center justify-between gap-3 text-left"
      >
        <span className="mono tabular-nums text-lg font-semibold">{value}</span>
        <span className="flex items-center gap-2 text-mute">
          <Clock aria-hidden className="size-4" />
          <ChevronDown aria-hidden className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && !isMobile && (
        <div
          ref={popoverRef}
          id={popoverId}
          role="dialog"
          aria-modal="true"
          aria-label="Pilih jam"
          tabIndex={-1}
          className="absolute left-0 z-30 mt-2 w-[17rem] max-w-[calc(100vw-2rem)] rounded-tag-sm border border-line bg-panel p-4 shadow-[0_18px_40px_-24px_rgba(11,11,11,0.45)] outline-none"
        >
          {clock}
        </div>
      )}

      {open && isMobile && (
        <MobileSheet
          open
          onClose={close}
          titleId="time-field-title"
          bodyClassName="!pt-4"
          header={
            <header className="flex items-center justify-between gap-3 px-4 pb-1 pt-2">
              <div>
                <p className="eyebrow">Waktu pengiriman</p>
                <h2 id="time-field-title" className="mt-1 text-base font-semibold">Pilih jam</h2>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Tutup pilih jam"
                className="grid size-12 shrink-0 place-items-center rounded-[var(--radius-sharp)] border border-[var(--border)] text-[var(--text-2)] transition-colors hover:text-[var(--text)]"
              >
                <X aria-hidden className="size-4" />
              </button>
            </header>
          }
        >
          {clock}
        </MobileSheet>
      )}
    </div>
  );
}
