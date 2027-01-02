import React from 'react';

const BANK_LOGOS: Array<{ keys: string[]; src: string; alt: string }> = [
  { keys: ['bca', 'bankcentralasia'], src: '/logos/bca.svg', alt: 'Logo BCA' },
  { keys: ['bni', 'banknegaraindonesia'], src: '/logos/bni.svg', alt: 'Logo BNI' },
  { keys: ['bri', 'bankrakyatindonesia'], src: '/logos/bri.svg', alt: 'Logo BRI' },
  { keys: ['permata', 'permatabank'], src: '/logos/permata.svg', alt: 'Logo PermataBank' },
];

export function BankLogo({
  bank,
  className = 'h-5 w-auto',
}: {
  bank?: string | null;
  className?: string;
}) {
  const key = String(bank ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const found = BANK_LOGOS.find((item) => item.keys.some((k) => key.includes(k)));
  if (!found) return null;
  return <img src={found.src} alt={found.alt} className={className} />;
}
