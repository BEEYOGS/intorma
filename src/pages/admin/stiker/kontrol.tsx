import React, { useEffect, useState } from 'react';
import { Check } from '../../../components/ui/d2-icons';
import { Input } from '../../../components/ui/Input';

function rapikanAngka(nilai: number): string {
  if (!Number.isFinite(nilai)) return '';
  return String(Math.round(nilai * 100) / 100);
}

interface InputAngkaProps {
  id: string;
  nilai: number;
  onUbah: (nilai: number) => void;
  min?: number;
  max?: number;
  bulat?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Input angka dengan draf teks lokal: pengguna bebas mengetik "6." atau "0,5"
 * tanpa nilai langsung ditimpa; nilai sah dikirim ke induk saat diketik.
 */
export function InputAngka({
  id,
  nilai,
  onUbah,
  min = 0,
  max = Number.POSITIVE_INFINITY,
  bulat = false,
  disabled = false,
  className = '',
}: InputAngkaProps) {
  const [teks, setTeks] = useState(() => rapikanAngka(nilai));

  useEffect(() => {
    setTeks(rapikanAngka(nilai));
  }, [nilai]);

  return (
    <Input
      id={id}
      type="text"
      inputMode={bulat ? 'numeric' : 'decimal'}
      value={teks}
      disabled={disabled}
      className={`min-h-11 ${className}`}
      onChange={(e) => {
        const mentah = e.target.value;
        setTeks(mentah);
        const angka = Number(mentah.replace(',', '.'));
        if (mentah.trim() === '' || !Number.isFinite(angka)) return;
        let bersih = Math.min(max, Math.max(min, angka));
        if (bulat) bersih = Math.round(bersih);
        onUbah(bersih);
      }}
      onBlur={() => setTeks(rapikanAngka(nilai))}
    />
  );
}

interface PemilihWarnaProps {
  id: string;
  label: string;
  nilai: string;
  onUbah: (hex: string) => void;
  prasetel?: readonly string[];
}

const HEX_SAH = /^#[0-9a-f]{6}$/i;

/** Pemilih warna: input hex + color picker + deretan swatch, semua target ≥44px. */
export function PemilihWarna({ id, label, nilai, onUbah, prasetel }: PemilihWarnaProps) {
  const [teks, setTeks] = useState(nilai);

  useEffect(() => {
    setTeks(nilai);
  }, [nilai]);

  const nilaiSah = HEX_SAH.test(nilai) ? nilai : '#000000';

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          type="color"
          value={nilaiSah}
          onChange={(e) => onUbah(e.target.value.toUpperCase())}
          aria-label={`Pilih ${label.toLowerCase()} dengan pemilih warna`}
          className="h-11 w-11 shrink-0 cursor-pointer rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-1"
        />
        <Input
          id={id}
          value={teks}
          spellCheck={false}
          autoComplete="off"
          aria-label={`Kode hex ${label.toLowerCase()}`}
          onChange={(e) => {
            const mentah = e.target.value;
            setTeks(mentah);
            if (HEX_SAH.test(mentah)) onUbah(mentah.toUpperCase());
          }}
          onBlur={() => setTeks(nilai)}
          className="min-h-11 font-mono uppercase"
        />
      </div>
      {prasetel && prasetel.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Pilihan warna ${label.toLowerCase()}`}>
          {prasetel.map((warna) => {
            const aktif = warna.toUpperCase() === nilai.toUpperCase();
            return (
              <button
                key={warna}
                type="button"
                onClick={() => onUbah(warna.toUpperCase())}
                aria-label={`${label} ${warna}`}
                aria-pressed={aktif}
                className={`relative inline-flex size-11 cursor-pointer items-center justify-center rounded-md border border-[var(--v2-border-strong)] transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${
                  aktif ? 'ring-2 ring-[var(--v2-border-focus)] ring-offset-2 ring-offset-[var(--v2-bg-base)]' : ''
                }`}
                style={{ backgroundColor: warna }}
              >
                {aktif && (
                  <Check
                    aria-hidden="true"
                    className="size-4 drop-shadow"
                    style={{ color: warna === '#FFFFFF' || warna === '#FEF9C3' || warna === '#FDF8F0' ? '#18181b' : '#ffffff' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Sakelar checkbox dengan area sentuh minimal 44px dan keterangan opsional. */
export function CentangBaris({
  label,
  keterangan,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  keterangan?: string;
  checked: boolean;
  onChange: (nilai: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex min-h-11 items-start gap-2.5 py-1 text-xs text-[var(--v2-text-muted)] ${
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-[var(--v2-bg-accent)]"
      />
      <span className="min-w-0">
        <span className="font-medium text-[var(--v2-text-base)]">{label}</span>
        {keterangan && (
          <span className="mt-0.5 block text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
            {keterangan}
          </span>
        )}
      </span>
    </label>
  );
}

/** Pilihan tersegmen (radio visual) yang tetap ramah keyboard lewat tombol native. */
export function PilihanSegmen<T extends string>({
  label,
  nilai,
  opsi,
  onUbah,
}: {
  label: string;
  nilai: T;
  opsi: ReadonlyArray<{ nilai: T; label: string }>;
  onUbah: (nilai: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid gap-1 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-1"
      style={{ gridTemplateColumns: `repeat(${opsi.length}, minmax(0, 1fr))` }}
    >
      {opsi.map((opsiItem) => {
        const aktif = opsiItem.nilai === nilai;
        return (
          <button
            key={opsiItem.nilai}
            type="button"
            aria-pressed={aktif}
            onClick={() => onUbah(opsiItem.nilai)}
            className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md px-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${
              aktif
                ? 'bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)] ring-1 ring-[var(--v2-border-base)]'
                : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
            }`}
          >
            {opsiItem.label}
          </button>
        );
      })}
    </div>
  );
}
