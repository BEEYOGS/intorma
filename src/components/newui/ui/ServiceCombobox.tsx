import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Search, X } from 'lucide-react';
import { priceLabel } from '../../../lib/newui/pricing';
import { ServiceIllustration } from './ServiceIllustration';
import type { Service, ServiceCategory } from '../../../lib/newui/types';

interface ServiceComboboxProps {
  id?: string;
  services: Service[];
  value: string;
  onChange: (serviceId: string) => void;
  className?: string;
}

const CATEGORY_TABS: Array<{
  key: 'all' | ServiceCategory;
  label: string;
  activeClass: string;
}> = [
  {
    key: 'all',
    label: 'Semua',
    activeClass: 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 border-zinc-950 dark:border-zinc-100',
  },
  {
    key: 'design',
    label: 'Desain',
    activeClass: 'bg-sky-500 text-white border-sky-500',
  },
  {
    key: 'print',
    label: 'Cetak',
    activeClass: 'bg-emerald-500 text-zinc-950 border-emerald-500',
  },
  {
    key: 'other',
    label: 'Konsultasi',
    activeClass: 'bg-violet-500 text-white border-violet-500',
  },
];

const CATEGORY_META: Record<
  ServiceCategory,
  {
    title: string;
    shortBadge: string;
    badgeClass: string;
    iconBoxClass: string;
  }
> = {
  design: {
    title: 'Desain & Kreatif',
    shortBadge: 'Desain',
    badgeClass: 'border-sky-500/30 bg-sky-500/12 text-sky-600 dark:text-sky-300',
    iconBoxClass: 'border-sky-500/25 bg-sky-500/8',
  },
  print: {
    title: 'Cetak & Produksi',
    shortBadge: 'Cetak',
    badgeClass: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    iconBoxClass: 'border-emerald-500/25 bg-emerald-500/8',
  },
  other: {
    title: 'Konsultasi',
    shortBadge: 'Konsultasi',
    badgeClass: 'border-violet-500/30 bg-violet-500/12 text-violet-600 dark:text-violet-300',
    iconBoxClass: 'border-violet-500/25 bg-violet-500/8',
  },
};

export function ServiceCombobox({
  id,
  services,
  value,
  onChange,
  className = '',
}: ServiceComboboxProps) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | ServiceCategory>('all');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const selectedService = useMemo(
    () => services.find((s) => s.id === value) ?? services[0],
    [services, value],
  );

  const categoryCounts = useMemo(
    () => ({
      all: services.length,
      design: services.filter((s) => s.category === 'design').length,
      print: services.filter((s) => s.category === 'print').length,
      other: services.filter((s) => s.category === 'other').length,
    }),
    [services],
  );

  const availableTabs = useMemo(
    () =>
      CATEGORY_TABS.filter(
        (t) => t.key === 'all' || categoryCounts[t.key] > 0,
      ),
    [categoryCounts],
  );

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((svc) => {
      if (catFilter !== 'all' && svc.category !== catFilter) return false;
      if (!q) return true;
      return (
        svc.name.toLowerCase().includes(q) ||
        svc.blurb.toLowerCase().includes(q) ||
        svc.id.toLowerCase().includes(q)
      );
    });
  }, [services, query, catFilter]);

  const grouped = useMemo(() => {
    const order: ServiceCategory[] = ['design', 'print', 'other'];
    return order
      .map((cat) => ({
        category: cat,
        meta: CATEGORY_META[cat],
        items: filteredServices.filter((s) => s.category === cat),
      }))
      .filter((g) => g.items.length > 0);
  }, [filteredServices]);

  const flatOptions = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  useEffect(() => {
    if (!open) return;
    const selectedIdx = flatOptions.findIndex((s) => s.id === value);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [open, flatOptions, value]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      searchRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = optionRefs.current[highlightedIndex];
    if (el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex, open]);

  const handleSelect = (serviceId: string) => {
    onChange(serviceId);
    setOpen(false);
    setQuery('');
  };

  const handleListKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatOptions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % flatOptions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatOptions.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + flatOptions.length) % flatOptions.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatOptions[highlightedIndex];
      if (target) handleSelect(target.id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  let optionCursor = 0;
  const selectedMeta = selectedService ? CATEGORY_META[selectedService.category] : CATEGORY_META.design;

  return (
    <div ref={rootRef} className={`relative ${open ? 'z-50' : 'z-20'} ${className}`}>
      <button
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleListKeyDown}
        className={`comfort-target flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
          open
            ? 'border-[#0070f3] bg-white dark:bg-[#09090b] ring-2 ring-[#0070f3]/20'
            : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-zinc-300 dark:hover:border-zinc-700'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          {selectedService && (
            <div
              className={`flex size-9 shrink-0 items-center justify-center rounded-md border p-1.5 ${selectedMeta.iconBoxClass}`}
            >
              <ServiceIllustration
                service={selectedService}
                framed={false}
                className="size-full text-zinc-800 dark:text-zinc-100"
              />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                {selectedService?.name || 'Pilih layanan'}
              </p>
              {selectedService && (
                <span
                  className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-2xs font-medium ${selectedMeta.badgeClass}`}
                >
                  {selectedMeta.shortBadge}
                </span>
              )}
            </div>
            {selectedService && (
              <p className="mt-0.5 truncate font-mono text-2xs text-zinc-500">
                Estimasi Â± {selectedService.days} hari
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedService && (
            <span className="hidden sm:inline rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 py-1 font-mono text-xs font-medium tabular-nums text-zinc-800 dark:text-zinc-200">
              {priceLabel(selectedService)}
            </span>
          )}
          <ChevronsUpDown aria-hidden="true" className="size-4 text-zinc-400 shrink-0" />
        </div>
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Daftar layanan studio"
          className="absolute left-0 right-0 z-50 mt-2 overflow-hidden rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0c0c10] shadow-[0_24px_60px_-10px_rgba(0,0,0,0.65)] ring-1 ring-black/5 dark:ring-white/10"
        >
          {/* Search Bar & Color-Coded Category Filter */}
          <div className="border-b border-zinc-200 dark:border-zinc-800 p-3 space-y-2.5 bg-zinc-50/90 dark:bg-zinc-950">
            <div className="relative flex items-center">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 size-3.5 text-[#0070f3]"
              />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleListKeyDown}
                placeholder="Cari layanan desain, spanduk, stiker..."
                aria-label="Cari layanan"
                className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090b] pl-8 pr-8 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-[#0070f3] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-2 rounded p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter kategori">
              {availableTabs.map((tab) => {
                const active = catFilter === tab.key;
                const count = categoryCounts[tab.key];
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCatFilter(tab.key)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-2xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? tab.activeClass
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-2xs opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Grouped Listbox */}
          <div className="max-h-[270px] overflow-y-auto overscroll-contain p-2 space-y-2.5">
            {grouped.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-2">
                <p className="text-xs text-zinc-500">
                  Tidak ada layanan yang cocok dengan â€œ{query}â€.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCatFilter('all');
                  }}
                  className="text-xs font-medium text-[#0070f3] hover:underline cursor-pointer"
                >
                  Tampilkan semua layanan
                </button>
              </div>
            ) : (
              grouped.map((group) => (
                <div key={group.category} className="space-y-1">
                  <div className="flex items-center justify-between px-2 py-0.5">
                    <span
                      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-2xs font-semibold uppercase tracking-wider ${group.meta.badgeClass}`}
                    >
                      {group.meta.title}
                    </span>
                    <span className="font-mono text-2xs text-zinc-500">
                      {group.items.length} layanan
                    </span>
                  </div>

                  {group.items.map((svc) => {
                    const flatIdx = optionCursor++;
                    const isSelected = svc.id === value;
                    const isHighlighted = flatIdx === highlightedIndex;
                    return (
                      <button
                        key={svc.id}
                        ref={(el) => {
                          optionRefs.current[flatIdx] = el;
                        }}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setHighlightedIndex(flatIdx)}
                        onClick={() => handleSelect(svc.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#0070f3]/45 bg-[#0070f3]/10 text-zinc-950 dark:text-zinc-50'
                            : isHighlighted
                              ? 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50'
                              : 'border-transparent text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-zinc-900/70'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div
                            className={`flex size-8 shrink-0 items-center justify-center rounded-md border p-1 ${group.meta.iconBoxClass}`}
                          >
                            <ServiceIllustration
                              service={svc}
                              framed={false}
                              className="size-full text-zinc-800 dark:text-zinc-200"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-medium">{svc.name}</p>
                              <span className="hidden sm:inline font-mono text-2xs text-zinc-500 shrink-0">
                                Â±{svc.days}h
                              </span>
                            </div>
                            <p className="truncate text-2xs text-zinc-500">{svc.blurb}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-0.5 font-mono text-2xs tabular-nums text-zinc-700 dark:text-zinc-300">
                            {priceLabel(svc)}
                          </span>
                          {isSelected && (
                            <Check aria-hidden="true" className="size-3.5 text-[#0070f3]" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Crisp Popover Footer Boundary */}
          <div className="flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 font-mono text-2xs text-zinc-500">
            <span>{filteredServices.length} layanan ditampilkan</span>
            <span>â†‘â†“ Pilih Â· Enter Konfirmasi Â· Esc Tutup</span>
          </div>
        </div>
      )}
    </div>
  );
}

