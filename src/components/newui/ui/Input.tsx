import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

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
        className="flex items-center gap-1 text-xs font-medium text-zinc-700 dark:text-zinc-300"
      >
        <span>{label}</span>
        {required && (
          <span className="text-red-500" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>
      ) : null}
    </div>
  );
}

const baseInputCls =
  'comfort-target w-full rounded-md rounded-bl-[2px] border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 transition-colors focus:border-zinc-500 dark:focus:border-zinc-500 focus:ring-2 focus:ring-zinc-900/10 dark:focus:ring-zinc-100/10 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { hasError?: boolean }
>(function Input({ className = '', hasError, ...rest }, ref) {
  return (
    <input
      ref={ref}
      className={`${baseInputCls} ${
        hasError ? 'border-red-500 focus:border-red-500 focus:ring-red-500/15' : ''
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
        hasError ? 'border-red-500 focus:border-red-500 focus:ring-red-500/15' : ''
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
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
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
        className={`flex w-full items-center justify-between gap-2 rounded-md rounded-bl-[2px] border bg-white dark:bg-zinc-950 text-left font-medium text-zinc-900 dark:text-zinc-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${paddingCls} ${
          hasError
            ? 'border-red-500'
            : open
              ? 'border-zinc-400 dark:border-zinc-500 ring-2 ring-zinc-900/10 dark:ring-zinc-100/10'
              : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {prefixIcon && (
            <span aria-hidden="true" className="shrink-0 text-zinc-500 dark:text-zinc-400">
              {prefixIcon}
            </span>
          )}
          <span className="truncate">{selectedOption?.label ?? 'Pilih...'}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 text-zinc-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-zinc-700 dark:text-zinc-200' : ''
          }`}
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="intorma-frame absolute left-0 right-0 z-50 mt-1.5 min-w-[140px] max-h-60 overflow-y-auto border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0c0c0e] p-1 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.45)]"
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
                className={`flex w-full items-center justify-between gap-2 rounded-md rounded-bl-[2px] px-2.5 py-2 text-left transition-colors ${
                  size === 'sm' ? 'text-xs' : 'text-sm'
                } ${
                  opt.disabled
                    ? 'opacity-40 cursor-not-allowed'
                    : isSelected
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-medium cursor-pointer'
                      : isHighlighted
                        ? 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-950 dark:text-zinc-100 cursor-pointer'
                        : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 cursor-pointer'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check aria-hidden="true" className="size-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});
