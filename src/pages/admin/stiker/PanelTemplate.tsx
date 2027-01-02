import { useMemo, useRef, useState } from 'react';
import { Download, FolderOpen, Save, Trash2, Upload } from '../../../components/ui/d2-icons';
import { Button } from '../../../components/ui/Button';
import { FormField, Input } from '../../../components/ui/Input';
import type { StickerSettings } from '../../../lib/sticker/tipe';
import {
  TEMPLATE_STORAGE_KEY,
  bacaDaftarTersimpan,
  buatTemplate,
  hapusTersimpan,
  muatTemplate,
  namaBerkasTemplate,
  tambahTersimpan,
  type StickerTemplate,
} from '../../../lib/sticker/template';
import { unduhBlob } from '../../../lib/sticker/zip';
import { KartuBagian } from './komponen';

interface Props {
  settings: StickerSettings;
  onSettingsChange: (patch: Partial<StickerSettings>) => void;
  onTerapkanPengaturan: (settings: StickerSettings) => void;
  onPesan: (pesan: string, jenis?: 'success' | 'error' | 'info') => void;
}

/**
 * Simpan & muat template desain.
 *
 * Template berisi pengaturan tampilan (font, bentuk, warna, tata letak) saja —
 * daftar nama sengaja tidak disertakan agar berkas template aman dibagikan.
 * Daftar tersimpan hidup di localStorage perangkat ini; berkas JSON dipakai
 * untuk memindahkannya ke perangkat/mesin lain.
 */
export function PanelTemplate({ settings, onSettingsChange, onTerapkanPengaturan, onPesan }: Props) {
  const [nama, setNama] = useState('');
  const [tersimpan, setTersimpan] = useState<StickerTemplate[]>(() =>
    bacaDaftarTersimpan(
      typeof localStorage === 'undefined' ? null : localStorage.getItem(TEMPLATE_STORAGE_KEY),
      settings,
    ),
  );
  const inputRef = useRef<HTMLInputElement>(null);

  const simpanDaftar = (daftar: StickerTemplate[]) => {
    setTersimpan(daftar);
    try {
      localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(daftar));
    } catch {
      onPesan('Penyimpanan browser penuh; template hanya tersedia di sesi ini.', 'error');
    }
  };

  const namaAktif = useMemo(() => nama.trim(), [nama]);

  const simpan = () => {
    const namaTemplate = namaAktif || 'Template tanpa nama';
    const template = buatTemplate(settings, namaTemplate);
    simpanDaftar(tambahTersimpan(tersimpan, template));
    onPesan(`Template "${template.name}" tersimpan.`, 'success');
  };

  const unduh = () => {
    const template = buatTemplate(settings, namaAktif || 'Template tanpa nama');
    unduhBlob(
      new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' }),
      namaBerkasTemplate(template.name),
    );
  };

  const muatDariBerkas = async (berkas: File | null) => {
    if (!berkas) return;
    const hasil = muatTemplate(await berkas.text(), settings);
    if (!hasil.ok) {
      onPesan(hasil.error, 'error');
      return;
    }
    onTerapkanPengaturan(hasil.template.settings);
    setNama(hasil.template.name);
    onPesan(
      hasil.peringatan.length
        ? `Template "${hasil.template.name}" dimuat dengan penyesuaian: ${hasil.peringatan.join(' ')}`
        : `Template "${hasil.template.name}" dimuat.`,
      hasil.peringatan.length ? 'info' : 'success',
    );
  };

  const terapkanTersimpan = (template: StickerTemplate) => {
    onTerapkanPengaturan(template.settings);
    setNama(template.name);
    onPesan(`Template "${template.name}" diterapkan.`, 'success');
  };

  return (
    <KartuBagian
      ikon={FolderOpen}
      judul="Template desain"
      keterangan="Simpan kombinasi desain & tata letak, lalu pakai lagi kapan saja. Data nama tidak ikut tersimpan."
    >
      <div className="space-y-3">
        <FormField id="st-template-nama" label="Nama template">
          <Input
            id="st-template-nama"
            value={nama}
            maxLength={60}
            placeholder="Contoh: Undangan A6 hitam"
            onChange={(e) => setNama(e.target.value)}
          />
        </FormField>

        <div className="flex flex-wrap gap-2">
          <Button type="button" size="md" onClick={simpan}>
            <Save aria-hidden="true" className="size-4" />
            Simpan
          </Button>
          <Button type="button" size="md" variant="secondary" onClick={unduh}>
            <Download aria-hidden="true" className="size-4" />
            Unduh JSON
          </Button>
          <Button
            type="button"
            size="md"
            variant="secondary"
            onClick={() => inputRef.current?.click()}
          >
            <Upload aria-hidden="true" className="size-4" />
            Muat dari berkas
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            aria-label="Pilih berkas JSON template stiker"
            className="sr-only"
            onChange={(e) => {
              void muatDariBerkas(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
        </div>

        {tersimpan.length > 0 ? (
          <ul className="divide-y divide-[var(--v2-border-base)] rounded-[var(--radius-md)] border border-[var(--v2-border-base)]">
            {tersimpan.map((template) => (
              <li
                key={`${template.name}-${template.createdAt}`}
                className="flex items-center gap-2 px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => terapkanTersimpan(template)}
                  className="min-h-11 min-w-0 flex-1 text-left"
                  title={`Terapkan ${template.name}`}
                >
                  <span className="block truncate text-xs font-medium text-[var(--v2-text-base)]">
                    {template.name}
                  </span>
                  <span className="block truncate font-mono text-[10px] text-[var(--v2-text-muted)]">
                    {template.settings.layout.stickerWidthMm}×{template.settings.layout.stickerHeightMm} mm ·{' '}
                    {template.settings.shape} · {template.settings.fontId.replace('geist-', '')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    simpanDaftar(hapusTersimpan(tersimpan, template.name));
                    onPesan(`Template "${template.name}" dihapus.`, 'info');
                  }}
                  aria-label={`Hapus template ${template.name}`}
                  className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[var(--v2-text-muted)] transition-colors before:absolute before:-inset-1 before:content-[''] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]"
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
            Belum ada template tersimpan di perangkat ini. Mulai dengan mengatur desain, beri nama,
            lalu tekan Simpan.
          </p>
        )}
      </div>
    </KartuBagian>
  );
}
