import React from 'react';

export function GeistCrosshair({
  position,
}: {
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
}) {
  const posCls =
    position === 'top-left'
      ? '-top-[5px] -left-[5px]'
      : position === 'top-right'
        ? '-top-[5px] -right-[5px]'
        : position === 'bottom-left'
          ? '-bottom-[5px] -left-[5px]'
          : '-bottom-[5px] -right-[5px]';

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none hidden sm:flex size-[9px] items-center justify-center absolute z-10 text-[var(--v2-border-strong)] select-none ${posCls}`}
    >
      <svg viewBox="0 0 9 9" fill="none" className="size-full">
        <path d="M4.5 0V9M0 4.5H9" stroke="currentColor" strokeWidth="1" />
      </svg>
    </span>
  );
}

export function GeistFrame({
  children,
  className = '',
  crosshairs = true,
  subtle = false,
}: {
  children: React.ReactNode;
  className?: string;
  crosshairs?: boolean;
  subtle?: boolean;
}) {
  return (
    <div
      className={`relative mx-auto max-w-[1200px] border-x border-[var(--v2-border-muted)] ${
        subtle ? 'bg-[var(--v2-bg-deep)]' : 'bg-[var(--v2-bg-base)]'
      } ${className}`}
    >
      {crosshairs && (
        <>
          <GeistCrosshair position="top-left" />
          <GeistCrosshair position="top-right" />
          <GeistCrosshair position="bottom-left" />
          <GeistCrosshair position="bottom-right" />
        </>
      )}
      {children}
    </div>
  );
}

export function GeistSection({
  id,
  children,
  className = '',
  frameClassName = '',
  subtle = false,
  noBorderBottom = false,
  ...rest
}: React.HTMLAttributes<HTMLElement> & {
  frameClassName?: string;
  subtle?: boolean;
  noBorderBottom?: boolean;
}) {
  return (
    <section
      id={id}
      className={`${noBorderBottom ? '' : 'border-b border-[var(--v2-border-muted)]'} ${className}`}
      {...rest}
    >
      <GeistFrame subtle={subtle} className={frameClassName}>
        {children}
      </GeistFrame>
    </section>
  );
}

export function GeistGrid({
  children,
  colsClass = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  className = '',
}: {
  children: React.ReactNode;
  colsClass?: string;
  className?: string;
}) {
  return (
    <div
      className={`grid gap-px border border-[var(--v2-border-muted)] bg-[var(--v2-border-muted)] ${colsClass} ${className}`}
    >
      {children}
    </div>
  );
}
