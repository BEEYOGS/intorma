import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from './d2-icons';
import { useFloatingPanel } from './useFloatingPanel';

interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FormField({
  id,
  label,
  hint,
  error,
  required,
  children,
  className = '',
}: FormFieldProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label
        htmlFor={id}
        className="flex items-center gap-1 text-xs font-medium text-[var(--v2-text-muted)]"
      >
        <span>{label}</span>
        {required && (
          <span className="text-[var(--v2-danger-fg)]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-[var(--v2-danger-fg)]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-[var(--v2-text-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}

const baseInputCls =
  'comfort-target w-full rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3.5 py-2.5 text-base sm:text-sm text-[var(--v2-text-base)] shadow-[var(--v2-elevation-input)] placeholder:text-[var(--v2-text-faint)] transition-[border-color,background-color,box-shadow] duration-150 ease-[var(--ease-out-console)] hover:border-[var(--v2-border-strong)] focus:border-[var(--v2-border-focus)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] disabled:opacity-50 disabled:cursor-not-allowed';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { hasError?: boolean }
>(function Input({ className = '', hasError, ...rest }, ref) {
  return (
    <input
      ref={ref}
      className={`${baseInputCls} ${
        hasError ? 'border-[var(--v2-danger-border)] focus:border-[var(--v2-danger-border)] focus-visible:outline-[var(--v2-danger-fg)]' : ''
      } ${className}`}
      {...rest}
    />
  );
});

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { hasError?: boolean }
>(function Textarea({ className = '', hasError, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      className={`${baseInputCls} min-h-24 resize-y ${
        hasError ? 'border-[var(--v2-danger-border)] focus:border-[var(--v2-danger-border)] focus:ring-[var(--v2-danger-fg)]/15' : ''
      } ${className}`}
      {...rest}
    />
  );
});

export interface GeistSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

function extractOptionsFromChildren(children: React.ReactNode): GeistSelectOption[] {
  const list: GeistSelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === 'option') {
      const props = child.props as {
        value?: string | number;
        disabled?: boolean;
        children?: React.ReactNode;
      };
      const val = props.value !== undefined ? String(props.value) : String(props.children ?? '');
      const lbl =
        typeof props.children === 'string' || typeof props.children === 'number'
          ? String(props.children)
          : React.Children.toArray(props.children)
              .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : ''))
              .join('');
      list.push({ value: val, label: lbl || val, disabled: props.disabled });
    } else if (child.type === React.Fragment) {
      const fragProps = child.props as { children?: React.ReactNode };
      list.push(...extractOptionsFromChildren(fragProps.children));
    }
  });
  return list;
}

export interface GeistSelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'size'> {
  hasError?: boolean;
  prefixIcon?: React.ReactNode;
  size?: 'sm' | 'md';
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  onValueChange?: (value: string) => void;
  options?: GeistSelectOption[];
}

/**
 * Custom Vercel Geist Dropdown Kit:
 * Zero native browser `<select>` popups or default focus outlines.
 * Drop-in compatible with `<Select value={...} onChange={(e) => ...}><option .../></Select>`.
 */
export const Select = React.forwardRef<HTMLButtonElement, GeistSelectProps>(function Select(
  {
    className = '',
    hasError,
    prefixIcon,
    size = 'md',
    value,
    defaultValue,
    disabled,
    id,
    name,
    children,
    options: explicitOptions,
    onChange,
    onValueChange,
    'aria-label': ariaLabel,
  },
  ref,
) {
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;
  const [open, setOpen] = useState(false);
  const [internalVal, setInternalVal] = useState(() =>
    defaultValue !== undefined ? String(defaultValue) : '',
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const position = useFloatingPanel(open, containerRef, panelRef, 140);

  const parsedOptions = useMemo(
    () => explicitOptions ?? extractOptionsFromChildren(children),
    [explicitOptions, children],
  );

  const currentValue =
    value !== undefined
      ? String(value)
      : internalVal || (parsedOptions[0]?.value ?? '');

  const selectedOption =
    parsedOptions.find((o) => o.value === currentValue) ?? parsedOptions[0];

  const [highlightIndex, setHighlightIndex] = useState(() => {
    const idx = parsedOptions.findIndex((o) => o.value === currentValue);
    return idx >= 0 ? idx : 0;
  });

  useEffect(() => {
    const idx = parsedOptions.findIndex((o) => o.value === currentValue);
    if (idx >= 0) setHighlightIndex(idx);
  }, [currentValue, parsedOptions, open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const commitValue = (nextVal: string) => {
    if (value === undefined) setInternalVal(nextVal);
    onValueChange?.(nextVal);
    if (onChange) {
      const syntheticEvent = {
        target: { value: nextVal, name: name ?? '', id: id ?? '' },
        currentTarget: { value: nextVal, name: name ?? '', id: id ?? '' },
      } as unknown as React.ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((prev) => (prev + 1) % Math.max(1, parsedOptions.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((prev) =>
        prev <= 0 ? Math.max(0, parsedOptions.length - 1) : prev - 1,
      );
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const targetOpt = parsedOptions[highlightIndex];
      if (targetOpt && !targetOpt.disabled) {
        commitValue(targetOpt.value);
      }
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const paddingCls = size === 'sm' ? 'h-8 px-2.5 text-xs' : 'comfort-target px-3.5 py-2.5 text-sm';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {name && <input type="hidden" name={name} value={currentValue} />}
      <button
        ref={ref}
        id={id}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2 rounded-md border bg-[var(--v2-bg-base)] text-left font-medium text-[var(--v2-text-base)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${paddingCls} ${
          hasError
            ? 'border-[var(--v2-danger-border)]'
            : open
              ? 'border-[var(--v2-border-focus)]'
              : 'border-[var(--v2-border-base)] hover:border-[var(--v2-border-strong)]'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {prefixIcon && (
            <span aria-hidden="true" className="shrink-0 text-[var(--v2-text-muted)]">
              {prefixIcon}
            </span>
          )}
          <span className="truncate">{selectedOption?.label ?? 'Pilih...'}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 text-[var(--v2-text-muted)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--v2-text-accent)]' : ''
          }`}
        />
      </button>

      {open &&
        createPortal(
        <div
          ref={panelRef}
          id={listboxId}
          role="listbox"
          data-floating-panel="select"
          onClick={(e) => e.stopPropagation()}
          style={
            position
              ? { top: position.top, left: position.left, width: position.width }
              : { top: 0, left: 0, visibility: 'hidden' }
          }
          className="fixed z-[80] max-h-[min(15rem,48dvh)] overflow-y-auto overscroll-contain rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-1 shadow-[var(--v2-elevation-floating)]"
        >
          {parsedOptions.map((opt, idx) => {
            const isSelected = opt.value === currentValue;
            const isHighlighted = idx === highlightIndex;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                onMouseEnter={() => setHighlightIndex(idx)}
                onClick={() => !opt.disabled && commitValue(opt.value)}
                className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors ${
                  size === 'sm' ? 'text-xs' : 'text-sm'
                } ${
                  opt.disabled
                    ? 'opacity-40 cursor-not-allowed'
                    : isSelected
                      ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] font-semibold cursor-pointer'
                      : isHighlighted
                        ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] cursor-pointer'
                        : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] cursor-pointer'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check aria-hidden="true" className="size-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>,
        document.body,
        )}
    </div>
  );
});
