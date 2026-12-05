import { useLayoutEffect, useState, type RefObject } from 'react';

export interface FloatingPosition {
  top: number;
  left: number;
  width: number;
}

const GAP = 6;
const VIEWPORT_PAD = 8;

/**
 * Menghitung posisi panel mengambang (dropdown/kalender) relatif terhadap elemen pemicunya.
 * Panel dirender lewat portal di body, jadi tidak terpotong oleh kontainer `overflow-hidden`.
 * Panel dibalik ke atas bila ruang di bawah tidak cukup, dan ikut bergerak saat halaman di-scroll.
 */
export function useFloatingPanel(
  open: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  minWidth = 0,
): FloatingPosition | null {
  const [position, setPosition] = useState<FloatingPosition | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }

    const place = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const panelHeight = panelRef.current?.offsetHeight ?? 0;
      const width = Math.max(rect.width, minWidth);
      const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PAD;
      const spaceAbove = rect.top - VIEWPORT_PAD;
      const placeAbove = spaceBelow < panelHeight && spaceAbove > spaceBelow;
      const preferredTop = placeAbove ? rect.top - panelHeight - GAP : rect.bottom + GAP;
      // Bila kedua sisi tidak muat, geser panel agar tetap terlihat seluruhnya di viewport.
      const maxTop = window.innerHeight - panelHeight - VIEWPORT_PAD;
      const top = Math.max(VIEWPORT_PAD, Math.min(preferredTop, maxTop));
      const left = Math.min(
        Math.max(VIEWPORT_PAD, rect.left),
        window.innerWidth - width - VIEWPORT_PAD,
      );
      setPosition({ top, left, width });
    };

    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, anchorRef, panelRef, minWidth]);

  return position;
}
