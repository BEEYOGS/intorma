import React from 'react';

/**
 * Lencana rosette mahkota emas 10 kelopak (Obsidian Geist Nyx v2).
 *
 * Dipakai sebagai overlay di sudut kiri-atas avatar/ikon bulat netral pada
 * area Owner / Admin. Warna emas sengaja bukan token semantik UI: ini lencana
 * identitas, bukan status. `aria-hidden` karena peran tetap diumumkan lewat
 * label/aria teks di sekitarnya.
 */
export function CrownRosette({ className = 'size-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 1.2c1.2 0 2.1.85 2.75 1.8.85-.35 2.05-.15 2.85.65s1 2 .65 2.85c.95.65 1.8 1.55 1.8 2.75s-.85 2.1-1.8 2.75c.35.85.15 2.05-.65 2.85s-2 1-2.85.65c-.65.95-1.55 1.8-2.75 1.8s-2.1-.85-2.75-1.8c-.85.35-2.05.15-2.85-.65s-1-2-.65-2.85c-.95-.65-1.8-1.55-1.8-2.75s.85-2.1 1.8-2.75c-.35-.85-.15-2.05.65-2.85s2-1 2.85-.65C9.9 2.05 10.8 1.2 12 1.2Z"
        transform="translate(0 1.35)"
        fill="#d9b44a"
      />
      <path
        d="M7.6 14.3L6.9 9.5l3 2.1L12 8.2l2.1 3.4 3-2.1-.7 4.8H7.6Zm0 1.2h8.8v1.1H7.6v-1.1Z"
        transform="translate(0 -0.8)"
        fill="#6e5718"
      />
    </svg>
  );
}
