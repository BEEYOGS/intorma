"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { requiresProductionConfirmation } from "@/lib/dev-agent-guards";
import { SelectMenu } from "@/components/SelectMenu";

type Scope = "FRONTEND" | "API_BACKEND" | "NEON_DB" | "FONNTE" | "GDRIVE" | "VERCEL_DEPLOY";
type Session = {
  id?: string;
  opencode_session_id: string;
  title: string;
  target_scope: Scope;
  status: "ACTIVE" | "COMMITTED" | "DEPLOYED" | "ARCHIVED";
  created_at?: string;
  updated_at?: string;
};
type Health = Record<string, { status: "online" | "offline"; detail: string }>;
type ChatMessage = { role: string; text: string; key: string };
type FileDiff = { file?: string; additions?: number; deletions?: number; status?: string };
type PermissionRequest = { id: string; action: string; resources: string[]; message: string };

const scopes: Array<{ value: Scope; label: string }> = [
  { value: "FRONTEND", label: "Perbaikan bug / UI / katalog" },
  { value: "API_BACKEND", label: "API & backend" },
  { value: "NEON_DB", label: "Optimasi Neon DB" },
  { value: "FONNTE", label: "Integrasi Fonnte" },
  { value: "GDRIVE", label: "Integrasi Google Drive" },
  { value: "VERCEL_DEPLOY", label: "Vercel & deployment" },
];
const healthLabels: Array<[string, string]> = [
  ["opencode", "OpenCode Server"],
  ["repository", "Repo BEEYOGS/intorma"],
  ["neon", "Neon DB"],
  ["vercel", "Vercel (in.torma)"],
  ["fonnte", "Fonnte WA"],
  ["gdrive", "Google Drive"],
];
const quickPrompts = [
  "Audit penggunaan storage dan index tabel di Neon DB (limit 1 GB). Jangan melakukan perubahan skema.",
  "Cek webhook/notifikasi pesan WhatsApp Fonnte dan laporkan temuan sebelum mengubah kode.",
  "Periksa alur upload dan link file cetak di Google Drive, lalu laporkan temuan sebelum mengubah kode.",
  "Cek error terbaru dan periksa bug di halaman order/lacak. Jalankan test yang sesuai.",
];

function progressLabel(type: string): string {
  const labels: Record<string, string> = {
    "session.execution.started": "Agen mulai bekerja",
    "session.step.started": "Agen memulai langkah",
    "session.tool.called": "Agen menjalankan tool",
    "session.shell.started": "Agen menjalankan perintah",
    "session.tool.success": "Tool selesai",
    "session.tool.failed": "Tool gagal",
    "session.step.ended": "Langkah agen selesai",
    "session.idle": "Agen selesai",
    "permission.asked": "Menunggu persetujuan tindakan",
  };
  return labels[type] ?? type;
}

function extractText(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  if (Array.isArray(value)) return value.map(extractText).filter(Boolean).join("\n");
  const record = value as Record<string, unknown>;
  if (typeof record.text === "string") return record.text;
  return Object.values(record).map(extractText).filter(Boolean).join("\n");
}

function parseMessages(value: unknown): ChatMessage[] {
  const items = value && typeof value === "object" && Array.isArray((value as { data?: unknown }).data)
    ? (value as { data: unknown[] }).data
    : value;
  if (!Array.isArray(items)) return [];
  return items.flatMap((item, index) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const info = record.info && typeof record.info === "object"
      ? record.info as Record<string, unknown>
      : record;
    const role = typeof info.role === "string" ? info.role : "assistant";
    const text = extractText(record.parts ?? record);
    return text ? [{ role, text, key: String(info.id ?? index) }] : [];
  });
}

function parseDiffs(value: unknown): FileDiff[] {
  const items = value && typeof value === "object" && Array.isArray((value as { data?: unknown }).data)
    ? (value as { data: unknown[] }).data
    : value;
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is FileDiff => Boolean(item && typeof item === "object"));
}

async function readJson<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Permintaan gagal.");
  return data;
}

export function DevAgentConsole() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [diffs, setDiffs] = useState<FileDiff[]>([]);
  const [permissionRequests, setPermissionRequests] = useState<PermissionRequest[]>([]);
  const [permissionBusy, setPermissionBusy] = useState("");
  const [health, setHealth] = useState<Health>({});
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState<Scope>("FRONTEND");
  const [prompt, setPrompt] = useState("");
  const [progress, setProgress] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const streamRef = useRef<AbortController | null>(null);
  const selectedSession = sessions.find((item) => item.opencode_session_id === selectedId);
  const selectedArchived = selectedSession?.status === "ARCHIVED";

  const loadSessions = useCallback(async () => {
    const response = await fetch("/api/dev-agent/sessions", { cache: "no-store" });
    const data = await readJson<{ sessions: Session[] }>(response);
    setSessions(data.sessions);
  }, []);

  const loadSelected = useCallback(async (id: string) => {
    const response = await fetch(`/api/dev-agent/sessions/${encodeURIComponent(id)}`, { cache: "no-store" });
    const data = await readJson<{ messages: unknown; diffs: unknown }>(response);
    setMessages(parseMessages(data.messages));
    setDiffs(parseDiffs(data.diffs));
  }, []);

  const loadPermissions = useCallback(async (id: string) => {
    const response = await fetch(`/api/dev-agent/sessions/${encodeURIComponent(id)}/permissions`, { cache: "no-store" });
    const data = await readJson<{ requests: PermissionRequest[] }>(response);
    setPermissionRequests(data.requests);
  }, []);

  const runHealthCheck = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/dev-agent/actions/quick-check", { method: "POST" });
      setHealth(await readJson<Health>(response));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Pemeriksaan status gagal.");
    }
  }, []);

  useEffect(() => {
    void loadSessions().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Gagal memuat sesi."));
    void runHealthCheck();
  }, [loadSessions, runHealthCheck]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      setDiffs([]);
      setPermissionRequests([]);
      return;
    }
    void loadSelected(selectedId).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Gagal memuat sesi."));
    void loadPermissions(selectedId).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Gagal memuat permintaan izin."));
  }, [loadPermissions, loadSelected, selectedId]);

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      const response = await fetch("/api/dev-agent/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, target_scope: scope }),
      });
      const data = await readJson<{ session: Session }>(response);
      setTitle("");
      await loadSessions();
      setSelectedId(data.session.opencode_session_id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sesi baru gagal dibuat.");
    }
  }

  async function archiveSession(id: string) {
    await updateSessionStatus(id, "ARCHIVED");
  }

  async function updateSessionStatus(id: string, status: "COMMITTED" | "DEPLOYED" | "ARCHIVED") {
    setError("");
    try {
      const response = await fetch(`/api/dev-agent/sessions/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      await readJson<{ ok: boolean }>(response);
      if (selectedId === id && status === "ARCHIVED") setSelectedId("");
      await loadSessions();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sesi gagal diarsipkan.");
    }
  }

  async function replyToPermission(permission: PermissionRequest, decision: "once" | "reject") {
    if (!selectedId || permissionBusy) return;
    const guarded = requiresProductionConfirmation(
      [permission.action, ...permission.resources, permission.message].join("\n"),
    );
    const confirmedProductionAction =
      decision === "once" &&
      guarded &&
      window.confirm(
        `Tindakan ini berpotensi menyentuh produksi:\n\n${permission.action}\n${permission.resources.join("\n")}\n\nSetujui hanya untuk permintaan ini?`,
      );
    if (decision === "once" && guarded && !confirmedProductionAction) return;

    setPermissionBusy(permission.id);
    setError("");
    try {
      const response = await fetch(
        `/api/dev-agent/sessions/${encodeURIComponent(selectedId)}/permissions/${encodeURIComponent(permission.id)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ decision, confirmedProductionAction }),
        },
      );
      await readJson<{ ok: boolean }>(response);
      await loadPermissions(selectedId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Keputusan izin gagal dikirim.");
    } finally {
      setPermissionBusy("");
    }
  }

  async function sendPrompt(value: string) {
    if (!selectedId || selectedArchived || busy || !value.trim()) return;
    const guarded = requiresProductionConfirmation(value);
    const confirmedProductionAction =
      guarded &&
      window.confirm(
        "Perintah ini dapat melakukan git push atau migrasi database. Pastikan perubahan sudah direview. Lanjutkan?",
      );
    if (guarded && !confirmedProductionAction) return;

    setBusy(true);
    setError("");
    setProgress([]);
    const controller = new AbortController();
    streamRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 120_000);
    try {
      const response = await fetch(
        `/api/dev-agent/sessions/${encodeURIComponent(selectedId)}/prompt`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ prompt: value, confirmedProductionAction }),
          signal: controller.signal,
        },
      );
      if (!response.ok || !response.body) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error ?? "OpenCode gagal menerima perintah.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        buffer += decoder.decode(chunk, { stream: true });
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const line = frame.split(/\r?\n/).find((item) => item.startsWith("data:"));
          if (!line) continue;
          try {
            const event = JSON.parse(line.slice(5).trim()) as {
              type?: string;
              permissionPending?: boolean;
            };
            if (event.type) setProgress((current) => [...current.slice(-7), progressLabel(event.type as string)]);
            if (event.permissionPending) {
              void loadPermissions(selectedId).catch((reason: unknown) =>
                setError(reason instanceof Error ? reason.message : "Gagal memuat permintaan izin."),
              );
            }
          } catch {
            setProgress((current) => [...current.slice(-7), "Langkah agen diperbarui"]);
          }
        }
      }
      await Promise.all([loadSelected(selectedId), loadSessions(), loadPermissions(selectedId)]);
    } catch (reason) {
      setError(
        reason instanceof Error && reason.name === "AbortError"
          ? "Stream dihentikan setelah 2 menit. Periksa sesi sebelum mengirim ulang."
          : reason instanceof Error
            ? reason.message
            : "Perintah gagal dikirim.",
      );
    } finally {
      window.clearTimeout(timeout);
      streamRef.current = null;
      setBusy(false);
    }
  }

  function submitPrompt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = prompt;
    setPrompt("");
    void sendPrompt(value);
  }

  return (
    <div className="mt-7 space-y-6">
      <section data-motion-stagger aria-label="Status layanan" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {healthLabels.map(([key, label]) => {
          const state = health[key]?.status;
          return (
            <div key={key} data-motion="reveal" className="flex min-h-12 items-center justify-between gap-3 rounded-tag-sm border border-line bg-panel/60 px-3.5 py-2.5">
              <span className="text-sm font-medium">{label}</span>
              <span className="inline-flex items-center gap-2 text-xs text-mute" title={health[key]?.detail}>
                <span aria-hidden className={`size-2 rounded-full ${state === "online" ? "bg-emerald-400" : state === "offline" ? "bg-rose-400" : "bg-slate-400"}`} />
                {state === "online" ? "Terhubung" : state === "offline" ? "Offline" : "Belum dicek"}
              </span>
            </div>
          );
        })}
        <button type="button" onClick={() => void runHealthCheck()} className="btn-outline min-h-12 px-4 text-sm sm:col-span-2 xl:col-span-3">
          Periksa koneksi layanan
        </button>
      </section>

      {error && <p role="alert" className="rounded-tag-sm border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">{error}</p>}

      <div data-motion-stagger className="grid gap-6 xl:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="space-y-4">
          <section data-motion="reveal-left" className="rounded-tag-lg border border-line bg-panel/50 p-4">
            <h2 className="font-semibold">+ Tugas Dev Baru</h2>
            <form onSubmit={createSession} className="mt-4 grid gap-3">
              <label className="grid gap-1.5 text-sm">
                <span className="text-mute">Judul tugas</span>
                <input value={title} onChange={(event) => setTitle(event.target.value)} className="field min-h-10 px-3 py-2 text-sm" maxLength={120} required placeholder="Contoh: Audit alur order" />
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="text-mute">Kategori</span>
                <SelectMenu value={scope} onChange={(value) => setScope(value as Scope)} className="field min-h-10 px-3 py-2 text-sm">
                  {scopes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </SelectMenu>
              </label>
              <button className="btn-primary min-h-10 px-4 text-sm">Buat sesi</button>
            </form>
          </section>

          <section data-motion="reveal-left" className="rounded-tag-lg border border-line bg-panel/50 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Sesi maintenance</h2>
              <span className="font-mono text-xs text-mute">{sessions.length}</span>
            </div>
            <ul data-motion-stagger className="mt-3 max-h-[34rem] space-y-1 overflow-y-auto">
              {sessions.map((session) => (
                <li key={session.opencode_session_id} data-motion="reveal">
                  <div className={`rounded-tag-sm border p-3 ${selectedId === session.opencode_session_id ? "border-ink/50 bg-ink/[0.06]" : "border-transparent hover:border-line"}`}>
                    <button type="button" onClick={() => setSelectedId(session.opencode_session_id)} className="w-full text-left">
                      <span className="block truncate text-sm font-medium">{session.title}</span>
                      <span className="mt-1 flex items-center justify-between gap-2 font-mono text-2xs text-mute">
                        <span>{session.target_scope}</span><span>{session.status}</span>
                      </span>
                    </button>
                    {session.status !== "ARCHIVED" && (
                      <button type="button" onClick={() => void archiveSession(session.opencode_session_id)} className="mt-2 text-xs text-mute underline underline-offset-2 hover:text-ink">
                        Arsipkan sesi
                      </button>
                    )}
                  </div>
                </li>
              ))}
              {sessions.length === 0 && <li className="py-4 text-sm text-mute">Belum ada sesi.</li>}
            </ul>
          </section>
        </aside>

        <section className="min-w-0 space-y-5">
          <div data-motion="reveal-right" className="rounded-tag-lg border border-line bg-panel/50">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <p className="eyebrow">OpenCode Workspace</p>
                <h2 className="mt-2 text-lg font-semibold">{selectedSession?.title ?? "Pilih atau buat tugas"}</h2>
              </div>
              {busy && <span role="status" className="tag"><span className="size-2 animate-pulse rounded-full bg-emerald-400" /> Agen sedang bekerja</span>}
            </div>
            {selectedId && !selectedArchived && (
              <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
                <span className="mr-1 text-xs text-mute">Catat status setelah verifikasi manual:</span>
                <button type="button" onClick={() => void updateSessionStatus(selectedId, "COMMITTED")} className="btn-ghost min-h-8 px-2 text-xs">Tandai COMMITTED</button>
                <button type="button" onClick={() => void updateSessionStatus(selectedId, "DEPLOYED")} className="btn-ghost min-h-8 px-2 text-xs">Tandai DEPLOYED</button>
              </div>
            )}
            {permissionRequests.length > 0 && (
              <section data-motion="reveal-scale" aria-label="Persetujuan tindakan OpenCode" aria-live="assertive" className="border-b border-amber-400/30 bg-amber-400/[0.06] px-5 py-4">
                <p className="font-semibold text-amber-100">Persetujuan OpenCode diperlukan</p>
                <p className="mt-1 text-xs text-mute">Izin hanya berlaku untuk permintaan ini; opsi persetujuan permanen tidak tersedia.</p>
                <ul data-motion-stagger className="mt-3 space-y-3">
                  {permissionRequests.map((permission) => (
                    <li key={permission.id} data-motion="reveal" className="rounded-tag-sm border border-line bg-panel/70 p-3">
                      <p className="font-mono text-xs font-semibold">{permission.action}</p>
                      {permission.message && <p className="mt-1 text-sm text-mute">{permission.message}</p>}
                      {permission.resources.length > 0 && (
                        <pre className="mt-2 whitespace-pre-wrap break-words rounded-tag-sm bg-black/20 p-2 font-mono text-xs">{permission.resources.join("\n")}</pre>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={Boolean(permissionBusy) || selectedArchived}
                          onClick={() => void replyToPermission(permission, "once")}
                          className="btn-primary min-h-9 px-3 text-xs"
                        >
                          {permissionBusy === permission.id ? "Mengirim…" : "Izinkan sekali"}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(permissionBusy) || selectedArchived}
                          onClick={() => void replyToPermission(permission, "reject")}
                          className="btn-outline min-h-9 px-3 text-xs"
                        >
                          Tolak
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div data-motion-stagger aria-live="polite" className="max-h-[34rem] min-h-64 space-y-4 overflow-y-auto p-5">
              {!selectedId && <p className="py-16 text-center text-sm text-mute">Buat tugas dev atau pilih sesi di daftar kiri.</p>}
              {selectedId && messages.length === 0 && !busy && <p className="py-12 text-center text-sm text-mute">Belum ada percakapan. Gunakan prompt maintenance atau tulis instruksi.</p>}
              {messages.map((message) => (
                <article key={message.key} data-motion="reveal" className="rounded-tag-sm border border-line bg-black/10 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-mono text-2xs uppercase tracking-widest text-mute">{message.role === "assistant" ? "Agen" : "Admin"}</p>
                    <button type="button" onClick={() => void navigator.clipboard.writeText(message.text)} className="text-xs text-mute underline underline-offset-2 hover:text-ink">Salin</button>
                  </div>
                  <pre className="mt-3 whitespace-pre-wrap break-words font-sans text-sm leading-6 text-ink/90">{message.text}</pre>
                </article>
              ))}
              {progress.length > 0 && (
                <div className="rounded-tag-sm border border-dashed border-line p-4">
                  <p className="eyebrow">Langkah terbaru</p>
                  <ul className="mt-2 space-y-1 text-sm text-mute">{progress.map((step, index) => <li key={`${step}-${index}`}>· {step}</li>)}</ul>
                </div>
              )}
            </div>
            <form onSubmit={submitPrompt} className="border-t border-line p-4 sm:p-5">
              <label className="sr-only" htmlFor="dev-agent-prompt">Perintah untuk agen</label>
              <textarea id="dev-agent-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} disabled={!selectedId || selectedArchived || busy} maxLength={12_000} rows={4} className="field resize-y text-sm" placeholder={selectedArchived ? "Sesi arsip hanya dapat dibaca." : "Jelaskan tugas maintenance atau coding..."} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-mute">Push dan migrasi memerlukan konfirmasi eksplisit.</p>
                <div className="flex gap-2">
                  {busy && <button type="button" onClick={() => streamRef.current?.abort()} className="btn-outline min-h-10 px-4 text-sm">Hentikan stream</button>}
                  <button disabled={!selectedId || selectedArchived || busy || !prompt.trim()} className="btn-primary min-h-10 px-4 text-sm">{busy ? "Menunggu agen…" : "Kirim perintah"}</button>
                </div>
              </div>
            </form>
          </div>

          <section data-motion="reveal" className="rounded-tag-lg border border-line bg-panel/50 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div><p className="eyebrow">Quick maintenance prompts</p><h2 className="mt-2 text-lg font-semibold">Pemeriksaan sekali klik</h2></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!selectedId || selectedArchived || busy} onClick={() => void sendPrompt("Jalankan build dan test/type-check yang tersedia. Laporkan hasil, jangan melakukan commit atau push.")} className="btn-outline min-h-9 px-3 text-xs">Minta agen jalankan build test</button>
                <button type="button" disabled={!selectedId || selectedArchived || busy} onClick={() => void sendPrompt("Cek status deployment Vercel terbaru dengan konfigurasi server yang tersedia, lalu laporkan statusnya.")} className="btn-outline min-h-9 px-3 text-xs">Cek status deploy Vercel</button>
              </div>
            </div>
            <div data-motion-stagger className="mt-4 grid gap-2 sm:grid-cols-2">
              {quickPrompts.map((item) => (
                <button key={item} data-motion="reveal" type="button" disabled={!selectedId || selectedArchived || busy} onClick={() => void sendPrompt(item)} className="min-h-12 rounded-tag-sm border border-line px-3 py-2 text-left text-sm text-ink/75 transition-colors hover:border-ink/40 hover:text-ink disabled:opacity-50">
                  {item}
                </button>
              ))}
            </div>
            <button type="button" disabled={!selectedId || selectedArchived || busy} onClick={() => void sendPrompt("Jalankan pengecekan tipe dan test yang sesuai. Jika semua lolos, jelaskan perubahan dan minta persetujuan saya sebelum membuat commit atau melakukan push. Jangan melakukan push.")} className="btn-outline mt-3 min-h-10 px-4 text-sm">
              Minta commit setelah review (tanpa push)
            </button>
            <button type="button" disabled={!selectedId || selectedArchived || busy} onClick={() => void sendPrompt("Lakukan git commit untuk perubahan yang sudah direview dan lolos test, lalu lakukan git push ke branch produksi BEEYOGS/intorma. Konfirmasi ulang bahwa seluruh test lulus sebelum melanjutkan.")} className="btn-outline ml-2 mt-3 min-h-10 border-rose-400/40 px-4 text-sm text-rose-100 hover:border-rose-300">
              Approve Git Commit &amp; Push
            </button>
          </section>

          {selectedId && diffs.length > 0 && (
            <section data-motion="reveal-right" className="rounded-tag-lg border border-line bg-panel/50 p-5">
              <p className="eyebrow">Preview perubahan</p>
              <h2 className="mt-2 text-lg font-semibold">File yang diubah</h2>
              <ul className="mt-3 divide-y divide-line">
                {diffs.map((diff, index) => (
                  <li key={`${diff.file ?? "file"}-${index}`} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                    <span className="break-all font-mono">{diff.file ?? "File tanpa nama"}</span>
                    <span className="font-mono text-xs text-mute">+{diff.additions ?? 0} / −{diff.deletions ?? 0}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
      </div>
    </div>
  );
}
