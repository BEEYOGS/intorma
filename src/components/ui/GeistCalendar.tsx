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
    badgeClass: 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300',
    slots: ['09:00', '10:00'],
  },
  {
    label: 'Siang',
    badgeClass: 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300',
    slots: ['13:00', '15:00'],
  },
  {
    label: 'Sore · Malam',
    badgeClass: 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300',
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
        activeClass: 'border-zinc-950 bg-zinc-950 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-950 font-semibold',
        idleClass: 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800',
      },
      {
        label: `Estimasi (±${recommendedDays} hari)`,
        days: recommendedDays,
        activeClass: 'border-zinc-950 bg-zinc-950 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-950 font-semibold',
        idleClass: 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800',
      },
      {
        label: '7 Hari',
        days: 7,
        activeClass: 'border-zinc-950 bg-zinc-950 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-950 font-semibold',
        idleClass: 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800',
      },
      {
        label: '14 Hari',
        days: 14,
        activeClass: 'border-zinc-950 bg-zinc-950 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-950 font-semibold',
        idleClass: 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800',
      },
    ],
    [recommendedDays],
  );

  const scheduleTone = useMemo(() => {
    if (value <= tomorrowIso) {
      return {
        label: 'Prioritas Kilat',
        className: 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200',
      };
    }
    if (value === recommendedIso) {
      return {
        label: 'Sesuai Estimasi',
        className: 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200',
      };
    }
    return {
      label: 'Jadwal Terencana',
      className: 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200',
    };
  }, [value, tomorrowIso, recommendedIso]);

  return (
    <div
      data-testid="geist-calendar"
      className="intorma-card border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-[#09090b] shadow-sm"
    >
      {/* Selected Summary Header with Monochrome Styling */}
      <div className="flex flex-col gap-3.5 rounded-t-[17px] border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <CalendarHeaderSvg />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  Target Selesai Dipilih
                </p>
                <span
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${scheduleTone.className}`}
                >
                  {value <= tomorrowIso && <Zap aria-hidden="true" className="size-2.5" />}
                  {scheduleTone.label}
                </span>
              </div>
              <p
                data-testid="geist-calendar-selected-label"
                className="mt-0.5 truncate text-sm sm:text-base font-semibold text-zinc-950 dark:text-zinc-50"
              >
                {formatIndonesianDate(value)} ·{' '}
                <span className="font-mono text-zinc-950 dark:text-zinc-50 font-semibold">
                  {timeValue || '17:00'} WIB
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Monochrome Preset Shortcuts */}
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
      <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-zinc-200 dark:divide-zinc-800">
        {/* Left: Geist Calendar Month Grid */}
        <div className="md:col-span-7 rounded-bl-[2px] p-4 space-y-3 bg-white dark:bg-[#09090b]">
          {/* Month / Year Navigation Bar */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Bulan sebelumnya"
              className="intorma-pill inline-flex size-8 items-center justify-center border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              <ChevronLeft className="size-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <Select
                size="sm"
                aria-label="Pilih bulan"
                value={String(viewMonth)}
                onValueChange={(val) => setViewMonth(Number(val))}
                className="w-[126px]"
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
                className="w-[86px] font-mono"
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
              className="intorma-pill inline-flex size-8 items-center justify-center border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          {/* Weekday Headings */}
          <div className="grid grid-cols-7 gap-1 pt-1">
            {WEEKDAYS_SHORT_MON_ID.map((day) => (
              <div
                key={day}
                className="py-1 text-center font-mono text-[11px] font-medium text-zinc-500"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Dynamic Day Grid */}
          <div role="grid" aria-label="Kalender jadwal selesai" className="grid grid-cols-7 gap-1">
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
                  className={`relative flex h-9 w-full items-center justify-center rounded-md font-mono text-xs tabular-nums transition-all ${
                    cell.isDisabled
                      ? 'cursor-not-allowed text-zinc-300 dark:text-zinc-700/60'
                      : isSelected
                        ? 'bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950 font-semibold shadow-sm cursor-pointer'
                        : isRecommended
                          ? 'border border-zinc-400 dark:border-zinc-600 bg-zinc-200/60 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-medium hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer'
                          : cell.inMonth
                            ? 'text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 cursor-pointer'
                            : 'text-zinc-400 dark:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer'
                  }`}
                >
                  <span>{cell.day}</span>
                  {cell.isToday && (
                    <span
                      aria-hidden="true"
                      className={`absolute bottom-1 size-1.5 rounded-full ${
                        isSelected ? 'bg-white dark:bg-zinc-950' : 'bg-zinc-950 dark:bg-zinc-50'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Monochrome Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-zinc-200 dark:border-zinc-800/80 pt-2.5 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-zinc-950 dark:bg-zinc-50" />
              Hari ini
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-xs border border-zinc-400 dark:border-zinc-600 bg-zinc-200 dark:bg-zinc-800"
              />
              Estimasi selesai (±{recommendedDays} hari)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-xs bg-zinc-950 dark:bg-zinc-50" />
              Dipilih
            </span>
          </div>
        </div>

        {/* Right: 24-Hour WIB Time Selection Column */}
        <div className="md:col-span-5 p-4 flex flex-col justify-between gap-4 bg-zinc-50/70 dark:bg-zinc-950/60">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200">
                <Clock aria-hidden="true" className="size-3.5 text-zinc-500" />
                <span>Jam Selesai (WIB)</span>
              </div>
              <span className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:text-zinc-400">
                24 Jam
              </span>
            </div>

            <div className="space-y-2.5">
              {TIME_GROUPS.map((grp) => (
                <div key={grp.label} className="space-y-1.5">
                  <span
                    className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${grp.badgeClass}`}
                  >
                    {grp.label}
                  </span>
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
                              ? 'border-zinc-950 bg-zinc-950 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-950 font-semibold shadow-xs'
                              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090b] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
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
            <div className="space-y-1.5 border-t border-zinc-200 dark:border-zinc-800 pt-2.5">
              <p className="font-mono text-[11px] text-zinc-500">Atur jam khusus (WIB)</p>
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
                <span className="font-mono text-xs text-zinc-500">:</span>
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
                <span className="font-mono text-[11px] text-zinc-500 pl-1">WIB</span>
              </div>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-zinc-500">
            Studio buka Senin–Sabtu 09.00–20.00 WIB. Pesanan di luar jam operasional diproses awal hari kerja berikutnya.
          </p>
        </div>
      </div>
    </div>
  );
}
