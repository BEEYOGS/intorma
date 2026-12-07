"use client";

import { Check, ChevronDown } from "lucide-react";
import * as React from "react";
import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export type SelectMenuOption = {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
};

type MenuPosition = { top: number; left: number; width: number; maxHeight: number };

type NativeOptionProps = {
  value?: string | number;
  label?: string;
  disabled?: boolean;
  children?: ReactNode;
};

function optionText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(optionText).join("");
  if (React.isValidElement<{ children?: ReactNode }>(node)) return optionText(node.props.children);
  return "";
}

function optionsFromChildren(children: ReactNode): SelectMenuOption[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (!React.isValidElement<NativeOptionProps>(child) || child.type !== "option") return [];
    const label = child.props.label ?? optionText(child.props.children).trim();
    return [{
      value: String(child.props.value ?? label),
      label,
      disabled: child.props.disabled,
    }];
  });
}

export function SelectMenu({
  label,
  value,
  defaultValue,
  onChange,
  options: suppliedOptions,
  children,
  disabled = false,
  id,
  name,
  className,
  containerClassName,
  "aria-label": ariaLabel,
}: {
  label?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  options?: SelectMenuOption[];
  children?: ReactNode;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
  containerClassName?: string;
  "aria-label"?: string;
}) {
  const childOptions = useMemo(() => optionsFromChildren(children), [children]);
  const options = suppliedOptions ?? childOptions;
  const initialValue = defaultValue ?? options.find((option) => !option.disabled)?.value ?? "";
  const generated = useId().replace(/:/g, "");
  const baseId = id ?? `select-${generated}`;
  const listboxId = `${baseId}-listbox`;
  const labelId = `${baseId}-label`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const [uncontrolledValue, setUncontrolledValue] = useState(initialValue);
  const selectedValue = value ?? uncontrolledValue;
  const hasOptions = options.some((option) => !option.disabled);
  const [activeIndex, setActiveIndex] = useState(() => {
    const selectedIndex = options.findIndex((option) => option.value === selectedValue && !option.disabled);
    return selectedIndex >= 0 ? selectedIndex : options.findIndex((option) => !option.disabled);
  });

  const selected = options.find((option) => option.value === selectedValue);
  const activeDescendant = open && options[activeIndex] ? `${baseId}-option-${activeIndex}` : undefined;

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    setMenuPosition(null);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  const positionMenu = useCallback(() => {
    const anchor = buttonRef.current?.getBoundingClientRect();
    if (!anchor) return;
    const desiredHeight = Math.min(240, options.length * 48 + 10);
    const spaceBelow = window.innerHeight - anchor.bottom - 8;
    const spaceAbove = anchor.top - 8;
    const placeAbove = spaceBelow < desiredHeight && spaceAbove > spaceBelow;
    const maxHeight = Math.max(80, Math.min(desiredHeight, placeAbove ? spaceAbove : spaceBelow));
    const width = Math.min(anchor.width, window.innerWidth - 16);
    const left = Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8));
    const top = placeAbove
      ? Math.max(8, anchor.top - maxHeight - 4)
      : Math.min(anchor.bottom + 4, window.innerHeight - maxHeight - 8);
    setMenuPosition({ top, left, width, maxHeight });
  }, [options.length]);

  const commit = useCallback(
    (option: SelectMenuOption) => {
      if (option.disabled) return;
      if (value === undefined) setUncontrolledValue(option.value);
      onChange?.(option.value);
      close();
    },
    [close, onChange, value],
  );

  useEffect(() => {
    const index = options.findIndex((option) => option.value === selectedValue && !option.disabled);
    if (index >= 0) setActiveIndex(index);
    else {
      setActiveIndex(options.findIndex((option) => !option.disabled));
    }
  }, [options, selectedValue]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !listboxRef.current?.contains(target)) close(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [close, open]);

  useEffect(() => {
    if (!open) return;
    positionMenu();
    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(positionMenu);
    if (buttonRef.current) observer?.observe(buttonRef.current);
    return () => {
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
      observer?.disconnect();
    };
  }, [open, positionMenu]);

  useEffect(() => {
    const form = rootRef.current?.closest("form");
    if (!form) return;
    const onReset = () => {
      window.setTimeout(() => {
        setOpen(false);
        if (value === undefined) setUncontrolledValue(initialValue);
        else onChange?.(initialValue);
      }, 0);
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [initialValue, onChange, value]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex, menuPosition, open]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || !hasOptions) return;
    const enabledIndexes = options.flatMap((option, index) => option.disabled ? [] : [index]);
    const moveActive = (direction: 1 | -1) => {
      const current = enabledIndexes.indexOf(activeIndex);
      const next = current < 0
        ? (direction === 1 ? 0 : enabledIndexes.length - 1)
        : (current + direction + enabledIndexes.length) % enabledIndexes.length;
      setActiveIndex(enabledIndexes[next]);
    };

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        const index = options.findIndex((option) => option.value === selectedValue && !option.disabled);
        setActiveIndex(index >= 0 ? index : enabledIndexes[0]);
        setOpen(true);
        return;
      }
      moveActive(event.key === "ArrowDown" ? 1 : -1);
      return;
    }

    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex(event.key === "Home" ? enabledIndexes[0] : enabledIndexes[enabledIndexes.length - 1]);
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
    <div ref={rootRef} className={`relative min-w-0 ${containerClassName ?? ""}`}>
      {name && <input type="hidden" name={name} value={selectedValue} disabled={disabled || !hasOptions} />}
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
        aria-label={ariaLabel}
        disabled={disabled || !hasOptions}
        onClick={() => {
          if (open) {
            close();
            return;
          }
          const index = options.findIndex((option) => option.value === selectedValue && !option.disabled);
          setActiveIndex(index >= 0 ? index : options.findIndex((option) => !option.disabled));
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-tag-sm border border-line bg-panel px-3.5 py-2.5 text-left text-base text-ink transition-colors hover:border-[var(--border-2)] focus-visible:border-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0070f3] disabled:cursor-not-allowed disabled:opacity-50 ${className ?? ""}`}
      >
        <span className="min-w-0 text-left">
          <span className="block truncate font-medium">{selected?.label ?? "Pilih opsi"}</span>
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
        menuPosition
          ? createPortal(
              <div
                ref={listboxRef}
                id={listboxId}
                role="listbox"
                aria-labelledby={label ? labelId : baseId}
                aria-activedescendant={activeDescendant}
                className="overflow-y-auto overscroll-contain rounded-tag-sm border border-line bg-panel p-1 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)]"
                style={{
                  position: "fixed",
                  top: menuPosition.top,
                  left: menuPosition.left,
                  width: menuPosition.width,
                  maxHeight: menuPosition.maxHeight,
                  zIndex: 55,
                }}
              >
                {options.map((option, index) => {
                  const isSelected = option.value === selectedValue;
                  const isActive = index === activeIndex;
                  return (
                    <div
                      key={`${option.value}-${index}`}
                      id={`${baseId}-option-${index}`}
                      ref={(node) => {
                        optionRefs.current[index] = node;
                      }}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={option.disabled || undefined}
                      onMouseEnter={() => {
                        if (!option.disabled) setActiveIndex(index);
                      }}
                      onClick={() => commit(option)}
                      className={`flex min-h-12 items-center gap-2 rounded-tag-sm border px-3 py-2 text-base transition-colors ${
                        option.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
                      } ${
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
              </div>,
              document.body,
            )
          : null
      )}
    </div>
  );
}
