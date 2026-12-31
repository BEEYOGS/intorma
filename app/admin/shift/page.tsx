'use client';

import { useEffect, useState } from 'react';
import { CheckSquare, RotateCcw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { checklistByShift } from '../../../src/lib/shift-checklist';

function storageKeyToday(): string {
  return `intorma-shift-${new Date().toISOString().slice(0, 10)}`;
}

export default function AdminShiftPage() {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const openItems = checklistByShift('open');
  const closeItems = checklistByShift('close');
  const total = openItems.length + closeItems.length;
  const doneCount = [...openItems, ...closeItems].filter((i) => checked[i.id]).length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKeyToday());
      if (raw) setChecked(JSON.parse(raw) as Record<string, boolean>);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggle = (id: string) => {
    setChecked((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(storageKeyToday(), JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const resetAll = () => {
    setChecked({});
    try {
      window.localStorage.removeItem(storageKeyToday());
    } catch {
      // ignore
    }
  };

  const renderGroup = (title: string, items: typeof openItems) => (
    <section className="oc-card space-y-3 p-5">
      <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">{title}</h2>
      <ul className="space-y-1.5">
        {items.map((item) => {
          const isDone = Boolean(checked[item.id]);
          return (
            <li key={item.id}>
              <label className="flex cursor-pointer items-start gap-3 rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-xs transition-colors hover:border-[var(--v2-border-strong)]">
                <input
                  type="checkbox"
                  checked={isDone}
                  onChange={() => toggle(item.id)}
                  className="mt-0.5 size-4 accent-[var(--v2-bg-accent)]"
                />
                <span
                  className={
                    isDone ? 'line-through text-[var(--v2-text-faint)]' : 'text-[var(--v2-text-base)]'
                  }
                >
                  {item.label}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <NextAdminShell title="Checklist Shift">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Checklist Operasional Shift
          </h1>
          <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
            Progres harian tersimpan otomatis di perangkat ini ({doneCount}/{total} selesai).
          </p>
        </div>
        <button
          type="button"
          onClick={resetAll}
          className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
        >
          <RotateCcw className="size-3.5" /> Reset Hari Ini
        </button>
      </div>

      <div className="oc-card space-y-2 p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--v2-text-base)]">
            <CheckSquare className="size-4 text-[var(--v2-text-accent)]" /> Progres Shift Hari Ini
          </span>
          <span className="font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">
            {pct}%
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-02)]">
          <div
            className="h-full rounded-[2px] bg-[var(--v2-bg-accent)] transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {renderGroup('Pembukaan Shift (Pagi)', openItems)}
        {renderGroup('Penutupan Shift (Sore/Malam)', closeItems)}
      </div>
    </NextAdminShell>
  );
}
