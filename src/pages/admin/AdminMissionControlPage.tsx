import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Zap,
} from '../../components/ui/d2-icons';
import { AppLink } from '../../lib/router';
import { copyText } from '../../lib/clipboard';
import { analyzeColorPrintGamut } from '../../lib/intorma-core-engine';
import { CommandPalette } from '../../components/layout/CommandPalette';

type TaskStatus = 'needs_you' | 'running' | 'finished';
type ArtifactTab = 'spec' | 'gamut' | 'wa';

interface StudioTask {
  id: string;
  code: string;
  title: string;
  client: string;
  category: string;
  status: TaskStatus;
  progressLabel: string;
  hexSample: string;
  specLines: Array<{ label: string; value: string }>;
  checklist: Array<{ id: string; label: string; done: boolean }>;
  thoughts: string;
  logs: Array<{ type: 'brief' | 'tool' | 'note' | 'artifact'; title: string; detail: string; time: string }>;
}

const INITIAL_TASKS: StudioTask[] = [
  {
    id: 't1',
    code: 'INT-011226001',
    title: 'Spanduk Booth Bazar 3×1 m + Mata Ayam',
    client: 'Kopi Singkawang',
    category: 'Outdoor Flexi',
    status: 'needs_you',
    progressLabel: 'Menunggu ACC desain',
    hexSample: '#f97316',
    specLines: [
      { label: 'Ukuran Jadi', value: '300 × 100 cm' },
      { label: 'Kanvas (+Bleed)', value: '308 × 108 cm' },
      { label: 'Resolusi', value: '120 DPI (Bagus)' },
      { label: 'Finishing', value: 'Lipat lem + 8 mata ayam' },
    ],
    checklist: [
      { id: 'c1', label: 'Mode warna CMYK siap RIP', done: true },
      { id: 'c2', label: 'Bleed lebihan 4 cm per sisi', done: true },
      { id: 'c3', label: 'Konfirmasi ejaan nomor WA klien', done: false },
      { id: 'c4', label: 'ACC final mockup sebelum cetak', done: false },
    ],
    thoughts:
      'File klien resolusi 120 DPI cukup tajam untuk jarak pandang >1.5 meter. Warna oranye #f97316 memiliki Delta-E kecil di gamut CMYK sehingga aman tanpa test strip tambahan.',
    logs: [
      { type: 'brief', title: 'Brief Klien', detail: 'Spanduk 3×1 m nuansa gelap oranye untuk booth bazar akhir pekan.', time: '09:12' },
      { type: 'tool', title: 'Core Engine · Gamut Check', detail: 'HEX #f97316 → OKLCH aman dicetak, bleed 4 cm terverifikasi.', time: '09:14' },
      { type: 'artifact', title: 'Spec & Checklist Siap Review', detail: 'Klik untuk membuka detail QC & draft konfirmasi WA di panel kanan.', time: '09:16' },
    ],
  },
  {
    id: 't2',
    code: 'INT-011226004',
    title: 'Stiker Vinyl Label Kemasan A3+ (5 lbr)',
    client: 'Dapur Mama Lina',
    category: 'Stiker Kiss-Cut',
    status: 'needs_you',
    progressLabel: 'Perlu cek warna neon',
    hexSample: '#00ff88',
    specLines: [
      { label: 'Format Lembar', value: 'A3+ (32.5 × 48.5 cm)' },
      { label: 'Jumlah', value: '5 lembar kiss-cut' },
      { label: 'Resolusi', value: '300 DPI (Optimal)' },
      { label: 'Laminasi', value: 'Doff tahan air' },
    ],
    checklist: [
      { id: 'c1', label: 'Garis potong kiss-cut terpisah layer', done: true },
      { id: 'c2', label: 'Peringatan warna hijau neon ke klien', done: false },
      { id: 'c3', label: 'Font Convert Curves', done: true },
    ],
    thoughts:
      'Warna hijau #00ff88 sangat jenuh (RGB neon). Saat dikonversi ke CMYK berisiko tampak lebih kalem — wajib konfirmasi ke klien sebelum naik cetak.',
    logs: [
      { type: 'brief', title: 'Brief Klien', detail: 'Label stiker botol 5×5 cm bulat, minta warna hijau menyala.', time: '10:02' },
      { type: 'tool', title: 'culori · Delta-E Alert', detail: 'Terdeteksi pergeseran gamut CMYK tinggi pada #00ff88.', time: '10:04' },
      { type: 'artifact', title: 'Simulasi Warna Cetak Tersedia', detail: 'Buka tab Color Gamut untuk membandingkan layar vs cetak.', time: '10:05' },
    ],
  },
  {
    id: 't3',
    code: 'INT-011226007',
    title: 'Kaos Panitia Event DTF (12 pcs)',
    client: 'Komunitas Lari SKW',
    category: 'Apparel DTF',
    status: 'running',
    progressLabel: 'Mencetak film DTF 8/12 pcs…',
    hexSample: '#3b82f6',
    specLines: [
      { label: 'Bahan', value: 'Cotton Combed 30s Hitam' },
      { label: 'Area Sablon', value: 'A3 Depan + Logo Belakang' },
      { label: 'Jumlah', value: '12 pcs (M:4, L:5, XL:3)' },
      { label: 'Estimasi', value: 'Selesai hari ini 17:00 WIB' },
    ],
    checklist: [
      { id: 'c1', label: 'Roster ukuran lengkap dari klien', done: true },
      { id: 'c2', label: 'Mockup kaos ACC di WhatsApp', done: true },
      { id: 'c3', label: 'Press panas 160°C & QC jahitan', done: false },
    ],
    thoughts: 'ACC sudah diterima pukul 08:30 WIB. Film DTF sedang dicetak dan siap tahap press.',
    logs: [
      { type: 'brief', title: 'Order Terkonfirmasi', detail: 'DP 50% terverifikasi via Midtrans.', time: '08:30' },
      { type: 'tool', title: 'Mesin DTF', detail: 'Batch 1–8 selesai dicetak, lanjut 4 pcs terakhir.', time: '11:05' },
    ],
  },
  {
    id: 't4',
    code: 'INT-011226009',
    title: 'Kartu Nama Foil Emas (2 box)',
    client: 'Studio Arsitek Kalbar',
    category: 'Offset Print',
    status: 'finished',
    progressLabel: 'Siap diambil / lunas',
    hexSample: '#f59e0b',
    specLines: [
      { label: 'Ukuran', value: '9 × 5.5 cm (2 sisi)' },
      { label: 'Kertas', value: 'Art Carton 310 gsm' },
      { label: 'Jumlah', value: '2 box (200 pcs)' },
      { label: 'Status Bayar', value: 'LUNAS' },
    ],
    checklist: [
      { id: 'c1', label: 'Potong presisi & cek sudut', done: true },
      { id: 'c2', label: 'Foto hasil akhir dikirim WA', done: true },
    ],
    thoughts: 'Seluruh QC lolos. Notifikasi siap ambil sudah terkirim lewat GoWA.',
    logs: [
      { type: 'tool', title: 'GoWA Notifier', detail: 'Pesan siap ambil terkirim ke nomor pelanggan.', time: '09:50' },
    ],
  },
];

export function AdminMissionControlPage() {
  const [tasks, setTasks] = useState<StudioTask[]>(INITIAL_TASKS);
  const [activeId, setActiveId] = useState<string>(INITIAL_TASKS[0].id);
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [rightTab, setRightTab] = useState<ArtifactTab>('spec');
  const [rightWidthPct, setRightWidthPct] = useState(38);
  const [thoughtOpen, setThoughtOpen] = useState(false);
  const [composer, setComposer] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const draggingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeTask = useMemo(
    () => tasks.find((t) => t.id === activeId) ?? tasks[0],
    [tasks, activeId],
  );

  const gamut = useMemo(
    () => analyzeColorPrintGamut(activeTask.hexSample),
    [activeTask.hexSample],
  );

  const waUpdate = useMemo(() => {
    const statusText =
      activeTask.status === 'needs_you'
        ? 'sedang menunggu ACC desain sebelum naik cetak'
        : activeTask.status === 'running'
          ? 'sedang dalam tahap produksi'
          : 'SUDAH SELESAI dan siap diambil';
    return `Halo Kak ${activeTask.client}, update pesanan *${activeTask.code}* (${activeTask.title}):\nStatus: *${statusText}*.\nCek detail di: https://in-torma.vercel.app/lacak/${activeTask.code}`;
  }, [activeTask]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const nextRightPct = ((rect.right - e.clientX) / Math.max(1, rect.width)) * 100;
      setRightWidthPct(Math.max(24, Math.min(54, nextRightPct)));
    };
    const onUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const updateTask = (id: string, fn: (t: StudioTask) => StudioTask) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? fn(t) : t)));
  };

  const approveTask = (id: string) => {
    const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    updateTask(id, (t) => ({
      ...t,
      status: 'running',
      progressLabel: 'Disetujui · Masuk antrean cetak…',
      logs: [
        ...t.logs,
        { type: 'tool', title: 'ACC Diterima', detail: 'Dipindahkan ke antrean SEDANG PRODUKSI.', time: now },
      ],
    }));
  };

  const markFinished = (id: string) => {
    const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    updateTask(id, (t) => ({
      ...t,
      status: 'finished',
      progressLabel: 'Selesai & siap diambil',
      logs: [
        ...t.logs,
        { type: 'tool', title: 'Produksi Selesai', detail: 'Siap dikirim / diambil pelanggan.', time: now },
      ],
    }));
  };

  const sendNote = () => {
    const text = composer.trim();
    if (!text) return;
    const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    updateTask(activeTask.id, (t) => ({
      ...t,
      logs: [...t.logs, { type: 'note', title: 'Catatan Studio', detail: text, time: now }],
    }));
    setComposer('');
  };

  const toggleCheck = (checkId: string) => {
    updateTask(activeTask.id, (t) => ({
      ...t,
      checklist: t.checklist.map((c) => (c.id === checkId ? { ...c, done: !c.done } : c)),
    }));
  };

  const copyWa = async () => {
    const res = await copyText(waUpdate);
    if (res.ok) {
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 1500);
    }
  };

  const needsYou = tasks.filter((t) => t.status === 'needs_you');
  const running = tasks.filter((t) => t.status === 'running');
  const finished = tasks.filter((t) => t.status === 'finished');

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#0B0D11] text-[#F1F5F9]">
      {/* 1. TOP COMMAND BAR (h-11) */}
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#11141B] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLeft((v) => !v)}
            aria-label="Toggle sidebar antrean"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md rounded-bl-none border border-white/[0.08] bg-white/[0.03] text-[#94A3B8] hover:text-white"
          >
            <ChevronLeft className={`size-4 transition-transform ${showLeft ? '' : 'rotate-180'}`} aria-hidden="true" />
          </button>
          <AppLink href="/admin" className="truncate font-mono text-xs font-semibold tracking-tight text-white">
            in.torma
          </AppLink>
          <span className="text-[#64748B]">/</span>
          <span className="hidden truncate font-mono text-[11px] text-[#94A3B8] sm:inline">
            mission-control
          </span>
        </div>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="hidden h-7 w-72 cursor-pointer items-center justify-between rounded-md rounded-bl-none border border-white/[0.08] bg-[#0B0D11] px-2.5 text-[11px] text-[#64748B] hover:border-white/20 hover:text-[#CBD5E1] md:inline-flex"
        >
          <span className="inline-flex items-center gap-1.5">
            <Search className="size-3.5" aria-hidden="true" />
            Cari halaman atau perintah…
          </span>
          <kbd className="rounded border border-white/10 px-1 font-mono text-[10px]">Ctrl K</kbd>
        </button>

        <div className="flex items-center gap-1.5">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] text-emerald-400 sm:inline-flex">
            <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
            Studio Online
          </span>
          <AppLink
            href="/admin/studio-desainer"
            className="inline-flex h-7 items-center gap-1 rounded-md rounded-bl-none border border-[var(--accent)]/50 bg-[var(--accent)]/15 px-2 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]"
          >
            <Sparkles className="size-3" aria-hidden="true" />
            <span className="hidden lg:inline">Studio</span>
          </AppLink>
          <AppLink
            href="/admin/core-engine"
            className="inline-flex h-7 items-center gap-1 rounded-md rounded-bl-none border border-white/[0.1] bg-white/[0.03] px-2 text-[11px] font-medium text-[#CBD5E1] hover:border-white/25"
          >
            <Zap className="size-3 text-[var(--accent)]" aria-hidden="true" />
            <span className="hidden lg:inline">Engine</span>
          </AppLink>
          <button
            type="button"
            onClick={() => setShowRight((v) => !v)}
            aria-label="Toggle panel artifact"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md rounded-bl-none border border-white/[0.08] bg-white/[0.03] text-[#94A3B8] hover:text-white"
          >
            <ChevronRight className={`size-4 transition-transform ${showRight ? '' : 'rotate-180'}`} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* 2. 3-PANE RESIZABLE WORKSPACE */}
      <div ref={containerRef} className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT PANE: MISSION CONTROL SIDEBAR */}
        {showLeft && (
          <aside className="flex w-64 shrink-0 flex-col border-r border-white/[0.08] bg-[#11141B] lg:w-72">
            <div className="flex-1 space-y-4 overflow-y-auto p-3">
              {(
                [
                  { label: 'BUTUH ACC', items: needsYou, color: 'text-amber-400', badge: 'bg-amber-500/15 text-amber-400' },
                  { label: 'SEDANG PRODUKSI', items: running, color: 'text-sky-400', badge: 'bg-sky-500/15 text-sky-400' },
                  { label: 'SELESAI', items: finished, color: 'text-emerald-400', badge: 'bg-emerald-500/15 text-emerald-400' },
                ] as const
              ).map((group) => (
                <section key={group.label} className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className={`font-mono text-[10px] font-semibold tracking-wider ${group.color}`}>
                      {group.label}
                    </span>
                    <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${group.badge}`}>
                      {group.items.length}
                    </span>
                  </div>
                  {group.items.map((task) => {
                    const active = task.id === activeTask.id;
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => setActiveId(task.id)}
                        className={`w-full cursor-pointer rounded-lg rounded-bl-none border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-[var(--accent)]/50 bg-[#181C26]'
                            : 'border-transparent bg-transparent hover:border-white/[0.08] hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] text-[#64748B]">{task.code}</span>
                          {task.status === 'running' && (
                            <RefreshCw className="size-3 animate-spin text-sky-400" aria-hidden="true" />
                          )}
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-[#F1F5F9]">{task.title}</p>
                        <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">{task.progressLabel}</p>
                      </button>
                    );
                  })}
                </section>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-white/[0.08] p-2.5 font-mono text-[10px] text-[#64748B]">
              <AppLink href="/admin" className="hover:text-white">← Konsol Admin</AppLink>
              <span>v1.0</span>
            </div>
          </aside>
        )}

        {/* CENTER PANE: EXECUTION STREAM */}
        <main className="flex min-w-0 flex-1 flex-col bg-[#0B0D11]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-[#94A3B8]">{activeTask.code}</span>
                <span
                  className={`rounded-md rounded-bl-none px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    activeTask.status === 'needs_you'
                      ? 'bg-amber-500/15 text-amber-400'
                      : activeTask.status === 'running'
                        ? 'bg-sky-500/15 text-sky-400'
                        : 'bg-emerald-500/15 text-emerald-400'
                  }`}
                >
                  {activeTask.status === 'needs_you' ? 'BUTUH ACC' : activeTask.status === 'running' ? 'PRODUKSI' : 'SELESAI'}
                </span>
              </div>
              <h1 className="mt-0.5 truncate text-sm font-semibold text-white sm:text-base">
                {activeTask.title}
              </h1>
            </div>
            <span className="rounded border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-[#94A3B8]">
              {activeTask.client}
            </span>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {/* Collapsible Thought / Technical Analysis */}
            <div className="overflow-hidden rounded-lg rounded-bl-none border border-white/[0.08] bg-[#11141B]">
              <button
                type="button"
                onClick={() => setThoughtOpen((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-xs text-[#94A3B8] hover:text-white"
              >
                <span className="font-mono text-[11px]">Analisis Teknis Studio</span>
                <ChevronDown
                  className={`size-4 transition-transform ${thoughtOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {thoughtOpen && (
                <p className="border-t border-white/[0.08] px-3 py-2.5 text-xs leading-relaxed text-[#CBD5E1]">
                  {activeTask.thoughts}
                </p>
              )}
            </div>

            {activeTask.logs.map((entry, idx) => (
              <div
                key={`${entry.title}-${idx}`}
                onClick={() => {
                  if (entry.type === 'artifact') {
                    setShowRight(true);
                    setRightTab(entry.detail.includes('Color Gamut') ? 'gamut' : 'spec');
                  }
                }}
                className={`rounded-lg rounded-bl-none border p-3 text-xs ${
                  entry.type === 'artifact'
                    ? 'cursor-pointer border-[var(--accent)]/40 bg-[var(--accent)]/10 hover:border-[var(--accent)]'
                    : entry.type === 'tool'
                      ? 'border-white/[0.08] bg-[#11141B] font-mono'
                      : 'border-white/[0.08] bg-[#181C26]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">{entry.title}</span>
                  <span className="font-mono text-[10px] text-[#64748B]">{entry.time}</span>
                </div>
                <p className="mt-1 text-[#CBD5E1]">{entry.detail}</p>
              </div>
            ))}
          </div>

          {/* Sticky Human-in-the-Loop Action Bar */}
          {activeTask.status === 'needs_you' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-500/30 bg-amber-500/10 px-4 py-2.5">
              <span className="font-mono text-[11px] font-medium text-amber-300">
                Menunggu keputusan sebelum lanjut produksi
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => approveTask(activeTask.id)}
                  className="min-h-9 cursor-pointer rounded-md rounded-bl-none bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)] hover:opacity-90"
                >
                  Approve &amp; Lanjut Cetak
                </button>
              </div>
            </div>
          )}

          {activeTask.status === 'running' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-500/30 bg-sky-500/10 px-4 py-2.5">
              <span className="font-mono text-[11px] text-sky-300">Sedang diproduksi di studio</span>
              <button
                type="button"
                onClick={() => markFinished(activeTask.id)}
                className="min-h-9 cursor-pointer rounded-md rounded-bl-none bg-emerald-500 px-3 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                Tandai Selesai
              </button>
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendNote();
            }}
            className="flex items-center gap-2 border-t border-white/[0.08] bg-[#11141B] p-3"
          >
            <input
              value={composer}
              onChange={(e) => setComposer(e.target.value)}
              placeholder="Tambah catatan produksi atau revisi..."
              className="min-h-10 flex-1 rounded-md rounded-bl-none border border-white/[0.08] bg-[#0B0D11] px-3 text-xs text-white outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40"
            />
            <button
              type="submit"
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md rounded-bl-none bg-[#181C26] border border-white/10 px-3 text-xs font-medium text-white hover:border-[var(--accent)]"
            >
              <Send className="size-3.5" aria-hidden="true" />
              Catat
            </button>
          </form>
        </main>

        {/* RESIZE HANDLE */}
        {showRight && (
          <div
            onPointerDown={() => {
              draggingRef.current = true;
            }}
            title="Geser untuk ubah lebar panel kanan"
            className="hidden w-1 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-[var(--accent)] lg:block"
          />
        )}

        {/* RIGHT PANE: ARTIFACT & REVIEW PANEL */}
        {showRight && (
          <aside
            style={{ width: `${rightWidthPct}%` }}
            className="hidden shrink-0 flex-col border-l border-white/[0.08] bg-[#11141B] lg:flex"
          >
            <div className="flex border-b border-white/[0.08] px-2 pt-2">
              {(
                [
                  { id: 'spec', label: 'Spec & QC' },
                  { id: 'gamut', label: 'Color Gamut' },
                  { id: 'wa', label: 'Draft WA' },
                ] as Array<{ id: ArtifactTab; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRightTab(t.id)}
                  className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                    rightTab === t.id
                      ? 'border-[var(--accent)] text-white'
                      : 'border-transparent text-[#64748B] hover:text-[#CBD5E1]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {rightTab === 'spec' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2.5">
                    {activeTask.specLines.map((line) => (
                      <div key={line.label} className="rounded-lg rounded-bl-none border border-white/[0.08] bg-[#0B0D11] p-3">
                        <p className="font-mono text-[10px] uppercase text-[#64748B]">{line.label}</p>
                        <p className="mt-1 font-mono text-xs font-semibold text-white">{line.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                      Checklist Pre-Print QC
                    </p>
                    {activeTask.checklist.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleCheck(item.id)}
                        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg rounded-bl-none border p-2.5 text-left text-xs ${
                          item.done
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                            : 'border-white/[0.08] bg-[#0B0D11] text-[#CBD5E1] hover:border-white/20'
                        }`}
                      >
                        <Check className={`size-3.5 shrink-0 ${item.done ? 'opacity-100' : 'opacity-25'}`} aria-hidden="true" />
                        <span className={item.done ? 'line-through opacity-85' : ''}>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {rightTab === 'gamut' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-white">Simulasi CMYK (culori)</p>
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] text-[#CBD5E1]">
                      ΔE {gamut.deltaE} · {gamut.risk}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 overflow-hidden rounded-xl rounded-bl-none border border-white/[0.08]">
                    <div className="flex h-28 flex-col justify-end p-2.5" style={{ backgroundColor: gamut.inputHex }}>
                      <span className="w-fit rounded bg-black/60 px-2 py-0.5 font-mono text-[10px] text-white">RGB {gamut.inputHex}</span>
                    </div>
                    <div className="flex h-28 flex-col justify-end p-2.5" style={{ backgroundColor: gamut.simulatedPrintHex }}>
                      <span className="w-fit rounded bg-black/60 px-2 py-0.5 font-mono text-[10px] text-white">Print {gamut.simulatedPrintHex}</span>
                    </div>
                  </div>
                  <div className="space-y-1.5 rounded-lg rounded-bl-none border border-white/[0.08] bg-[#0B0D11] p-3 font-mono text-[11px]">
                    <p><span className="text-[#64748B]">CMYK:</span> {gamut.cmykLabel}</p>
                    <p><span className="text-[#64748B]">OKLCH:</span> {gamut.oklchLabel}</p>
                    <p><span className="text-[#64748B]">LAB:</span> {gamut.labLabel}</p>
                  </div>
                  <p className="text-xs leading-relaxed text-[#94A3B8]">{gamut.advice}</p>
                </div>
              )}

              {rightTab === 'wa' && (
                <div className="space-y-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    Pesan Update WhatsApp
                  </p>
                  <pre className="whitespace-pre-wrap rounded-lg rounded-bl-none border border-white/[0.08] bg-[#0B0D11] p-3 font-sans text-xs leading-relaxed text-[#CBD5E1]">
                    {waUpdate}
                  </pre>
                  <button
                    type="button"
                    onClick={() => void copyWa()}
                    className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg rounded-bl-none bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]"
                  >
                    <Copy className="size-3.5" aria-hidden="true" />
                    {copiedWa ? 'Tersalin!' : 'Salin Pesan WA'}
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
