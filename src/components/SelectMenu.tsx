"use client";

import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export type SelectMenuOption = {
  value: string;
  label: string;
  description?: string;
};

/**
 * Dropdown tanpa `<select>`: tombol combobox memegang fokus, daftar memakai
 * role=listbox/option dan aria-activedescendant. Dipakai di sheet unduhan.
 */
export function SelectMenu({
  label,
  value,
  onChange,
  options,
  disabled = false,
  id,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectMenuOption[];
  disabled?: boolean;
  id?: string;
}) {
  const generated = useId().replace(/:/g, "");
  const baseId = id ?? `select-${generated}`;
  const listboxId = `${baseId}-listbox`;
  const labelId = `${baseId}-label`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() => {
    const index = options.findIndex((option) => option.value === value);
    return index >= 0 ? index : 0;
  });

  const hasOptions = options.length > 0;
  const selected = options.find((option) => option.value === value);
  const activeDescendant =
    open && options[activeIndex] ? `${baseId}-option-${options[activeIndex].value.replace(/[^a-zA-Z0-9_-]/g, "-")}` : undefined;

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  const commit = useCallback(
    (option: SelectMenuOption) => {
      onChange(option.value);
      close();
    },
    [close, onChange],
  );

  useEffect(() => {
    const index = options.findIndex((option) => option.value === value);
    setActiveIndex(index >= 0 ? index : 0);
  }, [options, value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [close, open]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex, open]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || !hasOptions) return;
    const last = options.length - 1;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        const index = options.findIndex((option) => option.value === value);
        setActiveIndex(index >= 0 ? index : 0);
        setOpen(true);
        return;
      }
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((current) => (current + direction + options.length) % options.length);
      return;
    }

    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex(event.key === "Home" ? 0 : last);
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (options[activeIndex]) commit(options[activeIndex]);
      return;
    }

    if (event.key === "Escape") {
      if (!open) return;
      event.preventDefault();
      // Jangan sampai sheet induk ikut menutup saat dropdown ditutup.
      event.stopPropagation();
      close();
      return;
    }

    if (event.key === "Tab" && open) close(false);
  }

  return (
    <div ref={rootRef} className="relative min-w-0">
      {label && (
        <span id={labelId} className="label">
          {label}
        </span>
      )}
      <button
        id={baseId}
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={activeDescendant}
        aria-labelledby={label ? labelId : undefined}
        disabled={disabled || !hasOptions}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={onKeyDown}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-tag-sm border border-line bg-panel px-3.5 py-2.5 text-base text-ink transition-colors hover:border-[var(--border-2)] focus-visible:border-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0070f3] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="min-w-0 text-left">
          <span className="block truncate font-medium">{selected?.label ?? "Pilih platform"}</span>
          {selected?.description && (
            <span className="mt-0.5 block truncate text-xs text-mute">{selected.description}</span>
          )}
        </span>
        <ChevronDown
          aria-hidden
          className={`size-4 shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && hasOptions && (
        <div
          id={listboxId}
          role="listbox"
          aria-labelledby={label ? labelId : baseId}
          aria-activedescendant={activeDescendant}
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-20 max-h-60 overflow-y-auto overscroll-contain rounded-tag-sm border border-line bg-panel p-1 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)]"
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            const isActive = index === activeIndex;
            return (
              <div
                key={option.value}
                id={`${baseId}-option-${option.value.replace(/[^a-zA-Z0-9_-]/g, "-")}`}
                ref={(node) => {
                  optionRefs.current[index] = node;
                }}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => commit(option)}
                className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-tag-sm border px-3 py-2 text-base transition-colors ${
                  isActive ? "border-accent/50 bg-white/[0.06]" : "border-transparent hover:bg-white/[0.04]"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{option.label}</span>
                  {option.description && (
                    <span className="mt-0.5 block text-xs leading-4 text-mute">{option.description}</span>
                  )}
                </span>
                {isSelected && <Check aria-hidden className="size-4 shrink-0 text-accent-strong" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
