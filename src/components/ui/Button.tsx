import React from 'react';
import { Loader2 } from './d2-icons';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: React.ReactNode;
}

/** Tombol aksi utama memakai tinta monokrom dan token tema bersama. */
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)] border-[0.5px] border-transparent shadow-[var(--v2-elevation-button-contrast)] hover:bg-[var(--v2-bg-button-contrast-hover)] active:translate-y-[0.5px] disabled:hover:bg-[var(--v2-bg-button-contrast)]',
  secondary:
    'bg-[var(--v2-bg-button-neutral)] text-[var(--v2-text-base)] border-[0.5px] border-[var(--v2-border-base)] shadow-[var(--v2-elevation-button-neutral)] hover:bg-[var(--v2-bg-button-neutral-hover)] hover:border-[var(--v2-border-strong)] active:translate-y-[0.5px]',
  ghost:
    'bg-transparent text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)] hover:bg-[var(--v2-sidebar-hover)] border-[0.5px] border-transparent',
  danger:
    'bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)] border-[0.5px] border-[var(--v2-danger-border)] hover:brightness-110 active:translate-y-[0.5px]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-xs',
  md: 'min-h-10 px-4 py-2 text-sm',
  lg: 'min-h-12 px-6 py-3 text-sm',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`comfort-target inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-[6px] font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-[var(--ease-out-console)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export function IconButton({
  label,
  variant = 'ghost',
  size = 'md',
  className = '',
  children,
  type = 'button',
  ...rest
}: IconButtonProps) {
  const sizeCls = size === 'sm' ? 'size-9' : 'size-10';
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`comfort-target inline-flex items-center justify-center shrink-0 rounded-[6px] transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out-console)] disabled:opacity-50 cursor-pointer ${VARIANT_CLASSES[variant]} ${sizeCls} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
