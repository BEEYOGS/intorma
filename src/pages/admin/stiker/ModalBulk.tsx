import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardList, Repeat2, X } from '../../../components/ui/d2-icons';
import { Button } from '../../../components/ui/Button';
import { FormField, Input, Textarea } from '../../../components/ui/Input';
import { cleanStickerText } from '../../../lib/sticker/fit-teks';
import { InputAngka } from './kontrol';

type TabBulk = 'list' | 'repeat';
type ModeBulk = 'replace' | 'append';

const PRESET_ULANG = [24, 40, 80, 160] as const;

interface Props {
  buka: boolean;
  existingTexts: string[];
  onTutup: () => void;
  onTerapkan: (lines: string[], mode: ModeBulk) => void;
}

export function ModalBulk({ buka, existingTexts, onTutup, onTerapkan }: Props) {
  const [tab, setTab] = useState<TabBulk>('list');
  const [daftarTeks, setDaftarTeks] = useState('');
  const [teksUlang, setTeksUlang] = useState('Terima Kasih');
  const [jumlahUlang, setJumlahUlang] = useState(80);
  const [mode, setMode] = useState<ModeBulk>('replace');
  const [galat, setGalat] = useState<string | null>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const ulangRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!buka) return;
    setGalat(null);
    setMode(existingTexts.length > 0 ? 'append' : 'replace');
    // Fokus awal ke panel agar pembaca layar mengumumkan judul dialog.
    panelRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buka]);

  useEffect(() => {
    if (!buka) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onTutup();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [buka, onTutup]);

  const baris = useMemo(() => {
    if (tab === 'list') {
      return daftarTeks
        .split(/\r?\n/)
        .map((s) => cleanStickerText(s))
        .filter((s) => s.length > 0);
    }
    const bersih = cleanStickerText(teksUlang);
    if (!bersih) return [];
    const jumlah = Math.max(1, Math.min(2000, Math.round(jumlahUlang)));
    return Array.from({ length: jumlah }, () => bersih);
  }, [tab, daftarTeks, teksUlang, jumlahUlang]);

  if (!buka) return null;

  const adaDaftar = existingTexts.length > 0;
  const jumlahTotal = mode === 'append' ? existingTexts.length + baris.length : baris.length;

  const terapkan = () => {
    if (baris.length === 0) {
      setGalat(
        tab === 'list'
          ? 'Ketik atau tempel minimal satu nama (satu per baris).'
          : 'Teks yang diulang tidak boleh kosong.',
      );
      return;
    }
    onTerapkan(baris, adaDaftar ? mode : 'replace');
    onTutup();
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/65 p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onTutup();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="st-bulk-judul"
        tabIndex={-1}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg)] shadow-[var(--v2-elevation-floating)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
          <div className="min-w-0">
            <h2
              id="st-bulk-judul"
              className="text-sm font-semibold text-[var(--text-primary)]"
            >
              Ketik / Tempel Daftar Nama
            </h2>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
              Semua diproses di browser ini — tidak dikirim ke server.
            </p>
          </div>
          <button
            type="button"
            onClick={onTutup}
            aria-label="Tutup dialog daftar nama"
            className="comfort-target inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-4 py-4">
          <div
            role="tablist"
            aria-label="Cara menambah nama"
            className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'list'}
              onClick={() => {
                setTab('list');
                setGalat(null);
                requestAnimationFrame(() => areaRef.current?.focus());
              }}
              className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                tab === 'list'
                  ? 'bg-[var(--bg)] text-[var(--text-primary)] shadow-[var(--v2-elevation-raised)] ring-1 ring-[var(--border)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ClipboardList aria-hidden="true" className="size-3.5" />
              Daftar nama
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'repeat'}
              onClick={() => {
                setTab('repeat');
                setGalat(null);
                requestAnimationFrame(() => ulangRef.current?.focus());
              }}
              className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                tab === 'repeat'
                  ? 'bg-[var(--bg)] text-[var(--text-primary)] shadow-[var(--v2-elevation-raised)] ring-1 ring-[var(--border)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Repeat2 aria-hidden="true" className="size-3.5" />
              Ulangi teks
            </button>
          </div>

          {tab === 'list' ? (
            <FormField
              id="st-bulk-daftar"
              label="Daftar nama (satu per baris)"
              hint={`${baris.length} nama terbaca dari kotak teks.`}
            >
              <Textarea
                ref={areaRef}
                id="st-bulk-daftar"
                rows={7}
                value={daftarTeks}
                onChange={(e) => {
                  setDaftarTeks(e.target.value);
                  if (galat) setGalat(null);
                }}
                placeholder={'Nadia Contoh Satu\nRian Contoh Dua\nSalsa Contoh Tiga & Istri'}
                className="min-h-40 font-mono text-sm"
              />
            </FormField>
          ) : (
            <>
              <FormField id="st-bulk-teks" label="Teks yang diulang">
                <Input
                  ref={ulangRef}
                  id="st-bulk-teks"
                  value={teksUlang}
                  onChange={(e) => {
                    setTeksUlang(e.target.value);
                    if (galat) setGalat(null);
                  }}
                  placeholder="Terima Kasih"
                />
              </FormField>
              <FormField id="st-bulk-jumlah" label="Jumlah ulangan (1–2000)">
                <InputAngka
                  id="st-bulk-jumlah"
                  bulat
                  nilai={jumlahUlang}
                  min={1}
                  max={2000}
                  onUbah={setJumlahUlang}
                />
              </FormField>
              <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Preset jumlah ulangan">
                {PRESET_ULANG.map((n) => {
                  const aktif = jumlahUlang === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={aktif}
                      onClick={() => setJumlahUlang(n)}
                      className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md border text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                        aktif
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                Contoh penggunaan: satu halaman berisi label “Terima Kasih” berulang.
              </p>
            </>
          )}

          {adaDaftar && (
            <fieldset className="space-y-1 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
              <legend className="px-1 text-[11px] font-medium text-[var(--text-secondary)]">
                Daftar saat ini berisi {existingTexts.length} nama
              </legend>
              <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-1 text-xs text-[var(--text-primary)]">
                <input
                  type="radio"
                  name="st-bulk-mode"
                  value="replace"
                  checked={mode === 'replace'}
                  onChange={() => setMode('replace')}
                  className="mt-0.5 size-4 accent-[var(--accent)]"
                />
                <span>
                  Ganti daftar saat ini
                  <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                    {existingTexts.length} nama lama akan diganti.
                  </span>
                </span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-1 text-xs text-[var(--text-primary)]">
                <input
                  type="radio"
                  name="st-bulk-mode"
                  value="append"
                  checked={mode === 'append'}
                  onChange={() => setMode('append')}
                  className="mt-0.5 size-4 accent-[var(--accent)]"
                />
                <span>
                  Tambahkan ke daftar
                  <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                    Jadi {existingTexts.length + baris.length} nama sebelum penyaringan duplikat.
                  </span>
                </span>
              </label>
            </fieldset>
          )}

          {galat && (
            <p
              role="alert"
              className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger-fg)]"
            >
              {galat}
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-[var(--border)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-[var(--text-muted)]" aria-live="polite">
            {baris.length > 0
              ? `Akan diterapkan: ${jumlahTotal} nama`
              : 'Belum ada nama untuk diterapkan.'}
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={onTutup}
              className="min-h-11 flex-1 text-xs sm:flex-none"
            >
              Batal
            </Button>
            <Button
              onClick={terapkan}
              disabled={baris.length === 0}
              className="min-h-11 flex-1 text-xs sm:flex-none"
            >
              Terapkan {baris.length > 0 ? `${baris.length} nama` : ''}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
