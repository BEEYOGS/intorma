import type { PillNavItem } from './types';

/** Menu bawaan PillNav bila pemanggil tidak memberi `items`. */
export const DEFAULT_PILL_NAV_ITEMS: PillNavItem[] = [
  { label: 'Beranda', href: '/' },
  { label: 'Katalog', href: '/katalog' },
  { label: 'Kalkulator', href: '/kalkulator' },
  { label: 'Lacak', href: '/lacak' },
  { label: 'FAQ', href: '/faq' },
];
