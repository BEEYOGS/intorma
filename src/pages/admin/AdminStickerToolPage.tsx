import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Printer,
  Ruler,
  Scissors,
  Shapes,
  Type,
  Upload,
} from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import {
  hitungTataLetak,
  jumlahLembar,
  JARAK_MM,
  LEBAR_TEKS_MM,
  LEMBAR_MM,
  MM_PER_CM,
  PADDING_MM,
  STIKER_MM,
  mmKePx,
} from '../../lib/sticker/geometry';
import { gabungNama, pecahNama, uraiNama } from '../../lib/sticker/nama';
import { bacaCsv, bacaTabel, bacaXlsx, type HasilImpor } from '../../lib/sticker/impor-nama';
import { buatPdfStiker, hexKeWarna, type Bentuk, type Warna } from '../../lib/sticker/ekspor-pdf';
import { buatSvgStiker, jumlahBerkasSvg, type FontOutline } from '../../lib/sticker/ekspor-svg';
import { unduhBlob, zipTeks } from '../../lib/sticker/zip';

/** Font yang tersedia untuk ekspor PDF (semua Geist, SIL OFL 1.1). */
const FONT_TERSEDIA = [
  { berkas: 'Geist-Regular.ttf', label: 'Geist Regular' },
  { berkas: 'Geist-Medium.ttf', label: 'Geist Medium' },
  { berkas: 'Geist-SemiBold.ttf', label: 'Geist SemiBold' },
  { berkas: 'Geist-Bold.ttf', label: 'Geist Bold' },
] as const;

const BENTUK_TERSEDIA: Array<{ nilai: Bentuk; label: string }> = [
  { nilai: 'persegi', label: 'Persegi' },
  { nilai: 'lengkung', label: 'Sudut lengkung' },
  { nilai: 'kapsul', label: 'Kapsul' },
  { nilai: 'lingkaran', label: 'Lingkaran / oval' },
  { nilai: 'heksagon', label: 'Heksagon' },
];

/**
 * Preset untuk penggunaan umum: bukan hanya nama undangan.
 *
 * Setiap preset mengubah ukuran stiker, jarak, dan padding; tata letak
 * dihitung ulang oleh `hitungTataLetak()` sehingga pengguna tidak perlu
 * menghitung kolom/baris sendiri.
 */
const PRESET = [
  { id: 'undangan', label: 'Nama undangan (6x3 cm)', lebarMm: 60, tinggiMm: 30, jarakMm: 1, paddingX: 4, paddingY: 3 },
  { id: 'label', label: 'Label produk (4x2 cm)', lebarMm: 40, tinggiMm: 20, jarakMm: 2, paddingX: 3, paddingY: 3 },
  { id: 'kartu', label: 'Kartu ucapan (9x5,4 cm)', lebarMm: 90, tinggiMm: 54, jarakMm: 3, paddingX: 5, paddingY: 4 },
  { id: 'amplop', label: 'Label amplop (10x4 cm)', lebarMm: 100, tinggiMm: 40, jarakMm: 2, paddingX: 5, paddingY: 4 },
  { id: 'tag', label: 'Tag gantung (5x5 cm)', lebarMm: 50, tinggiMm: 50, jarakMm: 2, paddingX: 4, paddingY: 4 },
] as const;

/** Ukuran lembar yang tersedia, dalam mm. */
const LEMBAR = [
  { id: '33x54', label: '33 x 54 cm (A3+)', lebar: 330, tinggi: 540 },
  { id: 'a4', label: 'A4 (21 x 29,7 cm)', lebar: 210, tinggi: 297 },
  { id: 'a3', label: 'A3 (29,7 x 42 cm)', lebar: 297, tinggi: 420 },
  { id: 'a3plus', label: 'A3+ (32,9 x 48,3 cm)', lebar: 329, tinggi: 483 },
  { id: 'kustom', label: 'Kustom', lebar: 0, tinggi: 0 },
] as const;

type Tone = 'success' | 'error' | 'info' | 'warning';

function Ringkas({ label, nilai }: { label: string; nilai: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--border)] py-1.5 last:border-b-0">
      <dt className="text-xs text-[var(--text-muted)]">{label}</dt>
      <dd className="font-mono text-sm text-[var(--text-primary)]">{nilai}</dd>
    </div>
  );
}

function Kartu({
  ikon: Ikon,
  judul,
  keterangan,
  children,
}: {
  ikon: React.ComponentType<{ className?: string }>;
  judul: string;
  keterangan: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 sm:p-5">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)]">
          <Ikon className="size-3.5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">{judul}</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{keterangan}</p>
        </div>
      </div>
      <div className="mt-4 space-y-3.5">{children}</div>
    </section>
  );
}

/**
 * Pratinjau kanvas: SATU lembar, stiker terisi solid (bukan outline),
 * digambar dengan SVG supaya tajam di semua ukuran layar.
 *
 * Skala dihitung dari lebar kontainer sehingga pratinjau selalu utuh di
 * layar 320 px sampai 1920 px tanpa gulir horizontal.
 */
function PratinjauLembar({
  lembarLebar,
  lembarTinggi,
  tataLetak,
  lebarMm,
  tinggiMm,
  data,
  bentuk,
  radiusMm,
  latar,
  warnaTeks,
  garisPotong,
}: {
  lembarLebar: number;
  lembarTinggi: number;
  tataLetak: ReturnType<typeof hitungTataLetak>;
  lebarMm: number;
  tinggiMm: number;
  data: Array<{ baris: string[]; ukuranPt: number }>;
  bentuk: Bentuk;
  radiusMm: number;
  latar: string;
  warnaTeks: string;
  garisPotong: boolean;
}) {
  const isi: React.ReactNode[] = [];

  for (let i = 0; i < tataLetak.perLembar; i++) {
    const d = data[i];
    const kolom = i % tataLetak.kolom;
    const baris = Math.floor(i / tataLetak.kolom);
    const x = tataLetak.marginX + kolom * (lebarMm + JARAK_MM);
    const y = tataLetak.marginY + baris * (tinggiMm + JARAK_MM);

    const rx = bentuk === 'persegi' ? 0 : bentuk === 'kapsul' ? Math.min(lebarMm, tinggiMm) / 2 : radiusMm;
    const jariJari =
      bentuk === 'lingkaran'
        ? `${lebarMm / 2} ${tinggiMm / 2}`
        : `${rx}`;

    isi.push(
      <rect
        key={`bg-${i}`}
        x={x}
        y={y}
        width={lebarMm}
        height={tinggiMm}
        rx={jariJari}
        fill={d ? latar : 'none'}
        stroke={garisPotong ? '#9ca3af' : latar}
        strokeWidth={garisPotong ? 0.15 : 0.1}
        strokeDasharray={garisPotong ? '0.8 0.5' : undefined}
      />,
    );

    if (!d) continue;

    /*
     * Teks di pratinjau memakai SVG <text> dengan ukuran dalam mm, sama
     * dengan PDF, supaya proporsi yang dilihat sama dengan hasil cetak.
     */
    const ukuranMm = (d.ukuranPt * 25.4) / 72;
    const tinggiBaris = ukuranMm * 1.25;
    const tengahBlok = y + tinggiMm / 2 - ((d.baris.length - 1) * tinggiBaris) / 2;

    d.baris.forEach((t, j) => {
      isi.push(
        <text
          key={`t-${i}-${j}`}
          x={x + lebarMm / 2}
          y={tengahBlok + j * tinggiBaris}
          fontSize={ukuranMm}
          fill={warnaTeks}
          textAnchor="middle"
          dominantBaseline="central"
          style={{ fontFamily: 'Geist, ui-sans-serif, system-ui, sans-serif' }}
        >
          {t}
        </text>,
      );
    });
  }

  return (
    <svg
      viewBox={`0 0 ${lembarLebar} ${lembarTinggi}`}
      role="img"
      aria-label={`Pratinjau lembar ${lembarLebar / MM_PER_CM} x ${lembarTinggi / MM_PER_CM} cm berisi ${Math.min(data.length, tataLetak.perLembar)} stiker`}
      className="w-full rounded-md border border-[var(--border)] bg-white"
      style={{ aspectRatio: `${lembarLebar} / ${lembarTinggi}` }}
    >
      <rect x={0} y={0} width={lembarLebar} height={lembarTinggi} fill="#ffffff" />
      {isi}
    </svg>
  );
}

export function AdminStickerToolPage() {
  const { showToast } = useToast();

  // Preset & ukuran
  const [presetId, setPresetId] = useState<string>('undangan');
  const [lebarMm, setLebarMm] = useState(String(STIKER_MM.lebar));
  const [tinggiMm, setTinggiMm] = useState(String(STIKER_MM.tinggi));
  const [jarakMm, setJarakMm] = useState(String(JARAK_MM));
  const [paddingX, setPaddingX] = useState(String(PADDING_MM.x));
  const [paddingY, setPaddingY] = useState(String(PADDING_MM.y));
  const [lembarId, setLembarId] = useState<string>('33x54');
  const [lembarLebar, setLembarLebar] = useState(String(LEMBAR_MM.lebar));
  const [lembarTinggi, setLembarTinggi] = useState(String(LEMBAR_MM.tinggi));

  // Tampilan
  const [bentuk, setBentuk] = useState<Bentuk>('lengkung');
  const [radiusMm, setRadiusMm] = useState('2');
  const [latar, setLatar] = useState('#ffffff');
  const [warnaTeks, setWarnaTeks] = useState('#111111');
  const [garisPotong, setGarisPotong] = useState(true);
  const [fontBerkas, setFontBerkas] = useState<string>('Geist-SemiBold.ttf');

  // Data
  const [namaMentah, setNamaMentah] = useState('');
  const [impor, setImpor] = useState<HasilImpor | null>(null);
  const [namaBerkas, setNamaBerkas] = useState<string>('');
  const [sedangBaca, setSedangBaca] = useState(false);
  const [buangDuplikat, setBuangDuplikat] = useState(true);
  const [pasanganDiBarisKedua, setPasanganDiBarisKedua] = useState(true);
  const [sedangEkspor, setSedangEkspor] = useState(false);
  const [progres, setProgres] = useState(0);
  const inputBerkas = useRef<HTMLInputElement>(null);

  const angka = (s: string) => {
    const n = Number(String(s).replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const lebar = angka(lebarMm);
  const tinggi = angka(tinggiMm);
  const jarak = angka(jarakMm) || 0;
  const lbrLembar = angka(lembarLebar) || LEMBAR_MM.lebar;
  const tgiLembar = angka(lembarTinggi) || LEMBAR_MM.tinggi;

  const tataLetak = useMemo(
    () => hitungTataLetak(lebar, tinggi, jarak, lbrLembar, tgiLembar),
    [lebar, tinggi, jarak, lbrLembar, tgiLembar],
  );

  /** Daftar nama: dari impor bila ada, selain itu dari kotak teks manual. */
  const daftarNama = useMemo(() => {
    if (impor && impor.nama.length > 0) return impor.nama.map((n) => n.asli);
    return namaMentah
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }, [impor, namaMentah]);

  const lebarTeks = Math.max(1, lebar - 2 * (angka(paddingX) || 0));

  /**
   * Ukur lebar teks di browser memakai font yang BENAR (Geist), bukan
   * perkiraan. Tanpa ini, pemenggalan baris tidak sesuai hasil cetak.
   */
  const ukur = useCallback(
    (teks: string, ukuranPt: number): number => {
      const kanvas = document.createElement('canvas');
      const ctx = kanvas.getContext('2d');
      if (!ctx) return (teks.length * ukuranPt * 0.5 * 25.4) / 72;
      ctx.font = `${ukuranPt * (96 / 72)}px Geist, ui-sans-serif, system-ui, sans-serif`;
      return (ctx.measureText(teks).width * 25.4) / 96;
    },
    [],
  );

  const stiker = useMemo(() => {
    return daftarNama.map((asli) => {
      const p = pecahNama(uraiNama(asli), {
        ukur,
        lebarMaks: lebarTeks,
        ukuranIdeal: 11.5,
        ukuranMin: 9.5,
        ukuranAbsolut: 8,
        pasanganDiBarisKedua,
      });
      return { baris: p.baris, ukuranPt: p.ukuran };
    });
  }, [daftarNama, ukur, lebarTeks, pasanganDiBarisKedua]);

  const jumlah = stiker.length;
  const halaman = jumlahLembar(jumlah, tataLetak.perLembar);
  const satuBaris = stiker.filter((s) => s.baris.length === 1).length;
  const fontKecil = stiker.filter((s) => s.ukuranPt < 9.5).length;

  const pakaiPreset = (id: string) => {
    setPresetId(id);
    if (id === 'kustom') return;
    const p = PRESET.find((x) => x.id === id);
    if (!p) return;
    setLebarMm(String(p.lebarMm));
    setTinggiMm(String(p.tinggiMm));
    setJarakMm(String(p.jarakMm));
    setPaddingX(String(p.paddingX));
    setPaddingY(String(p.paddingY));
  };

  const pakaiLembar = (id: string) => {
    setLembarId(id);
    if (id === 'kustom') return;
    const l = LEMBAR.find((x) => x.id === id);
    if (!l) return;
    setLembarLebar(String(l.lebar));
    setLembarTinggi(String(l.tinggi));
  };

  const pilihBerkas = async (berkas: File) => {
    setSedangBaca(true);
    setNamaBerkas(berkas.name);
    try {
      const ext = berkas.name.toLowerCase().split('.').pop() ?? '';
      const tabel = ext === 'csv' || ext === 'txt' ? bacaCsv(await berkas.text()) : await bacaXlsx(new Uint8Array(await berkas.arrayBuffer()));
      const hasil = bacaTabel(tabel, { buangDuplikat });
      setImpor(hasil);
      if (hasil.nama.length === 0) {
        showToast('Tidak ada nama yang terbaca. Pastikan ada kolom berisi nama.', 'error');
      } else {
        showToast(`${hasil.nama.length} nama terbaca dari kolom "${hasil.kolom.judul ?? hasil.kolom.indeks + 1}".`, 'success');
      }
    } catch (e) {
      const pesan = e instanceof Error ? e.message : 'Berkas tidak bisa dibaca.';
      showToast(pesan, 'error');
      setImpor(null);
    } finally {
      setSedangBaca(false);
    }
  };

  const ekspor = async () => {
    if (jumlah === 0) {
      showToast('Belum ada nama untuk dicetak.', 'error');
      return;
    }
    setSedangEkspor(true);
    setProgres(0);
    try {
      const respon = await fetch(`/fonts/${fontBerkas}`);
      if (!respon.ok) throw new Error(`Font ${fontBerkas} tidak bisa dimuat.`);
      const fontBytes = new Uint8Array(await respon.arrayBuffer());

      const { bytes, lembar } = await buatPdfStiker({
        tataLetak,
        stiker: {
          lebarMm: lebar,
          tinggiMm: tinggi,
          bentuk,
          radiusMm: angka(radiusMm),
          latar: hexKeWarna(latar) as Warna,
          garis: null,
          tebalGarisMm: 0,
        },
        daftar: stiker,
        warnaTeks: hexKeWarna(warnaTeks),
        paddingXMm: angka(paddingX),
        paddingYMm: angka(paddingY),
        jarakBaris: 1.25,
        garisPotong,
        warnaGarisPotong: hexKeWarna('#9ca3af'),
        fontBytes,
        judul: `Stiker ${lebar / MM_PER_CM} x ${tinggi / MM_PER_CM} cm`,
        onProgres: (selesai, total) => setProgres(Math.round((selesai / total) * 100)),
      });

      const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `stiker-${jumlah}-nama-${lembar}-lembar.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`PDF siap: ${lembar} lembar, ${jumlah} stiker. Font sudah tertanam.`, 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Ekspor gagal.', 'error');
    } finally {
      setSedangEkspor(false);
      setProgres(0);
    }
  };

  const eksporSvg = async () => {
    if (jumlah === 0) {
      showToast('Belum ada nama untuk dicetak.', 'error');
      return;
    }
    setSedangEkspor(true);
    setProgres(0);
    try {
      const respon = await fetch(`/fonts/${fontBerkas}`);
      if (!respon.ok) throw new Error(`Font ${fontBerkas} tidak bisa dimuat.`);
      const buf = await respon.arrayBuffer();
      /*
       * opentype.js dipakai HANYA di jalur SVG dan dimuat dinamis, supaya
       * pengguna yang hanya butuh PDF tidak mengunduh ±200 KB tambahan.
       */
      const opentype = (await import('opentype.js')).default;
      const font = opentype.parse(buf);

      const berkas: Record<string, string> = {};
      const totalBerkas = jumlahBerkasSvg(jumlah, tataLetak.perLembar);
      let hurufHilang = new Set<string>();

      for (let h = 0; h < totalBerkas; h++) {
        const hasil = buatSvgStiker({
          tataLetak,
          stiker: {
            lebarMm: lebar,
            tinggiMm: tinggi,
            bentuk,
            radiusMm: angka(radiusMm),
            latar: hexKeWarna(latar),
            garis: null,
            tebalGarisMm: 0,
          },
          daftar: stiker,
          warnaTeks: hexKeWarna(warnaTeks),
          paddingXMm: angka(paddingX),
          paddingYMm: angka(paddingY),
          jarakBaris: 1.25,
          garisPotong,
          font: font as unknown as FontOutline,
          halaman: h,
        });
        hasil.hurufHilang.forEach((c) => hurufHilang.add(c));
        berkas[`stiker-lembar-${h + 1}-dari-${totalBerkas}.svg`] = hasil.svg;
        setProgres(Math.round(((h + 1) / totalBerkas) * 100));
      }

      const akar = `stiker-${jumlah}-nama`;
      if (totalBerkas === 1) {
        unduhBlob(new Blob([Object.values(berkas)[0]], { type: 'image/svg+xml' }), `${akar}.svg`);
      } else {
        unduhBlob(zipTeks(berkas), `${akar}-${totalBerkas}-lembar.zip`);
      }

      if (hurufHilang.size > 0) {
        showToast(
          `SVG siap, tetapi font tidak memiliki ${hurufHilang.size} karakter: ${[...hurufHilang].join(' ')}`,
          'info',
        );
      } else {
        showToast(`SVG siap: ${totalBerkas} berkas, huruf sudah jadi bentuk.`, 'success');
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Ekspor SVG gagal.', 'error');
    } finally {
      setSedangEkspor(false);
      setProgres(0);
    }
  };

  const ukuranPx = {
    lebar: Math.round(mmKePx(lebar)),
    tinggi: Math.round(mmKePx(tinggi)),
  };

  return (
    <AdminShell active="tools" title="Alat Stiker">
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--success-fg)]" />
          <p className="text-xs text-[var(--text-secondary)]">
            Semua nama diproses di browser ini dan <strong>tidak dikirim ke server</strong>.
            PDF hasil ekspor memuat font Geist <strong>tertanam</strong>, jadi CorelDRAW/Illustrator
            tidak lagi menanyakan jenis font.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="space-y-4">
            <Kartu ikon={FileSpreadsheet} judul="1. Data nama" keterangan="Unggah XLSX/CSV atau tempel manual, satu nama per baris.">
              <div className="flex flex-wrap gap-2">
                <Button size="md" onClick={() => inputBerkas.current?.click()} disabled={sedangBaca}>
                  {sedangBaca ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                  {sedangBaca ? 'Membaca…' : 'Pilih berkas'}
                </Button>
                {namaBerkas && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      setImpor(null);
                      setNamaBerkas('');
                      if (inputBerkas.current) inputBerkas.current.value = '';
                    }}
                  >
                    Hapus berkas
                  </Button>
                )}
                <input
                  ref={inputBerkas}
                  type="file"
                  accept=".xlsx,.xls,.csv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void pilihBerkas(f);
                  }}
                />
              </div>

              {namaBerkas && (
                <div className="rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2">
                  <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">{namaBerkas}</p>
                  {impor && (
                    <>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {impor.nama.length} nama terbaca
                        {impor.kolom.judul ? ` dari kolom "${impor.kolom.judul}"` : ''}
                        {impor.dilewati.length > 0 ? ` · ${impor.dilewati.length} dilewati` : ''}
                      </p>
                      {impor.dilewati.length > 0 && (
                        /*
                         * Detail baris yang dilewati ditampilkan, bukan hanya
                         * jumlahnya. Nama kembar bisa jadi memang dua tamu
                         * berbeda; pengguna perlu tahu SIAPA yang dibuang
                         * sebelum mencetak.
                         */
                        <ul className="mt-1.5 space-y-0.5">
                          {impor.dilewati.slice(0, 5).map((d) => (
                            <li key={`${d.nomorBaris}-${d.isi}`} className="text-[11px] text-[var(--warning-fg)]">
                              Baris {d.nomorBaris}: “{d.isi}” — {d.alasan}
                            </li>
                          ))}
                          {impor.dilewati.length > 5 && (
                            <li className="text-[11px] text-[var(--text-muted)]">
                              …dan {impor.dilewati.length - 5} baris lain.
                            </li>
                          )}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              )}

              <FormField id="st-nama" label="Atau tempel manual (satu per baris)">
                <textarea
                  id="st-nama"
                  value={namaMentah}
                  onChange={(e) => {
                    setNamaMentah(e.target.value);
                    if (e.target.value.trim()) setImpor(null);
                  }}
                  rows={5}
                  placeholder={'Bp. Budi Santoso\nIbu Tini & Keluarga\nPdt. Andreas, S.Th.'}
                  className="comfort-target w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                />
              </FormField>

              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={buangDuplikat}
                  onChange={(e) => setBuangDuplikat(e.target.checked)}
                  className="size-4 rounded border-[var(--border)]"
                />
                Buang nama duplikat
              </label>

              <label className="flex min-h-11 cursor-pointer items-start gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={pasanganDiBarisKedua}
                  onChange={(e) => setPasanganDiBarisKedua(e.target.checked)}
                  className="mt-0.5 size-4 shrink-0 rounded border-[var(--border)]"
                />
                <span>
                  Pasangan di baris ke-2
                  <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                    “Bp. Tole &amp; Istri” → “Bp. Tole” / “&amp; Istri”, walau sebenarnya muat satu baris.
                  </span>
                </span>
              </label>
            </Kartu>

            <Kartu ikon={Ruler} judul="2. Ukuran" keterangan="Ukuran stiker, jarak, dan lembar cetak dalam milimeter.">
              <FormField id="st-preset" label="Preset">
                <Select id="st-preset" value={presetId} onChange={(e) => pakaiPreset(e.target.value)}>
                  {PRESET.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                  <option value="kustom">Kustom…</option>
                </Select>
              </FormField>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="st-lebar" label="Lebar stiker (mm)">
                  <Input id="st-lebar" inputMode="decimal" value={lebarMm} onChange={(e) => { setLebarMm(e.target.value); setPresetId('kustom'); }} />
                </FormField>
                <FormField id="st-tinggi" label="Tinggi stiker (mm)">
                  <Input id="st-tinggi" inputMode="decimal" value={tinggiMm} onChange={(e) => { setTinggiMm(e.target.value); setPresetId('kustom'); }} />
                </FormField>
                <FormField id="st-jarak" label="Jarak antar stiker (mm)">
                  <Input id="st-jarak" inputMode="decimal" value={jarakMm} onChange={(e) => setJarakMm(e.target.value)} />
                </FormField>
                <FormField id="st-cm" label="Setara" hint="Hasil konversi otomatis.">
                  <p className="comfort-target flex items-center rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2.5 font-mono text-sm">
                    {lebar / MM_PER_CM} x {tinggi / MM_PER_CM} cm
                  </p>
                </FormField>
                <FormField id="st-padx" label="Padding kiri-kanan (mm)">
                  <Input id="st-padx" inputMode="decimal" value={paddingX} onChange={(e) => setPaddingX(e.target.value)} />
                </FormField>
                <FormField id="st-pady" label="Padding atas-bawah (mm)">
                  <Input id="st-pady" inputMode="decimal" value={paddingY} onChange={(e) => setPaddingY(e.target.value)} />
                </FormField>
              </div>

              <FormField id="st-lembar" label="Ukuran lembar">
                <Select id="st-lembar" value={lembarId} onChange={(e) => pakaiLembar(e.target.value)}>
                  {LEMBAR.map((l) => (
                    <option key={l.id} value={l.id}>{l.label}</option>
                  ))}
                </Select>
              </FormField>
              {lembarId === 'kustom' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="st-lembar-w" label="Lebar lembar (mm)">
                    <Input id="st-lembar-w" inputMode="decimal" value={lembarLebar} onChange={(e) => setLembarLebar(e.target.value)} />
                  </FormField>
                  <FormField id="st-lembar-h" label="Tinggi lembar (mm)">
                    <Input id="st-lembar-h" inputMode="decimal" value={lembarTinggi} onChange={(e) => setLembarTinggi(e.target.value)} />
                  </FormField>
                </div>
              )}
            </Kartu>

            <Kartu ikon={Shapes} judul="3. Bentuk & warna" keterangan="Stiker terisi solid, bukan garis tepi.">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="st-bentuk" label="Bentuk">
                  <Select id="st-bentuk" value={bentuk} onChange={(e) => setBentuk(e.target.value as Bentuk)}>
                    {BENTUK_TERSEDIA.map((b) => (
                      <option key={b.nilai} value={b.nilai}>{b.label}</option>
                    ))}
                  </Select>
                </FormField>
                <FormField id="st-radius" label="Radius sudut (mm)">
                  <Input id="st-radius" inputMode="decimal" value={radiusMm} onChange={(e) => setRadiusMm(e.target.value)} disabled={bentuk === 'persegi' || bentuk === 'lingkaran'} />
                </FormField>
                <FormField id="st-latar" label="Warna latar">
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={latar}
                      onChange={(e) => setLatar(e.target.value)}
                      aria-label="Pilih warna latar stiker"
                      className="h-11 w-11 shrink-0 cursor-pointer rounded border border-[var(--border)] bg-transparent"
                    />
                    <Input id="st-latar" value={latar} onChange={(e) => setLatar(e.target.value)} />
                  </div>
                </FormField>
                <FormField id="st-teks" label="Warna teks">
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={warnaTeks}
                      onChange={(e) => setWarnaTeks(e.target.value)}
                      aria-label="Pilih warna teks"
                      className="h-11 w-11 shrink-0 cursor-pointer rounded border border-[var(--border)] bg-transparent"
                    />
                    <Input id="st-teks" value={warnaTeks} onChange={(e) => setWarnaTeks(e.target.value)} />
                  </div>
                </FormField>
              </div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={garisPotong}
                  onChange={(e) => setGarisPotong(e.target.checked)}
                  className="size-4 rounded border-[var(--border)]"
                />
                <Scissors aria-hidden="true" className="size-3.5" />
                Tampilkan garis potong (panduan plotter)
              </label>
            </Kartu>
          </div>

          <div className="space-y-4">
            <Kartu ikon={Printer} judul="Pratinjau lembar" keterangan="Halaman pertama, sama dengan hasil cetak.">
              {tataLetak.muat ? (
                <PratinjauLembar
                  lembarLebar={lbrLembar}
                  lembarTinggi={tgiLembar}
                  tataLetak={tataLetak}
                  lebarMm={lebar}
                  tinggiMm={tinggi}
                  data={stiker}
                  bentuk={bentuk}
                  radiusMm={angka(radiusMm)}
                  latar={latar}
                  warnaTeks={warnaTeks}
                  garisPotong={garisPotong}
                />
              ) : (
                <p className="flex items-start gap-2 text-xs text-[var(--danger-fg)]">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  Stiker {lebar} x {tinggi} mm tidak muat di lembar {lbrLembar} x {tgiLembar} mm.
                </p>
              )}
            </Kartu>

            <Kartu ikon={Type} judul="Hasil hitung" keterangan="Kapasitas dihitung dari ukuran, bukan diperkirakan.">
              <dl className="rounded-md border border-[var(--border)] px-3">
                <Ringkas label="Nama siap cetak" nilai={`${jumlah} nama`} />
                <Ringkas label="Per lembar" nilai={`${tataLetak.kolom} kolom x ${tataLetak.baris} baris = ${tataLetak.perLembar}`} />
                <Ringkas label="Lembar dibutuhkan" nilai={`${halaman} lembar`} />
                <Ringkas label="Muatan halaman terakhir" nilai={jumlah > 0 ? `${jumlah - (halaman - 1) * tataLetak.perLembar} stiker` : '—'} />
                <Ringkas label="Margin kiri/atas" nilai={`${tataLetak.marginX} / ${tataLetak.marginY} mm`} />
                <Ringkas label="Lebar teks efektif" nilai={`${lebarTeks.toFixed(1)} mm`} />
                <Ringkas label="Ukuran stiker di layar" nilai={`${ukuranPx.lebar} x ${ukuranPx.tinggi} px @96dpi`} />
                <Ringkas label="Muat 1 baris" nilai={`${satuBaris} dari ${jumlah}`} />
                {fontKecil > 0 && <Ringkas label="Font di bawah 9,5 pt" nilai={`${fontKecil} nama`} />}
              </dl>
              {jumlah === 0 && <p className="text-xs text-[var(--text-muted)]">Tambahkan nama pada langkah 1.</p>}
            </Kartu>

            <Kartu ikon={Download} judul="4. Ekspor" keterangan="PDF berfont tertanam, atau SVG dengan huruf sebagai bentuk.">
              <FormField id="st-font" label="Font tertanam">
                <Select id="st-font" value={fontBerkas} onChange={(e) => setFontBerkas(e.target.value)}>
                  {FONT_TERSEDIA.map((f) => (
                    <option key={f.berkas} value={f.berkas}>{f.label}</option>
                  ))}
                </Select>
              </FormField>
              <Button onClick={ekspor} disabled={sedangEkspor || jumlah === 0} className="w-full">
                {sedangEkspor ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                {sedangEkspor ? `Membuat PDF… ${progres}%` : `Ekspor PDF (${jumlah} stiker, ${halaman} lembar)`}
              </Button>
              <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                Font Geist (SIL OFL 1.1) disematkan langsung ke berkas PDF, sehingga CorelDRAW
                membukanya dengan huruf yang sama persis seperti pratinjau dan teksnya masih bisa
                diedit.
              </p>

              <div className="border-t border-[var(--border)] pt-3.5">
                <Button variant="secondary" onClick={eksporSvg} disabled={sedangEkspor || jumlah === 0} className="w-full">
                  {sedangEkspor ? <Loader2 className="size-4 animate-spin" /> : <Shapes className="size-4" />}
                  Ekspor SVG outline ({halaman} berkas)
                </Button>
                <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  Huruf diubah menjadi <strong>bentuk (path)</strong> — tidak ada teks hidup sama sekali,
                  jadi CorelDRAW/Illustrator <strong>tidak mungkin</strong> menanyakan font. Konsekuensinya
                  teks tidak bisa diedit lagi. SVG tidak punya halaman, jadi hasilnya satu berkas per
                  lembar, dimasukkan ke satu berkas ZIP bila lebih dari satu.
                </p>
              </div>
            </Kartu>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
