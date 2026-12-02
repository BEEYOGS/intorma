import React from 'react';
import { useApp } from '../../../lib/newui/router';

/**
 * Logo resmi in.torma langsung dari aset vektor asli (/int.svg & /int-dark.svg).
 * - Mode gelap -> /int.svg (putih)
 * - Mode terang -> /int-dark.svg (#111111)
 */
export function BrandLogo({
  className = 'h-6 w-auto',
  variant = 'auto',
}: {
  className?: string;
  variant?: 'auto' | 'dark' | 'light';
}) {
  const { theme } = useApp();
  const useLightAsset = variant === 'dark' || (variant === 'auto' && theme === 'dark');

  return (
    <img
      src={useLightAsset ? '/int.svg' : '/int-dark.svg'}
      alt="in.torma"
      className={`block select-none object-contain ${className}`}
      draggable={false}
    />
  );
}

