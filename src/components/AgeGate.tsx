"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { writeAgeChoiceCookie, type AgeChoice } from "@/lib/comfort";

/**
 * Pilihan preferensi tampilan, bukan pertanyaan usia. Dua opsi besar tanpa input
 * tanggal lahir. Pilihan "Teks dan tombol lebih besar" mengaktifkan tampilan nyaman.
 */
export function AgeGate() {
  const [open, setOpen] = useState(true);
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const choose = useCallback((choice: AgeChoice) => {
    writeAgeChoiceCookie(choice);
    setOpen(false);
    document.getElementById("konten")?.focus();
  }, []);

  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        choose("standard");
        return;
      }
      if (event.key !== "Tab") return;
      const buttons = Array.from(
        dialogRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [],
      );
      if (!buttons.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    },
    [choose],
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[200] grid place-items-center bg-black/80 px-4 py-6 backdrop-blur-[2px]">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="age-gate-title"
        aria-describedby="age-gate-desc"
        onKeyDown={onKeyDown}
        className="w-full max-w-lg rounded-[var(--radius-sharp)] border border-[var(--border-2)] bg-[var(--bg)] p-6 text-[var(--text)] shadow-2xl sm:p-8"
      >
        <p className="eyebrow">Sebelum mulai</p>
        <h2 id="age-gate-title" className="display mt-3 text-2xl font-semibold">
          Pilih tampilan yang nyaman
        </h2>
        <p id="age-gate-desc" className="mt-4 text-base leading-relaxed text-[var(--text-2)]">
          Pilih ukuran teks dan tombol yang paling nyaman untukmu. Pilihan ini bisa diubah
          kapan saja lewat tombol <strong className="font-semibold text-[var(--text)]">Teks besar</strong>
          di bagian atas atau bawah halaman.
        </p>
        <div className="mt-7 grid gap-3">
          <button
            ref={firstButtonRef}
            type="button"
            onClick={() => choose("standard")}
            className="btn btn-ghost min-h-14 w-full !h-auto px-5 text-base font-semibold sm:text-lg"
          >
            Tampilan standar
          </button>
          <button
            type="button"
            onClick={() => choose("comfort")}
            className="btn btn-primary min-h-14 w-full !h-auto px-5 text-base font-semibold sm:text-lg"
          >
            Teks dan tombol lebih besar
          </button>
        </div>
      </div>
    </div>
  );
}
