import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Search, X } from 'lucide-react';
import { priceLabel } from '../../lib/pricing';
import { ServiceIllustration } from './ServiceIllustration';
import { Popover, PopoverAnchor, PopoverContent } from './shadcn/popover';
import type { Service, ServiceCategory } from '../../lib/types';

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
    activeClass: 'bg-[image:var(--gradient-brand)] text-[var(--on-accent)] border-[var(--accent)]',
  },
  {
    key: 'design',
    label: 'Desain',
    activeClass: 'bg-[image:var(--gradient-brand)] text-[var(--on-accent)] border-[var(--accent)]',
  },
  {
    key: 'print',
    label: 'Cetak',
    activeClass: 'bg-[var(--success)] text-[var(--on-status)] border-[var(--success)]',
  },
  {
    key: 'other',
    label: 'Konsultasi',
    activeClass: 'bg-[image:var(--gradient-brand)] text-[var(--on-accent)] border-[var(--accent)]',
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
    badgeClass: 'border-[var(--accent)]/30 bg-[image:var(--gradient-brand)]/12 text-[var(--accent)] dark:text-[var(--accent)]',
    iconBoxClass: 'border-[var(--accent)]/25 bg-[image:var(--gradient-brand)]/8',
  },
  print: {
    title: 'Cetak & Produksi',
    shortBadge: 'Cetak',
    badgeClass: 'border-[var(--success)]/30 bg-[var(--success)]/12 text-[var(--success-fg)]',
    iconBoxClass: 'border-[var(--success)]/25 bg-[var(--success)]/8',
  },
  other: {
    title: 'Konsultasi',
    shortBadge: 'Konsultasi',
    badgeClass: 'border-[var(--accent)]/30 bg-[image:var(--gradient-brand)]/12 text-[var(--accent)] dark:text-[var(--accent)]',
    iconBoxClass: 'border-[var(--accent)]/25 bg-[image:var(--gradient-brand)]/8',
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
  const triggerRef = useRef<HTMLButtonElement>(null);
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
    <Popover open={open} onOpenChange={setOpen}>
      <div className={`relative ${open ? 'z-50' : 'z-20'} ${className}`}>
        <PopoverAnchor asChild>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleListKeyDown}
        className={`comfort-target flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
          open
            ? 'border-[var(--accent)] bg-[var(--bg)] ring-2 ring-[var(--accent)]/20'
            : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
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
                className="size-full text-[var(--text-primary)]"
              />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {selectedService?.name || 'Pilih layanan'}
            </p>
            {selectedService && (
              <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-secondary)]">
                {selectedMeta.shortBadge} · Estimasi ± {selectedService.days} hari
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedService && (
            <span className="hidden sm:inline font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
              {priceLabel(selectedService)}
            </span>
          )}
          <ChevronsUpDown aria-hidden="true" className="size-4 text-[var(--text-muted)] shrink-0" />
        </div>
      </button>
        </PopoverAnchor>

      <PopoverContent
        aria-label="Pilih layanan"
        align="start"
        sideOffset={8}
        collisionPadding={{ top: 76, bottom: 12, left: 12, right: 12 }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
        className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] shadow-[0_24px_60px_-10px_rgba(0,0,0,0.6)]"
      >
        <div id={listboxId} role="listbox" aria-label="Daftar layanan studio">
          {/* Search Bar & Category Filter */}
          <div className="border-b border-[var(--border)] p-3 space-y-2.5 bg-[var(--bg-subtle)]">
            <div className="relative flex items-center">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 size-3.5 text-[var(--accent)]"
              />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleListKeyDown}
                placeholder="Cari layanan desain, spanduk, stiker..."
                aria-label="Cari layanan"
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-8 pr-8 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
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
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-[var(--accent)] bg-[image:var(--gradient-brand)] text-[var(--on-accent)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[10px] opacity-75 tabular-nums">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Grouped Listbox */}
          <div className="max-h-[min(270px,22vh)] overflow-y-auto overscroll-contain p-2 space-y-3 sm:max-h-[270px]">
            {grouped.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-2">
                <p className="text-xs text-[var(--text-muted)]">
                  Tidak ada layanan yang cocok dengan “{query}”.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCatFilter('all');
                  }}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Tampilkan semua layanan
                </button>
              </div>
            ) : (
              grouped.map((group) => (
                <div key={group.category} className="space-y-1">
                  <div className="flex items-center justify-between px-2.5 py-1 border-b border-[var(--border)]">
                    <span className="font-mono text-[11px] font-medium text-[var(--text-primary)]">
                      {group.meta.title}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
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
                        className={`flex w-full items-center justify-between gap-3 rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[var(--accent)]/45 bg-[image:var(--gradient-brand)]/10 text-[var(--text-primary)]'
                            : isHighlighted
                              ? 'border-[var(--border)] bg-[var(--surface-hover)] text-[var(--text-primary)]'
                              : 'border-transparent text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div
                            className={`flex size-8 shrink-0 items-center justify-center rounded-md border p-1 ${group.meta.iconBoxClass}`}
                          >
                            <ServiceIllustration
                              service={svc}
                              framed={false}
                              className="size-full text-[var(--text-primary)]"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-medium">{svc.name}</p>
                              <span className="hidden sm:inline font-mono text-[10px] text-[var(--text-muted)] shrink-0 tabular-nums">
                                ±{svc.days}h
                              </span>
                            </div>
                            <p className="truncate text-[11px] text-[var(--text-secondary)]">{svc.blurb}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                            {priceLabel(svc)}
                          </span>
                          {isSelected && (
                            <Check aria-hidden="true" className="size-3.5 text-[var(--accent)]" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Popover Footer */}
          <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-[10px] text-[var(--text-muted)]">
            <span>{filteredServices.length} layanan ditampilkan</span>
            <span>↑↓ Pilih · Enter Konfirmasi · Esc Tutup</span>
          </div>
        </div>
      </PopoverContent>
      </div>
    </Popover>
  );
}
