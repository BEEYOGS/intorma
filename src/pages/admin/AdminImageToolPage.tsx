import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Eraser,
  ImagePlus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  SquareDashedBottom,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import {
  hapusLatar,
  mockup,
  ringkasGambar,
  tingkatkan,
  type GambarRgba,
} from '../../lib/gambar/operasi';

type ModeLatar = 'putih' | 'abu' | 'transparan';

const LATAR_MOCKUP: Record<Exclude<ModeLatar, 'transparan'>, readonly [number, number, number, number]> = {
  putih: [255, 255, 255, 255],
  abu: [245, 245, 245, 255],
};

function bacaBerkasGambar(berkas: File): Promise<GambarRgba> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(berkas);
    const img = new Image();
    img.onload = () => {
      try {
        const kanvas = document.createElement('canvas');
        kanvas.width = img.naturalWidth;
        kanvas.height = img.naturalHeight;
        const ctx = kanvas.getContext('2d');
        if (!ctx) throw new Error('Canvas tidak tersedia di browser ini.');
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, kanvas.width, kanvas.height);
        resolve({ width: kanvas.width, height: kanvas.height, data: new Uint8ClampedArray(data.data) });
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gambar tidak bisa dibaca. Coba berkas lain.'));
    };
    img.src = url;
  });
}

function gambarKeDataUrl(gambar: GambarRgba): string {
  const kanvas = document.createElement('canvas');
  kanvas.width = gambar.width;
  kanvas.height = gambar.height;
  const ctx = kanvas.getContext('2d');
  if (!ctx) return '';
  const imageData = ctx.createImageData(gambar.width, gambar.height);
  imageData.data.set(gambar.data);
  ctx.putImageData(imageData, 0, 0);
  return kanvas.toDataURL('image/png');
}

function klonGambar(g: GambarRgba): GambarRgba {
  return { width: g.width, height: g.height, data: new Uint8ClampedArray(g.data) };
}

function unduhDataUrl(dataUrl: string, nama: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = nama;
  a.click();
}

function namaUnduhan(asli: string | null, sufiks: string): string {
  const dasar = (asli ?? 'gambar').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 60) || 'gambar';
  return `${dasar}-${sufiks}.png`;
}

export function AdminImageToolPage() {
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [namaAsli, setNamaAsli] = useState<string | null>(null);
  const [asli, setAsli] = useState<GambarRgba | null>(null);
  const [hasil, setHasil] = useState<GambarRgba | null>(null);
  const [pratinjau, setPratinjau] = useState<string>('');
  const [sedangBaca, setSedangBaca] = useState(false);
  const [toleransi, setToleransi] = useState(18);
  const [tepiLunak, setTepiLunak] = useState(true);
  const [kekuatan, setKekuatan] = useState(100);
  const [tajam, setTajam] = useState(35);
  const [latarMockup, setLatarMockup] = useState<ModeLatar>('abu');
  const [marginMockup, setMarginMockup] = useState(8);

  useEffect(() => {
    if (!hasil) {
      setPratinjau('');
      return;
    }
    setPratinjau(gambarKeDataUrl(hasil));
  }, [hasil]);

  const ringkas = hasil ? ringkasGambar(hasil) : null;

  const muat = useCallback(async (berkas: File) => {
    if (!/^image\/(png|jpeg|webp|gif|bmp)$/i.test(berkas.type) && !/\.(png|jpe?g|webp|gif|bmp)$/i.test(berkas.name)) {
      showToast('Pilih berkas gambar (PNG, JPG, WEBP, GIF, BMP).', 'error');
      return;
    }
    setSedangBaca(true);
    try {
      const g = await bacaBerkasGambar(berkas);
      const maksPiksel = 4000 * 4000;
      if (g.width * g.height > maksPiksel) {
        showToast('Gambar terlalu besar (maks 4000×4000 piksel). Perkecil dulu.', 'error');
        return;
      }
      setAsli(g);
      setHasil(klonGambar(g));
      setNamaAsli(berkas.name);
      showToast(`Gambar dimuat: ${g.width}×${g.height} px.`, 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gambar gagal dibaca.', 'error');
    } finally {
      setSedangBaca(false);
    }
  }, [showToast]);

  const onFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) void muat(f);
  }, [muat]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) void muat(f);
  }, [muat]);

  const pastikanAda = (): GambarRgba | null => {
    if (!hasil) {
      showToast('Unggah gambar dulu.', 'error');
      return null;
    }
    return hasil;
  };

  const terapkanHapusLatar = () => {
    const g = pastikanAda();
    if (!g) return;
    const berikut = klonGambar(g);
    const { terhapus } = hapusLatar(berikut, { toleransi: toleransi / 100, tepiLunak });
    setHasil(berikut);
    showToast(terhapus > 0 ? `Latar dihapus (${terhapus.toLocaleString('id-ID')} piksel).` : 'Tidak ada latar yang cocok. Coba naikkan toleransi.', terhapus > 0 ? 'success' : 'info');
  };

  const terapkanTingkatkan = () => {
    const g = pastikanAda();
    if (!g) return;
    const berikut = klonGambar(g);
    tingkatkan(berikut, { kekuatan: kekuatan / 100, tajam: tajam / 100 });
    setHasil(berikut);
    showToast('Gambar ditingkatkan (auto-level + ketajaman).', 'success');
  };

  const terapkanMockup = () => {
    const g = pastikanAda();
    if (!g) return;
    const latar = latarMockup === 'transparan' ? ([255, 255, 255, 0] as const) : LATAR_MOCKUP[latarMockup];
    const berikut = mockup(g, { latar, marginPersen: marginMockup / 100, bayangan: latarMockup !== 'transparan' });
    setHasil(berikut);
    showToast('Mockup dibuat.', 'success');
  };

  const reset = () => {
    if (!asli) return;
    setHasil(klonGambar(asli));
    showToast('Gambar dikembalikan ke asli.', 'info');
  };

  const unduh = () => {
    if (!pratinjau) {
      showToast('Belum ada gambar.', 'error');
      return;
    }
    unduhDataUrl(pratinjau, namaUnduhan(namaAsli, 'edit'));
  };

  return (
    <AdminShell active="gambar" title="Alat Gambar">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--v2-text-muted)]">Studio</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-[var(--v2-text-base)]">Alat Gambar</p>
            <p className="mt-2 max-w-2xl text-sm text-[var(--v2-text-muted)]">
              Hapus latar, tingkatkan, dan buat mockup — langsung di browser, tanpa kirim berkas ke server.
              Hapus latar bekerja dengan potong-dari-tepi (cocok untuk latar polos).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={reset} disabled={!asli}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset
            </Button>
            <Button onClick={unduh} disabled={!hasil}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Unduh PNG
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="space-y-4">
            <section className="rounded-[var(--radius-md)] border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--v2-text-base)]">
                <ImagePlus className="h-4 w-4 text-[var(--v2-text-muted)]" aria-hidden="true" />
                Sumber gambar
              </div>
              <p className="mt-1 text-xs text-[var(--v2-text-muted)]">PNG, JPG, WEBP, GIF, BMP. Maks 4000×4000 px.</p>

              <input
                ref={inputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
                className="hidden"
                onChange={onFile}
              />
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDrop}
                className="mt-3 flex min-h-[96px] w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-4 py-5 text-center text-sm text-[var(--v2-text-muted)] transition hover:border-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
                aria-label="Unggah gambar. Bisa juga tarik dan lepas berkas ke sini."
              >
                <ImagePlus className="h-5 w-5" aria-hidden="true" />
                <span>{sedangBaca ? 'Membaca…' : (namaAsli ? `Ganti: ${namaAsli}` : 'Pilih atau tarik gambar ke sini')}</span>
              </button>
              {ringkas && (
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-[var(--v2-text-muted)]">
                  <div><dt className="inline">Ukuran </dt><dd className="inline text-[var(--v2-text-base)]">{ringkas.lebar}×{ringkas.tinggi}</dd></div>
                  <div><dt className="inline">Tembus </dt><dd className="inline text-[var(--v2-text-base)]">{ringkas.persenTembus}%</dd></div>
                </dl>
              )}
            </section>

            <section className="rounded-[var(--radius-md)] border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--v2-text-base)]">
                <Eraser className="h-4 w-4 text-[var(--v2-text-muted)]" aria-hidden="true" />
                Hapus latar
              </div>
              <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Potong dari tepi. Cocok untuk latar polos (putih/warna rata).</p>
              <label className="mt-3 block text-xs text-[var(--v2-text-muted)]">
                Toleransi warna: <span className="text-[var(--v2-text-base)]">{toleransi}%</span>
                <input type="range" min={2} max={60} value={toleransi} onChange={(e) => setToleransi(Number(e.target.value))} className="mt-1 w-full" />
              </label>
              <label className="mt-3 flex min-h-[44px] items-center gap-2 text-sm text-[var(--v2-text-base)]">
                <input type="checkbox" checked={tepiLunak} onChange={(e) => setTepiLunak(e.target.checked)} className="h-4 w-4" />
                Tepi lunak (anti-gerigi)
              </label>
              <Button variant="secondary" className="mt-2 w-full" onClick={terapkanHapusLatar} disabled={!hasil}>
                <Eraser className="h-4 w-4" aria-hidden="true" />
                Hapus latar
              </Button>
            </section>

            <section className="rounded-[var(--radius-md)] border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--v2-text-base)]">
                <Sparkles className="h-4 w-4 text-[var(--v2-text-muted)]" aria-hidden="true" />
                Tingkatkan
              </div>
              <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Auto-level kontras + ketajaman. Tidak mengubah warna secara agresif.</p>
              <label className="mt-3 block text-xs text-[var(--v2-text-muted)]">
                Kekuatan auto-level: <span className="text-[var(--v2-text-base)]">{kekuatan}%</span>
                <input type="range" min={0} max={100} value={kekuatan} onChange={(e) => setKekuatan(Number(e.target.value))} className="mt-1 w-full" />
              </label>
              <label className="mt-3 block text-xs text-[var(--v2-text-muted)]">
                Ketajaman: <span className="text-[var(--v2-text-base)]">{tajam}%</span>
                <input type="range" min={0} max={100} value={tajam} onChange={(e) => setTajam(Number(e.target.value))} className="mt-1 w-full" />
              </label>
              <Button variant="secondary" className="mt-2 w-full" onClick={terapkanTingkatkan} disabled={!hasil}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Tingkatkan
              </Button>
            </section>

            <section className="rounded-[var(--radius-md)] border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--v2-text-base)]">
                <SquareDashedBottom className="h-4 w-4 text-[var(--v2-text-muted)]" aria-hidden="true" />
                Mockup otomatis
              </div>
              <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Letakkan gambar di kanvas bersih dengan bayangan lembut.</p>
              <div className="mt-3 block text-xs text-[var(--v2-text-muted)]">
                <span className="mb-1 block">Latar</span>
                <Select
                  aria-label="Latar mockup"
                  value={latarMockup}
                  onChange={(e) => setLatarMockup(e.target.value as ModeLatar)}
                >
                  <option value="abu">Abu terang</option>
                  <option value="putih">Putih</option>
                  <option value="transparan">Transparan</option>
                </Select>
              </div>
              <label className="mt-3 block text-xs text-[var(--v2-text-muted)]">
                Margin: <span className="text-[var(--v2-text-base)]">{marginMockup}%</span>
                <input type="range" min={2} max={30} value={marginMockup} onChange={(e) => setMarginMockup(Number(e.target.value))} className="mt-1 w-full" />
              </label>
              <Button variant="secondary" className="mt-2 w-full" onClick={terapkanMockup} disabled={!hasil}>
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                Buat mockup
              </Button>
            </section>
          </div>

          <section className="rounded-[var(--radius-md)] border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-medium text-[var(--v2-text-base)]">Pratinjau</h2>
                <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
                  {hasil ? `${hasil.width}×${hasil.height} px` : 'Belum ada gambar.'}
                </p>
              </div>
            </div>
            <div
              className={`mt-4 flex min-h-[320px] items-center justify-center overflow-auto rounded-[var(--radius-md)] border p-4 ${
                pratinjau
                  ? 'border-[var(--v2-border-base)]'
                  : 'border-dashed border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)]'
              }`}
              style={
                pratinjau
                  ? {
                      backgroundImage:
                        'linear-gradient(45deg, #d4d4d4 25%, transparent 25%), linear-gradient(-45deg, #d4d4d4 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d4d4d4 75%), linear-gradient(-45deg, transparent 75%, #d4d4d4 75%)',
                      backgroundSize: '20px 20px',
                      backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                      backgroundColor: '#f5f5f5',
                    }
                  : undefined
              }
            >
              {pratinjau ? (
                <img
                  src={pratinjau}
                  alt={namaAsli ? `Pratinjau ${namaAsli}` : 'Pratinjau gambar'}
                  className="max-h-[70vh] w-auto max-w-full rounded-xs shadow-[var(--v2-elevation-raised)]"
                  style={{ imageRendering: 'auto' }}
                />
              ) : (
                <div className="text-center text-sm text-[var(--v2-text-muted)]">
                  <ImagePlus className="mx-auto mb-2 h-8 w-8 opacity-60" aria-hidden="true" />
                  <p>Unggah gambar untuk mulai.</p>
                </div>
              )}
            </div>
            <p className="mt-3 text-xs text-[var(--v2-text-muted)]">
              Catatan: hapus latar memakai potong-dari-tepi berbasis warna. Untuk foto latar ramai, hasilnya bisa kurang bersih — itu batas alat ini (tanpa layanan AI berbayar).
            </p>
          </section>
        </div>
      </div>
    </AdminShell>
  );
}

export default AdminImageToolPage;
