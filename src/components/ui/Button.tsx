import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: React.ReactNode;
}

/**
 * Tombol utama memakai gradien tinta (indigo -> magenta) supaya aksi penting
 * selalu terbaca berwarna, bukan hitam-putih. Varian sekunder mengambil nada
 * aksen saat hover agar konsisten dengan sistem warna.
 */
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[image:var(--gradient-brand)] text-white border border-transparent shadow-[var(--shadow-brand)] hover:-translate-y-0.5 hover:shadow-[0_16px_34px_-14px_rgba(124,58,237,0.62)] active:translate-y-0 disabled:hover:translate-y-0',
  secondary:
    'bg-[var(--bg)] text-[var(--text-primary)] border border-[var(--border)] hover:bg-[var(--accent-soft)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] border border-transparent',
  danger:
    'bg-[var(--danger)] text-white hover:brightness-110 border border-transparent shadow-[0_10px_24px_-14px_var(--danger)]',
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
      className={`comfort-target inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-md font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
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
      className={`comfort-target inline-flex items-center justify-center shrink-0 rounded-md transition-colors duration-150 disabled:opacity-50 cursor-pointer ${VARIANT_CLASSES[variant]} ${sizeCls} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
