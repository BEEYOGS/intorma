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
    <section className="card space-y-3 p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      <ul className="space-y-2">
        {items.map((item) => {
          const isDone = Boolean(checked[item.id]);
          return (
            <li key={item.id}>
              <label className="flex cursor-pointer items-start gap-3 rounded-md border border-[var(--border)] bg-[var(--bg)] p-3 text-sm transition-colors hover:border-[var(--border-strong)]">
                <input
                  type="checkbox"
                  checked={isDone}
                  onChange={() => toggle(item.id)}
                  className="mt-0.5 size-4 accent-[var(--accent)]"
                />
                <span className={isDone ? 'line-through text-[var(--text-muted)]' : ''}>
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
          <h1 className="text-2xl font-semibold tracking-tight">Checklist Operasional Shift</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Progres harian tersimpan otomatis di perangkat ini ({doneCount}/{total} selesai).
          </p>
        </div>
        <button
          type="button"
          onClick={resetAll}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
        >
          <RotateCcw className="size-3.5" /> Reset Hari Ini
        </button>
      </div>

      <div className="card space-y-2 p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <CheckSquare className="size-4 text-[var(--accent)]" /> Progres Shift Hari Ini
          </span>
          <span className="font-mono font-semibold">{pct}%</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {renderGroup('Pembukaan Shift (Pagi)', openItems)}
        {renderGroup('Penutupan Shift (Sore/Malam)', closeItems)}
      </div>
    </NextAdminShell>
  );
}
