import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Palette,
  Ruler,
  ScrollText,
  Shapes,
  ShieldCheck,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { buatPdfStikerVektor, namaBerkasPdfVektor } from '../../lib/sticker/ekspor-pdf';
import { buatSvgStikerVektor, jumlahBerkasSvg } from '../../lib/sticker/ekspor-svg';
import {
  cleanStickerText,
  daftarkanFontStiker,
  fitStickerText,
  type FontMetrik,
} from '../../lib/sticker/fit-teks';
import {
  bacaCsv,
  extractItemsForColumn,
  parseTabelBuffer,
  parseWorkbookBuffer,
  saringNamaKembar,
  type ParsedSheetResult,
} from '../../lib/sticker/impor-nama';
import { computeGridLayout } from '../../lib/sticker/tata-letak';
import { pesanTidakDidukung, teksKeTabel } from '../../lib/konversi/ke-tabel';
import type {
  FontStikerId,
  LayoutConfig,
  StickerItem,
  StickerSettings,
} from '../../lib/sticker/tipe';
import { unduhBlob, zipTeks } from '../../lib/sticker/zip';
import {
  buatItemContohSintetis,
  buatPengaturanAwal,
  muatFontStiker,
  type FontSiap,
} from './stiker/awal';
import { ModalBulk } from './stiker/ModalBulk';
import { ModalEdit } from './stiker/ModalEdit';
import { PanelData, type StatistikStiker } from './stiker/PanelData';
import { PanelDesain, type PeringatanStiker } from './stiker/PanelDesain';
import { PanelTemplate } from './stiker/PanelTemplate';
import { PanelUkuran } from './stiker/PanelUkuran';
import { Pratinjau, type ProgresEkspor } from './stiker/Pratinjau';
import { KartuBagian, kelasAktif } from './stiker/komponen';

type TabSidebar = 'data' | 'ukuran' | 'desain';
type LayarMobile = 'pratinjau' | TabSidebar;

const TAB_DESKTOP: ReadonlyArray<{
  id: TabSidebar;
  label: string;
  ikon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}> = [
  { id: 'data', label: 'Data', ikon: FileSpreadsheet },
  { id: 'ukuran', label: 'Ukuran', ikon: Ruler },
  { id: 'desain', label: 'Desain', ikon: Palette },
];

const TAB_MOBILE: ReadonlyArray<{
  id: LayarMobile;
  label: string;
  ikon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}> = [
  { id: 'pratinjau', label: 'Pratinjau', ikon: ScrollText },
  { id: 'data', label: 'Data', ikon: FileSpreadsheet },
  { id: 'ukuran', label: 'Ukuran', ikon: Ruler },
  { id: 'desain', label: 'Desain', ikon: Palette },
];

export function AdminStickerToolPage() {
  const { showToast } = useToast();

  const [settings, setSettings] = useState<StickerSettings>(buatPengaturanAwal);
  const [items, setItems] = useState<StickerItem[]>([]);
  const [parsedSheet, setParsedSheet] = useState<ParsedSheetResult | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sedangBaca, setSedangBaca] = useState(false);
  const [buangDuplikat, setBuangDuplikat] = useState(true);
  const [unit, setUnit] = useState<'cm' | 'mm'>('cm');

  const [tabSidebar, setTabSidebar] = useState<TabSidebar>('data');
  const [layarMobile, setLayarMobile] = useState<LayarMobile>('pratinjau');

  const [modalBulkBuka, setModalBulkBuka] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showSafeGuides, setShowSafeGuides] = useState(false);
  const [halaman, setHalaman] = useState(1);
  const [cari, setCari] = useState('');
  const [kursorCari, setKursorCari] = useState(0);
  const [kursorPeringatan, setKursorPeringatan] = useState(0);
  const [disorotId, setDisorotId] = useState<string | null>(null);

  const [mengekspor, setMengekspor] = useState(false);
  const [modeEkspor, setModeEkspor] = useState<'pdf' | 'svg' | null>(null);
  const [progresEkspor, setProgresEkspor] = useState<ProgresEkspor | null>(null);
  const [revisiFont, setRevisiFont] = useState(0);

  const tabAktif: TabSidebar =
    layarMobile === 'pratinjau' ? tabSidebar : layarMobile;
  const pratinjauTampil = layarMobile === 'pratinjau';

  const cacheFont = useRef(new Map<string, FontSiap>());
  const memuatFont = useRef(new Map<string, Promise<FontSiap>>());
  const penghitungId = useRef(0);

  const ambilFont = useCallback((id: string): Promise<FontSiap> => {
    const tersimpan = cacheFont.current.get(id);
    if (tersimpan) return Promise.resolve(tersimpan);
    const berjalan = memuatFont.current.get(id);
    if (berjalan) return berjalan;
    const janji = muatFontStiker(id as FontStikerId)
      .then((siap) => {
        cacheFont.current.set(id, siap);
        memuatFont.current.delete(id);
        return siap;
      })
      .catch((e) => {
        memuatFont.current.delete(id);
        throw e;
      });
    memuatFont.current.set(id, janji);
    return janji;
  }, []);

  // Muat font Geist untuk pengukuran lebar yang persis sama dengan kurva ekspor.
  useEffect(() => {
    let batal = false;
    void (async () => {
      try {
        const siap = await ambilFont(settings.fontId);
        if (batal) return;
        daftarkanFontStiker(settings.fontId, siap.font as unknown as FontMetrik);
        setRevisiFont((r) => r + 1);
      } catch {
        if (!batal) {
          showToast(
            'Font Geist gagal dimuat; lebar teks memakai perkiraan sampai font tersedia.',
            'info',
          );
        }
      }
    })();
    return () => {
      batal = true;
    };
  }, [settings.fontId, ambilFont, showToast]);

  const grid = useMemo(
    () => computeGridLayout(settings.layout, settings.shape),
    [settings.layout, settings.shape],
  );

  const fitted = useMemo(() => {
    void revisiFont;
    return items.map((item) =>
      fitStickerText(
        item,
        settings.fontId,
        settings.baseFontSizePt,
        grid.maxTextWidthMm,
        grid.maxTextHeightMm,
        settings.partnerOnSecondLine,
      ),
    );
  }, [
    items,
    settings.fontId,
    settings.baseFontSizePt,
    settings.partnerOnSecondLine,
    grid.maxTextWidthMm,
    grid.maxTextHeightMm,
    revisiFont,
  ]);

  const totalPages = Math.max(1, Math.ceil(fitted.length / grid.stickersPerPage));

  useEffect(() => {
    setHalaman((h) => Math.max(1, Math.min(h, totalPages)));
  }, [totalPages]);

  const stats = useMemo<StatistikStiker>(() => {
    let singleLine = 0;
    let twoLines = 0;
    let warnings = 0;
    for (const s of fitted) {
      if (s.lines.length <= 1) singleLine += 1;
      else twoLines += 1;
      if (s.isWarning) warnings += 1;
    }
    return { singleLine, twoLines, warnings };
  }, [fitted]);

  const peringatan = useMemo<PeringatanStiker[]>(() => {
    const daftar: PeringatanStiker[] = [];
    fitted.forEach((s, index) => {
      if (s.isWarning) {
        daftar.push({
          id: s.item.id,
          index,
          text: s.item.editedText,
          reason: s.warningReason,
        });
      }
    });
    return daftar;
  }, [fitted]);

  const cocok = useMemo(() => {
    const q = cari.trim().toLowerCase();
    if (!q) return [] as Array<{ id: string; idx: number }>;
    const hasil: Array<{ id: string; idx: number }> = [];
    fitted.forEach((s, idx) => {
      if (s.item.editedText.toLowerCase().includes(q)) {
        hasil.push({ id: s.item.id, idx });
      }
    });
    return hasil;
  }, [fitted, cari]);

  const bukaStiker = useCallback(
    (id: string) => {
      const idx = fitted.findIndex((s) => s.item.id === id);
      if (idx < 0) return;
      setHalaman(Math.floor(idx / grid.stickersPerPage) + 1);
      setDisorotId(id);
      setLayarMobile('pratinjau');
    },
    [fitted, grid.stickersPerPage],
  );

  const ubahPengaturan = useCallback((patch: Partial<StickerSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const ubahTataLetak = useCallback((patch: Partial<LayoutConfig>) => {
    setSettings((prev) => ({ ...prev, layout: { ...prev.layout, ...patch } }));
  }, []);

  const resetDaftar = useCallback(() => {
    setItems([]);
    setParsedSheet(null);
    setUploadError(null);
    setCari('');
    setKursorCari(0);
    setKursorPeringatan(0);
    setDisorotId(null);
    setHalaman(1);
    setEditingId(null);
  }, []);

  const handleFileUpload = useCallback(
    async (berkas: File) => {
      if (sedangBaca) return;
      setSedangBaca(true);
      setUploadError(null);
      try {
        const ext = berkas.name.toLowerCase().split('.').pop() ?? '';
        // Format yang butuh OCR (PDF/gambar) ditolak dengan pesan jelas.
        const tidakDidukung = pesanTidakDidukung(berkas.name);
        if (tidakDidukung) throw new Error(tidakDidukung);

        let parsed: ParsedSheetResult;
        if (ext === 'xlsx' || ext === 'xls') {
          parsed = await parseWorkbookBuffer(await berkas.arrayBuffer(), berkas.name);
        } else if (ext === 'csv') {
          parsed = parseTabelBuffer(bacaCsv(await berkas.text()), berkas.name, 'CSV');
        } else {
          // JSON, HTML, Markdown, TSV, TXT: pakai konverter tabel yang diuji.
          const konversi = teksKeTabel(await berkas.text());
          if (!konversi.ok) throw new Error(konversi.error);
          const t = konversi.tabel;
          parsed = parseTabelBuffer(
            t.header.length ? [t.header, ...t.baris] : t.baris,
            berkas.name,
            t.jenis.toUpperCase(),
          );
        }
        let hasil = parsed.items;
        let dibuang = 0;
        if (buangDuplikat) {
          const saring = saringNamaKembar(hasil);
          hasil = saring.unik;
          dibuang = saring.duplikat.length;
        }
        const kolom = parsed.columns.find(
          (c) => c.index === parsed.selectedColumnIndex,
        );
        setParsedSheet({ ...parsed, items: hasil });
        setItems(hasil);
        // Setelah nama terbaca, ingatkan menyimpan kombinasi desain sebagai template.
        if (tabAktif === 'data' && hasil.length > 0) {
          showToast(`${hasil.length} nama terbaca. Simpan desain sebagai template?`, 'info');
        }
        setHalaman(1);
        setDisorotId(null);
        setCari('');
        setKursorCari(0);
        setKursorPeringatan(0);
        setLayarMobile('pratinjau');
        if (hasil.length === 0) {
          const pesan = 'Tidak ada nama yang terbaca di kolom terpilih.';
          setUploadError(pesan);
          showToast(pesan, 'error');
        } else {
          showToast(
            `${hasil.length} nama terbaca dari kolom "${kolom?.header ?? ''}" (${parsed.sheetName})${
              dibuang > 0 ? ` · ${dibuang} duplikat dibuang` : ''
            }.`,
            'success',
          );
        }
      } catch (e) {
        const pesan = e instanceof Error ? e.message : 'Berkas tidak bisa dibaca.';
        setUploadError(pesan);
        showToast(pesan, 'error');
      } finally {
        setSedangBaca(false);
      }
    },
    [buangDuplikat, sedangBaca, showToast, tabAktif],
  );

  const handleColumnChange = useCallback(
    (kolom: number) => {
      if (!parsedSheet) return;
      let hasil = extractItemsForColumn(parsedSheet, kolom);
      let dibuang = 0;
      if (buangDuplikat) {
        const saring = saringNamaKembar(hasil);
        hasil = saring.unik;
        dibuang = saring.duplikat.length;
      }
      const infoKolom = parsedSheet.columns.find((c) => c.index === kolom);
      setParsedSheet({ ...parsedSheet, selectedColumnIndex: kolom, items: hasil });
      setItems(hasil);
      setHalaman(1);
      setDisorotId(null);
      setCari('');
      setKursorCari(0);
      setKursorPeringatan(0);
      showToast(
        `${hasil.length} nama dari kolom "${infoKolom?.header ?? kolom + 1}"${
          dibuang > 0 ? ` · ${dibuang} duplikat dibuang` : ''
        }.`,
        'success',
      );
    },
    [buangDuplikat, parsedSheet, showToast],
  );

  const handleLoadSample = useCallback(() => {
    const contoh = buatItemContohSintetis();
    setParsedSheet(null);
    setUploadError(null);
    setItems(contoh);
    setHalaman(1);
    setDisorotId(null);
    setCari('');
    setKursorCari(0);
    setKursorPeringatan(0);
    setLayarMobile('pratinjau');
    showToast(
      `${contoh.length} nama contoh sintetis dimuat — bukan data pelanggan.`,
      'success',
    );
  }, [showToast]);

  const handleApplyBulk = useCallback(
    (lines: string[], mode: 'replace' | 'append') => {
      const bersih = lines.map((s) => cleanStickerText(s)).filter((s) => s.length > 0);
      if (bersih.length === 0) return;
      penghitungId.current += 1;
      const cap = `${Date.now()}-${penghitungId.current}`;
      const baru: StickerItem[] = bersih.map((teks, i) => ({
        id: `manual-${cap}-${i}`,
        rawText: teks,
        editedText: teks,
        originalIndex: i,
      }));
      let next = mode === 'append' ? [...items, ...baru] : baru;
      let dibuang = 0;
      if (buangDuplikat) {
        const saring = saringNamaKembar(next);
        next = saring.unik;
        dibuang = saring.duplikat.length;
      }
      if (mode === 'replace') setParsedSheet(null);
      setUploadError(null);
      setItems(next);
      setHalaman(1);
      setDisorotId(null);
      setCari('');
      setKursorCari(0);
      setKursorPeringatan(0);
      setLayarMobile('pratinjau');
      showToast(
        `${next.length} nama siap dicetak${dibuang > 0 ? ` · ${dibuang} duplikat dibuang` : ''}.`,
        'success',
      );
    },
    [buangDuplikat, items, showToast],
  );

  const handleUpdateText = useCallback(
    (id: string, teks: string) => {
      const bersih = cleanStickerText(teks);
      if (!bersih) return;
      setItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, editedText: bersih } : it)),
      );
      showToast('Teks stiker diperbarui.', 'success');
    },
    [showToast],
  );

  const handleDelete = useCallback(
    (id: string) => {
      setItems((prev) =>
        prev
          .filter((it) => it.id !== id)
          .map((it, idx) => ({ ...it, originalIndex: idx })),
      );
      setDisorotId((cur) => (cur === id ? null : cur));
      setEditingId((cur) => (cur === id ? null : cur));
      showToast('Stiker dihapus.', 'info');
    },
    [showToast],
  );

  const handleResetDefaults = useCallback(() => {
    setSettings(buatPengaturanAwal());
    showToast(
      'Pengaturan dikembalikan ke standar: 33 × 54 cm, stiker 6 × 3 cm, Geist SemiBold 14 pt.',
      'success',
    );
  }, [showToast]);

  const handleSearchChange = useCallback((q: string) => {
    setCari(q);
    setKursorCari(0);
    if (!q.trim()) setDisorotId(null);
  }, []);

  const handleNextMatch = useCallback(() => {
    if (cocok.length === 0) {
      if (cari.trim()) showToast('Tidak ada nama yang cocok dengan pencarian.', 'info');
      return;
    }
    const target = cocok[kursorCari % cocok.length];
    bukaStiker(target.id);
    setKursorCari(kursorCari + 1);
  }, [bukaStiker, cari, cocok, kursorCari, showToast]);

  const handleJumpToNextWarning = useCallback(() => {
    if (peringatan.length === 0) return;
    const target = peringatan[kursorPeringatan % peringatan.length];
    bukaStiker(target.id);
    setKursorPeringatan(kursorPeringatan + 1);
    showToast(`Stiker #${target.index + 1}: ${target.text}`, 'info');
  }, [bukaStiker, kursorPeringatan, peringatan, showToast]);

  const handleExportPdf = useCallback(async () => {
    if (fitted.length === 0) {
      showToast('Belum ada nama untuk dicetak.', 'error');
      return;
    }
    if (mengekspor) return;
    setMengekspor(true);
    setModeEkspor('pdf');
    setProgresEkspor({ currentPage: 0, totalPages });
    try {
      const siap = await ambilFont(settings.fontId);
      const hasil = await buatPdfStikerVektor({
        daftar: fitted,
        pengaturan: settings,
        font: siap.font,
        grid,
        judul: `Stiker ${Number((grid.sheetWidthMm / 10).toFixed(1))} x ${Number(
          (grid.sheetHeightMm / 10).toFixed(1),
        )} cm`,
        onProgres: (selesai, total) =>
          setProgresEkspor({ currentPage: selesai, totalPages: total }),
      });
      unduhBlob(
        new Blob([hasil.bytes as BlobPart], { type: 'application/pdf' }),
        namaBerkasPdfVektor(grid),
      );
      showToast(
        `PDF siap: ${hasil.lembar} lembar, ${hasil.stiker} stiker. Huruf sudah menjadi kurva — CorelDRAW tidak perlu font.`,
        'success',
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Ekspor PDF gagal.', 'error');
    } finally {
      setMengekspor(false);
      setModeEkspor(null);
      setProgresEkspor(null);
    }
  }, [ambilFont, fitted, grid, mengekspor, settings, showToast, totalPages]);

  const handleExportSvg = useCallback(async () => {
    if (fitted.length === 0) {
      showToast('Belum ada nama untuk dicetak.', 'error');
      return;
    }
    if (mengekspor) return;
    setMengekspor(true);
    setModeEkspor('svg');
    const totalBerkas = jumlahBerkasSvg(fitted.length, grid.stickersPerPage);
    setProgresEkspor({ currentPage: 0, totalPages: Math.max(1, totalBerkas) });
    try {
      const siap = await ambilFont(settings.fontId);
      const berkas: Record<string, string> = {};
      const hilang = new Set<string>();
      for (let h = 0; h < totalBerkas; h++) {
        const hasil = buatSvgStikerVektor({
          daftar: fitted,
          pengaturan: settings,
          grid,
          font: siap.font,
          halaman: h,
        });
        hasil.hurufHilang.forEach((c) => hilang.add(c));
        berkas[`Stiker_lembar_${h + 1}_dari_${totalBerkas}.svg`] = hasil.svg;
        setProgresEkspor({ currentPage: h + 1, totalPages: totalBerkas });
        if (h % 4 === 3) await new Promise((r) => setTimeout(r, 0));
      }
      const wCm = Number((grid.sheetWidthMm / 10).toFixed(1));
      const hCm = Number((grid.sheetHeightMm / 10).toFixed(1));
      if (totalBerkas === 1) {
        unduhBlob(
          new Blob([Object.values(berkas)[0]], { type: 'image/svg+xml' }),
          `Stiker_${wCm}x${hCm}cm_outline.svg`,
        );
      } else {
        unduhBlob(
          zipTeks(berkas),
          `Stiker_${wCm}x${hCm}cm_outline_${totalBerkas}_lembar.zip`,
        );
      }
      if (hilang.size > 0) {
        showToast(
          `SVG siap (${totalBerkas} berkas), tetapi font tidak memiliki ${hilang.size} karakter: ${[...hilang].join(' ')}`,
          'info',
        );
      } else {
        showToast(
          `SVG siap: ${totalBerkas} berkas, ${fitted.length} stiker. Huruf sudah menjadi bentuk (path).`,
          'success',
        );
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Ekspor SVG gagal.', 'error');
    } finally {
      setMengekspor(false);
      setModeEkspor(null);
      setProgresEkspor(null);
    }
  }, [ambilFont, fitted, grid, mengekspor, settings, showToast]);

  const stikerDiedit = editingId
    ? fitted.find((s) => s.item.id === editingId) ?? null
    : null;
  const totalBerkasSvg = Math.max(1, jumlahBerkasSvg(fitted.length, grid.stickersPerPage));
  const bisaEkspor = fitted.length > 0 && !mengekspor;

  const pilihTabMobile = (tab: LayarMobile) => {
    setLayarMobile(tab);
    if (tab !== 'pratinjau') setTabSidebar(tab);
  };

  const persenProgres =
    progresEkspor && progresEkspor.totalPages > 0
      ? Math.round((progresEkspor.currentPage / progresEkspor.totalPages) * 100)
      : 0;

  const kartuEkspor = (
    <div className="space-y-2.5">
      <Button
        onClick={() => void handleExportPdf()}
        disabled={!bisaEkspor && !(mengekspor && modeEkspor === 'pdf')}
        loading={mengekspor && modeEkspor === 'pdf'}
        className="min-h-12 w-full text-xs"
      >
        {!(mengekspor && modeEkspor === 'pdf') && (
          <Download aria-hidden="true" className="size-4" />
        )}
        Ekspor PDF · {totalPages} lembar
      </Button>
      <Button
        variant="secondary"
        onClick={() => void handleExportSvg()}
        disabled={!bisaEkspor && !(mengekspor && modeEkspor === 'svg')}
        loading={mengekspor && modeEkspor === 'svg'}
        className="min-h-12 w-full text-xs"
      >
        {!(mengekspor && modeEkspor === 'svg') && (
          <Shapes aria-hidden="true" className="size-4" />
        )}
        Ekspor SVG · {totalBerkasSvg} berkas
      </Button>

      {mengekspor && (
        <div role="status" aria-live="polite" className="space-y-1.5">
          <p className="text-[11px] text-[var(--v2-text-muted)]">
            {modeEkspor === 'svg' ? 'Membuat SVG' : 'Membuat PDF'}{' '}
            {progresEkspor && progresEkspor.currentPage > 0
              ? `halaman ${progresEkspor.currentPage} dari ${progresEkspor.totalPages}`
              : '— menyiapkan font…'}
          </p>
          <div className="h-1.5 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]">
            <div
              className="h-full rounded-[2px] bg-[var(--v2-bg-accent)] transition-[width] duration-150"
              style={{ width: `${Math.max(4, Math.min(100, persenProgres))}%` }}
            />
          </div>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
        <strong className="text-[var(--v2-text-muted)]">PDF vektor:</strong> huruf diubah
        menjadi kurva dengan metrik Geist, lengkap dengan canvas, warna, dan garis tepi.
        Tidak ada font hidup yang diminta CorelDRAW/Illustrator.
      </p>
      <p className="text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
        <strong className="text-[var(--v2-text-muted)]">SVG outline:</strong> setiap huruf
        menjadi path. Satu berkas per lembar; lebih dari satu lembar dikemas dalam ZIP.
        Teks tidak bisa diedit ulang sebagai teks.
      </p>
    </div>
  );

  return (
    <AdminShell active="stiker" title="Alat Stiker">
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3.5">
          <ShieldCheck
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-[var(--v2-success-fg)]"
          />
          <p className="text-xs leading-relaxed text-[var(--v2-text-muted)]">
            Semua nama diproses di browser ini dan{' '}
            <strong className="text-[var(--v2-text-base)]">tidak dikirim ke server</strong>.
            PDF &amp; SVG mengekspor huruf sebagai kurva berbasis metrik Geist, jadi
            CorelDRAW/Illustrator tidak menanyakan jenis font.
          </p>
        </div>

        {/* Navigasi layar untuk ponsel/tablet kecil */}
        <nav
          aria-label="Layar alat stiker"
          className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-1 lg:hidden"
        >
          {TAB_MOBILE.map((tab) => {
            const Ikon = tab.ikon;
            const aktif = layarMobile === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={aktif}
                onClick={() => pilihTabMobile(tab.id)}
                className={`inline-flex min-h-12 cursor-pointer flex-col items-center justify-center gap-1 rounded-md px-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${
                  aktif
                    ? 'bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)] ring-1 ring-[var(--v2-border-base)]'
                    : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <Ikon aria-hidden="true" className="size-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          {/* Panel pengaturan kiri (desktop) / layar penuh (mobile saat tab kontrol dipilih) */}
          <aside
            className={`min-w-0 space-y-3 ${pratinjauTampil ? 'hidden' : 'block'} lg:block`}
            aria-label="Pengaturan stiker"
          >
            <div
              role="tablist"
              aria-label="Panel pengaturan stiker"
              className="hidden grid-cols-3 gap-1 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-1 lg:grid"
            >
              {TAB_DESKTOP.map((tab) => {
                const Ikon = tab.ikon;
                const aktif = tabAktif === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={aktif}
                    onClick={() => {
                      setTabSidebar(tab.id);
                      setLayarMobile('pratinjau');
                    }}
                    className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${
                      aktif
                        ? 'bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)] ring-1 ring-[var(--v2-border-base)]'
                        : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                    }`}
                  >
                    <Ikon aria-hidden="true" className="size-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {tabAktif === 'data' && (
              <PanelData
                parsedSheet={parsedSheet}
                totalStickers={items.length}
                totalPages={totalPages}
                grid={grid}
                stats={stats}
                uploadError={uploadError}
                sedangBaca={sedangBaca}
                buangDuplikat={buangDuplikat}
                onBuangDuplikatChange={setBuangDuplikat}
                onFileUpload={(berkas) => void handleFileUpload(berkas)}
                onColumnChange={handleColumnChange}
                onLoadSample={handleLoadSample}
                onOpenBulk={() => setModalBulkBuka(true)}
                onJumpToNextWarning={handleJumpToNextWarning}
                onResetData={resetDaftar}
              />
            )}

            {tabAktif === 'ukuran' && (
              <PanelUkuran
                settings={settings}
                grid={grid}
                unit={unit}
                onUnitChange={setUnit}
                onLayoutChange={ubahTataLetak}
                onSettingsChange={ubahPengaturan}
              />
            )}

            {tabAktif === 'desain' && (
              <PanelDesain
                settings={settings}
                grid={grid}
                totalStickers={items.length}
                totalPages={totalPages}
                stats={stats}
                peringatan={peringatan}
                onSettingsChange={ubahPengaturan}
                onJumpToSticker={bukaStiker}
                onResetDefaults={handleResetDefaults}
              />
            )}
            {tabAktif === 'desain' && (
              <PanelTemplate
                settings={settings}
                onSettingsChange={ubahPengaturan}
                onTerapkanPengaturan={(baru) => setSettings(baru)}
                onPesan={showToast}
              />
            )}

            <KartuBagian
              ikon={Download}
              judul="Ekspor"
              keterangan="PDF & SVG vektor, siap dibuka di CorelDRAW tanpa dialog font."
            >
              {kartuEkspor}
            </KartuBagian>
          </aside>

          {/* Ruang pratinjau */}
          <div className={`${pratinjauTampil ? 'block' : 'hidden'} min-w-0 lg:block`}>
            <Pratinjau
              stickers={fitted}
              grid={grid}
              currentPage={halaman}
              totalPages={totalPages}
              settings={settings}
              showSafeGuides={showSafeGuides}
              highlightedStickerId={disorotId}
              searchQuery={cari}
              searchMatchesCount={cocok.length}
              isExporting={mengekspor}
              exportProgress={progresEkspor}
              onPageChange={(p) =>
                setHalaman(Math.max(1, Math.min(totalPages, p)))
              }
              onSearchChange={handleSearchChange}
              onNextMatch={handleNextMatch}
              onOpenEdit={setEditingId}
              onDelete={handleDelete}
              onOpenBulk={() => setModalBulkBuka(true)}
              onLoadSample={handleLoadSample}
              onExportPdf={() => void handleExportPdf()}
              onExportSvg={() => void handleExportSvg()}
              onToggleSafeGuides={setShowSafeGuides}
            />
          </div>
        </div>
      </div>

      <ModalBulk
        buka={modalBulkBuka}
        existingTexts={items.map((it) => it.editedText)}
        onTutup={() => setModalBulkBuka(false)}
        onTerapkan={handleApplyBulk}
      />

      {stikerDiedit && (
        <ModalEdit
          key={stikerDiedit.item.id}
          fitted={stikerDiedit}
          grid={grid}
          settings={settings}
          onTutup={() => setEditingId(null)}
          onSimpan={handleUpdateText}
          onHapus={handleDelete}
        />
      )}
    </AdminShell>
  );
}
