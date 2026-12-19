import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Zap } from 'lucide-react';
import { Select } from './Input';
import {
  WEEKDAYS_SHORT_MON_ID,
  addDaysIso,
  buildCalendarGrid,
  formatIndonesianDate,
  getMonthNamesId,
  parseIsoParts,
  shiftMonth,
  toIsoLocal,
} from '../../lib/calendar';

interface GeistCalendarProps {
  value: string;
  onChange: (isoDate: string) => void;
  timeValue: string;
  onTimeChange: (time: string) => void;
  minDate?: string;
  recommendedDays?: number;
}

const TIME_GROUPS = [
  {
    label: 'Pagi',
    badgeClass: 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
    slots: ['09:00', '10:00'],
  },
  {
    label: 'Siang',
    badgeClass: 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
    slots: ['13:00', '15:00'],
  },
  {
    label: 'Sore · Malam',
    badgeClass: 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
    slots: ['17:00', '20:00'],
  },
] as const;

const HOURS_24 = [
  '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21',
] as const;
const MINUTES_STEP = ['00', '15', '30', '45'] as const;

function CalendarHeaderSvg() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 36"
      fill="none"
      className="size-9 shrink-0"
    >
      <rect
        x="2"
        y="4"
        width="32"
        height="30"
        rx="7"
        fill="rgba(113,113,122,0.1)"
        stroke="rgba(113,113,122,0.35)"
        strokeWidth="1.25"
      />
      <path d="M2 12.5H34" stroke="rgba(113,113,122,0.35)" strokeWidth="1.25" />
      <path d="M11 2V7M25 2V7" stroke="#71717a" strokeWidth="1.75" strokeLinecap="round" />
      <rect x="8" y="16.5" width="5" height="4.5" rx="1.2" fill="#71717a" />
      <rect x="15.5" y="16.5" width="5" height="4.5" rx="1.2" fill="#a1a1aa" />
      <rect x="23" y="16.5" width="5" height="4.5" rx="1.2" fill="#d4d4d8" />
      <rect x="8" y="23.5" width="5" height="4.5" rx="1.2" fill="currentColor" fillOpacity="0.22" />
      <rect x="15.5" y="23.5" width="12.5" height="4.5" rx="1.2" fill="#71717a" fillOpacity="0.55" />
    </svg>
  );
}

export function GeistCalendar({
  value,
  onChange,
  timeValue,
  onTimeChange,
  minDate,
  recommendedDays = 3,
}: GeistCalendarProps) {
  const todayIso = useMemo(() => toIsoLocal(new Date()), []);
  const minIso = minDate || todayIso;
  const tomorrowIso = useMemo(() => addDaysIso(1), []);
  const recommendedIso = useMemo(() => addDaysIso(recommendedDays), [recommendedDays]);
  const months = useMemo(() => getMonthNamesId(), []);

  const initialParts = parseIsoParts(value) ?? parseIsoParts(todayIso)!;
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);

  useEffect(() => {
    const parsed = parseIsoParts(value);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [value]);

  const cells = useMemo(
    () => buildCalendarGrid(viewYear, viewMonth, { minIso, todayIso }),
    [viewYear, viewMonth, minIso, todayIso],
  );

  const years = useMemo(() => {
    const baseYear = new Date().getFullYear();
    return [baseYear, baseYear + 1, baseYear + 2];
  }, []);

  const [curHour, curMin] = useMemo(() => {
    const [h = '17', m = '00'] = (timeValue || '17:00').split(':');
    return [h.padStart(2, '0'), m.padStart(2, '0')];
  }, [timeValue]);

  const handlePrevMonth = () => {
    const next = shiftMonth(viewYear, viewMonth, -1);
    setViewYear(next.year);
    setViewMonth(next.month);
  };

  const handleNextMonth = () => {
    const next = shiftMonth(viewYear, viewMonth, 1);
    setViewYear(next.year);
    setViewMonth(next.month);
  };

  const quickPresets = useMemo(
    () => [
      {
        label: 'Kilat · Besok',
        days: 1,
        activeClass: 'border-[var(--accent)] bg-[image:var(--gradient-brand)] text-[var(--on-accent)] font-semibold shadow-[var(--shadow-brand)]',
        idleClass: 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
      },
      {
        label: `Estimasi (±${recommendedDays} hari)`,
        days: recommendedDays,
        activeClass: 'border-[var(--accent)] bg-[image:var(--gradient-brand)] text-[var(--on-accent)] font-semibold shadow-[var(--shadow-brand)]',
        idleClass: 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
      },
      {
        label: '7 Hari',
        days: 7,
        activeClass: 'border-[var(--accent)] bg-[image:var(--gradient-brand)] text-[var(--on-accent)] font-semibold shadow-[var(--shadow-brand)]',
        idleClass: 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
      },
      {
        label: '14 Hari',
        days: 14,
        activeClass: 'border-[var(--accent)] bg-[image:var(--gradient-brand)] text-[var(--on-accent)] font-semibold shadow-[var(--shadow-brand)]',
        idleClass: 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
      },
    ],
    [recommendedDays],
  );

  const scheduleTone = useMemo(() => {
    if (value <= tomorrowIso) {
      return {
        label: 'Prioritas Kilat',
        className: 'border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent-on-soft)]',
      };
    }
    if (value === recommendedIso) {
      return {
        label: 'Sesuai Estimasi',
        className: 'border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent-on-soft)]',
      };
    }
    return {
      label: 'Jadwal Terencana',
      className: 'border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent-on-soft)]',
    };
  }, [value, tomorrowIso, recommendedIso]);

  return (
    <div
      data-testid="geist-calendar"
      className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)]"
    >
      {/* Selected Summary Header */}
      <div className="flex flex-col gap-3.5 border-b border-[var(--border)] bg-[var(--bg)] px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <CalendarHeaderSvg />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                <span>Target selesai</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                  {value <= tomorrowIso && <Zap aria-hidden="true" className="size-3 text-[var(--accent)]" />}
                  {scheduleTone.label}
                </span>
              </div>
              <p
                data-testid="geist-calendar-selected-label"
                className="mt-0.5 text-sm font-semibold leading-snug text-[var(--text-primary)] tabular-nums sm:text-base"
              >
                {formatIndonesianDate(value)} ·{' '}
                <span className="font-mono font-semibold">
                  {timeValue || '17:00'} WIB
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Preset Shortcuts */}
        <div className="flex flex-wrap items-center gap-1.5">
          {quickPresets.map((preset) => {
            const targetIso = addDaysIso(preset.days);
            const active = value === targetIso;
            return (
              <button
                key={`${preset.label}-${preset.days}`}
                type="button"
                onClick={() => onChange(targetIso)}
                className={`rounded-md border px-2.5 py-1 text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  active ? preset.activeClass : preset.idleClass
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Geist Calendar Grid + 24h WIB Time Picker */}
      <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[var(--border)]">
        {/* Left: Geist Calendar Month Grid */}
        <div className="md:col-span-7 p-4 space-y-3 bg-[var(--bg)]">
          {/* Month / Year Navigation Bar */}
          {/*
            * Di 320px baris ini hanya punya 98px untuk dua dropdown: nama bulan
            * terpanjang ("September" 62px + 20px padding + 16px chevron = 98px)
            * sehingga tahun mengambil sisa dan bulan terpotong. Solusinya bukan
            * mengecilkan teks, tetapi membiarkan kontrol turun ke baris kedua
            * di layar tersempit — tata letak 360px ke atas tidak berubah.
            */}
          <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-2 sm:gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Bulan sebelumnya"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <ChevronLeft className="size-4" />
            </button>

            <div className="flex min-w-0 flex-1 basis-full items-center justify-center gap-1 min-[360px]:basis-auto sm:gap-1.5">
              {/*
                * Lebar tetap 100px menyisakan hanya ~54px untuk teks (dipotong
                * padding 10px + chevron), sementara "September" butuh 62px dan
                * "November"/"Desember" 57–58px — nama bulan terpotong.
                */}
              <Select
                size="sm"
                aria-label="Pilih bulan"
                value={String(viewMonth)}
                onValueChange={(val) => setViewMonth(Number(val))}
                /* 62px teks + 20px padding + 16px chevron = 98px minimum. */
                className="w-full min-w-[98px] flex-[3]"
              >
                {months.map((m, idx) => (
                  <option key={m} value={String(idx)}>
                    {m}
                  </option>
                ))}
              </Select>
              <Select
                size="sm"
                aria-label="Pilih tahun"
                value={String(viewYear)}
                onValueChange={(val) => setViewYear(Number(val))}
                className="w-full min-w-[68px] flex-[2] font-mono"
              >
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Bulan berikutnya"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          {/* Weekday Headings */}
          <div className="grid grid-cols-7 gap-1 pt-1">
            {WEEKDAYS_SHORT_MON_ID.map((day) => (
              <div
                key={day}
                className="py-1 text-center font-mono text-[11px] font-medium text-[var(--text-muted)]"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Dynamic Day Grid */}
          <div role="group" aria-label="Kalender jadwal selesai" className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isSelected = cell.iso === value;
              const isRecommended = cell.iso === recommendedIso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={cell.isDisabled}
                  onClick={() => onChange(cell.iso)}
                  aria-label={formatIndonesianDate(cell.iso)}
                  aria-pressed={isSelected}
                  data-date={cell.iso}
                  className={`relative flex h-9 w-full items-center justify-center rounded-md font-mono text-xs tabular-nums transition-colors ${
                    cell.isDisabled
                      ? 'cursor-not-allowed text-[var(--border-strong)]'
                      : isSelected
                        ? 'bg-[image:var(--gradient-brand)] text-[var(--on-accent)] font-semibold cursor-pointer shadow-[var(--shadow-brand)]'
                        : isRecommended
                          ? 'border border-[var(--border-strong)] bg-[var(--surface-hover)] text-[var(--text-primary)] font-medium hover:bg-[var(--accent-soft)] hover:text-[var(--accent-on-soft)] cursor-pointer'
                          : cell.inMonth
                            ? 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer'
                            : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] cursor-pointer'
                  }`}
                >
                  <span>{cell.day}</span>
                  {cell.isToday && (
                    <span
                      aria-hidden="true"
                      className={`absolute bottom-1 h-[2px] w-3 ${
                        isSelected ? 'bg-white dark:bg-black' : 'bg-[image:var(--gradient-brand)]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-[2px] w-3 bg-[image:var(--gradient-brand)]" />
              Hari ini
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-xs border border-[var(--border-strong)] bg-[var(--surface-hover)]"
              />
              Estimasi (±{recommendedDays} hari)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-xs bg-[image:var(--gradient-brand)]" />
              Dipilih
            </span>
          </div>
        </div>

        {/* Right: 24-Hour WIB Time Selection Column */}
        <div className="md:col-span-5 p-4 flex flex-col justify-between gap-4 bg-[var(--bg-subtle)]">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                <Clock aria-hidden="true" className="size-3.5 text-[var(--text-muted)]" />
                <span>Jam Selesai (WIB)</span>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                24 Jam
              </span>
            </div>

            <div className="space-y-2.5">
              {TIME_GROUPS.map((grp) => (
                <div key={grp.label} className="space-y-1.5">
                  <p className="font-mono text-[11px] font-medium text-[var(--text-muted)]">
                    {grp.label}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {grp.slots.map((slot) => {
                      const active = timeValue === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => onTimeChange(slot)}
                          className={`rounded-md border px-2.5 py-1.5 font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--accent)] bg-[image:var(--gradient-brand)] text-[var(--on-accent)] font-semibold shadow-[var(--shadow-brand)]'
                              : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Clean 24-Hour Custom WIB Selector */}
            <div className="space-y-1.5 border-t border-[var(--border)] pt-2.5">
              <p className="font-mono text-[11px] text-[var(--text-muted)]">Atur jam khusus (WIB)</p>
              <div className="flex items-center gap-1.5">
                <Select
                  size="sm"
                  aria-label="Jam WIB"
                  value={HOURS_24.includes(curHour as (typeof HOURS_24)[number]) ? curHour : '17'}
                  onValueChange={(val) => onTimeChange(`${val}:${curMin}`)}
                  className="flex-1 font-mono"
                >
                  {HOURS_24.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </Select>
                <span className="font-mono text-xs text-[var(--text-muted)]">:</span>
                <Select
                  size="sm"
                  aria-label="Menit WIB"
                  value={MINUTES_STEP.includes(curMin as (typeof MINUTES_STEP)[number]) ? curMin : '00'}
                  onValueChange={(val) => onTimeChange(`${curHour}:${val}`)}
                  className="flex-1 font-mono"
                >
                  {MINUTES_STEP.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
                <span className="font-mono text-[11px] text-[var(--text-muted)] pl-1">WIB</span>
              </div>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            Studio buka Senin–Sabtu 09.00–20.00 WIB. Pesanan di luar jam operasional diproses awal hari kerja berikutnya.
          </p>
        </div>
      </div>
    </div>
  );
}
