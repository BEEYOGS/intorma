import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ArrowDown,
  Check,
  CheckCheck,
  Download,
  Inbox,
  Loader2,
  MessageCircle,
  Paperclip,
  RefreshCw,
  Send,
  X,
} from './d2-icons';
import { api } from '../../lib/api';
import type { ChatMessageAttachment, Order, OrderMessage } from '../../lib/types';
import {
  MESSAGE_BODY_MAX,
  messageBodyError,
  normalizeMessageBody,
  quickRepliesFor,
  type MessageViewer,
} from '../../lib/messages';
import { relativeTimeLabel } from '../../lib/live-time';
import { useLiveNow } from '../../lib/use-live-now';
import { tanggalJam } from '../../lib/format';
import { Button } from './Button';
import { Textarea } from './Input';
import { useToast } from './Toast';
import { AppLink } from '../../lib/router';

interface OrderConversationProps {
  order: Order;
  viewer: MessageViewer;
  /** Dipanggil saat jumlah pesan belum dibaca berubah (0 = sudah dibaca semua). */
  onUnreadChange?: (unread: number) => void;
  className?: string;
}

function appendMessage(prev: OrderMessage[], next: OrderMessage): OrderMessage[] {
  if (prev.some((message) => message.id === next.id)) return prev;
  return [...prev, next];
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Berkas yang sudah selesai diunggah dan siap dilampirkan pada pesan berikutnya. */
interface PendingAttachment {
  code: string;
  name: string;
  mime: string;
  size: number;
  /** URL blob lokal untuk pratinjau sebelum server membalas URL bertanda tangan. */
  previewUrl: string;
}

function putFileToDrive(
  uploadUrl: string,
  file: File,
): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const json = JSON.parse(xhr.responseText || '{}') as { id?: string };
          if (json.id) {
            resolve({ id: json.id });
            return;
          }
        } catch {
          /* jatuh ke reject di bawah */
        }
        reject(new Error('Respons Google Drive tidak menyertakan ID file.'));
      } else {
        reject(new Error('Unggah berkas ke Google Drive gagal.'));
      }
    };
    xhr.onerror = () => reject(new Error('Unggah berkas ke Google Drive gagal.'));
    xhr.send(file);
  });
}

/** Kartu lampiran di dalam bubble pesan: pratinjau gambar (bila ada) + tautan unduh. */
function MessageAttachmentCard({ attachment }: { attachment: ChatMessageAttachment }) {
  const [previewBroken, setPreviewBroken] = useState(false);
  useEffect(() => setPreviewBroken(false), [attachment.url]);
  const isImage = Boolean(attachment.url) && attachment.mime.startsWith('image/');
  return (
    <div className="mt-1.5 first:mt-0 text-left">
      {isImage && !previewBroken && (
        <img
          src={attachment.url}
          alt={`Pratinjau ${attachment.name}`}
          loading="lazy"
          onError={() => setPreviewBroken(true)}
          className="max-h-48 w-auto max-w-full rounded-[var(--radius-md)] border border-[var(--v2-border-base)] object-contain"
        />
      )}
      {isImage && previewBroken && (
        <p className="mb-1 text-[11px] opacity-80">
          Pratinjau tidak tersedia — buka berkasnya untuk melihat.
        </p>
      )}
      <a
        href={attachment.url || undefined}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Unduh ${attachment.name} (${formatFileSize(attachment.size)})`}
        className="relative mt-1.5 inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-02)]"
        title={`Unduh ${attachment.name}`}
      >
        <Download aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-muted)]" />
        <span className="max-w-40 truncate text-[11px] font-medium">{attachment.name}</span>
        <span className="shrink-0 font-mono text-[9px] text-[var(--v2-text-muted)]">
          {formatFileSize(attachment.size)}
        </span>
      </a>
    </div>
  );
}

export function OrderConversation({ order, viewer, onUnreadChange, className = '' }: OrderConversationProps) {
  const { showToast } = useToast();
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [newBelow, setNewBelow] = useState(0);
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [attaching, setAttaching] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const stickBottomRef = useRef(true);
  const prevCountRef = useRef(0);
  const liveNow = useLiveNow(30_000);
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachInputId = useId();
  const onUnreadRef = useRef(onUnreadChange);
  const activeCodeRef = useRef(order.code);
  const uploadGenRef = useRef(0);

  useEffect(() => {
    onUnreadRef.current = onUnreadChange;
  }, [onUnreadChange]);

  // Saat berpindah pesanan, mulai lagi dari dasar percakapan baru.
  useEffect(() => {
    if (activeCodeRef.current === order.code) return;
    activeCodeRef.current = order.code;
    prevCountRef.current = 0;
    stickBottomRef.current = true;
    uploadGenRef.current += 1;
    setNewBelow(0);
    setAttachment((current) => {
      if (current) URL.revokeObjectURL(current.previewUrl);
      return null;
    });
    setAttaching(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [order.code]);

  const customerWa = viewer === 'customer' ? order.wa : undefined;

  const load = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!options.silent) {
        setLoading(true);
        setError('');
      }
      try {
        const result = await api.getOrderMessages(order.code, customerWa);
        setMessages(result.messages);
        setLoaded(true);
        const nextUnread = result.unread[viewer] ?? 0;
        setUnread(nextUnread);
        onUnreadRef.current?.(nextUnread);
        if (nextUnread > 0) {
          try {
            await api.markOrderMessagesRead(order.code, customerWa);
            setUnread(0);
            onUnreadRef.current?.(0);
          } catch {
            // Gagal menandai terbaca tidak menghalangi pelanggan membaca percakapan.
          }
        }
      } catch (err) {
        if (!options.silent) {
          setError(err instanceof Error ? err.message : 'Gagal memuat percakapan.');
        }
      } finally {
        if (!options.silent) setLoading(false);
      }
    },
    [customerWa, order.code, viewer],
  );

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load({ silent: true });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const element = listRef.current;
    if (!element) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollTo({ top: element.scrollHeight, behavior: reduced ? 'auto' : behavior });
    stickBottomRef.current = true;
    setNewBelow(0);
  }, []);

  const handleListScroll = () => {
    const element = listRef.current;
    if (!element) return;
    const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 28;
    stickBottomRef.current = atBottom;
    if (atBottom) setNewBelow(0);
  };

  useEffect(() => {
    const element = listRef.current;
    if (!element) return;
    const previous = prevCountRef.current;
    prevCountRef.current = messages.length;
    if (messages.length === 0) return;

    if (previous === 0 || stickBottomRef.current) {
      const frame = requestAnimationFrame(() => {
        element.scrollTop = element.scrollHeight;
        stickBottomRef.current = true;
        setNewBelow(0);
      });
      return () => cancelAnimationFrame(frame);
    }

    if (messages.length > previous) {
      setNewBelow((count) => count + (messages.length - previous));
    }
  }, [messages.length]);

  const clearAttachment = () => {
    setAttachment((current) => {
      if (current) URL.revokeObjectURL(current.previewUrl);
      return null;
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAttachFile = async (file: File | null) => {
    if (!file || attaching || sending) return;
    if (file.size > 200 * 1024 * 1024) {
      showToast('Ukuran berkas maksimal 200 MB.', 'error');
      return;
    }
    const generation = uploadGenRef.current + 1;
    uploadGenRef.current = generation;
    const startedFor = order.code;
    setAttaching(true);
    try {
      // Identitas: pelanggan lewat nomor WA pesanan, admin lewat bearer token.
      // Token sesi upload membawa identitas bertanda tangan sehingga server
      // mencatat berkas sebagai milik pemanggil (lihat routes/drive.ts).
      const session = await api.getUploadSession(customerWa);
      if (!session.drive || !session.token) {
        throw new Error('Penyimpanan berkas belum aktif. Hubungi studio lewat WhatsApp.');
      }
      const init = await api.initDriveUpload(session.token, {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
      });
      const uploaded = await putFileToDrive(init.uploadUrl, file);
      const finalized = await api.finalizeDriveUpload(session.token, uploaded.id);
      // Pesanan berganti saat unggahan berjalan: jangan pasang ke percakapan baru.
      if (uploadGenRef.current !== generation || activeCodeRef.current !== startedFor) return;
      setAttachment((current) => {
        if (current) URL.revokeObjectURL(current.previewUrl);
        return {
          code: finalized.code,
          name: finalized.name || file.name,
          mime: finalized.mime || file.type || 'application/octet-stream',
          size: finalized.size || file.size,
          previewUrl: URL.createObjectURL(file),
        };
      });
    } catch (err) {
      if (uploadGenRef.current === generation) {
        showToast(err instanceof Error ? err.message : 'Berkas gagal diunggah.', 'error');
      }
    } finally {
      if (uploadGenRef.current === generation) {
        setAttaching(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    if (attaching) {
      setError('Tunggu berkas selesai diunggah dulu.');
      return;
    }
    const pending = attachment;
    // Pesan boleh hanya berisi lampiran; validasi teks hanya bila tidak ada lampiran.
    if (!pending) {
      const validation = messageBodyError(draft);
      if (validation) {
        setError(validation);
        textareaRef.current?.focus();
        return;
      }
    }
    const body = normalizeMessageBody(draft).slice(0, MESSAGE_BODY_MAX);
    setSending(true);
    setError('');
    try {
      const result = await api.sendOrderMessage(order.code, body, customerWa, pending?.code);
      stickBottomRef.current = true;
      setMessages((prev) => appendMessage(prev, result.message));
      setDraft('');
      if (pending) {
        URL.revokeObjectURL(pending.previewUrl);
        setAttachment(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
      setUnread(0);
      onUnreadRef.current?.(0);
      showToast(viewer === 'studio' ? 'Balasan terkirim ke pelanggan.' : 'Pesan terkirim ke studio.', 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mengirim pesan.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setSending(false);
    }
  };

  const useTemplate = (template: string) => {
    setDraft(template);
    textareaRef.current?.focus();
  };

  return (
    <section className={`rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] ${className}`}>
      <div className="flex items-start justify-between gap-3 border-b border-[var(--v2-border-base)] p-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-accent)] ">
            <MessageCircle aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-semibold">
                {viewer === 'studio' ? 'Percakapan Pelanggan' : 'Ruang Kerja Pesanan'}
              </h3>
              {unread > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--v2-danger-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--v2-danger-fg)]">
                  <span className="live-dot" aria-hidden="true" />
                  {unread} baru
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
              {viewer === 'studio'
                ? `Balas ${order.name} soal brief, revisi, atau file pesanan ${order.code}. `
                : 'Diskusikan brief, revisi, dan file langsung dengan studio. Balasan juga dikirim ke WhatsApp Anda. '}
              <AppLink
                href={viewer === 'studio' ? '/admin/pesan' : '/pesan'}
                className="font-medium text-[var(--v2-text-accent)] underline underline-offset-2"
              >
                {viewer === 'studio' ? 'Buka semua di Pesan pelanggan' : 'Buka di Pesan studio'}
              </AppLink>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Muat ulang percakapan"
          title="Muat ulang percakapan"
          disabled={loading}
          className="comfort-target before:-inset-1 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw aria-hidden="true" className={`size-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="relative">
        <div
          ref={listRef}
          aria-live="polite"
          onScroll={handleListScroll}
          className="max-h-80 space-y-3 overflow-y-auto overscroll-contain p-4"
        >
        {loading && !loaded ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--v2-text-muted)]">
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            <span>Memuat percakapan…</span>
          </div>
        ) : error && !loaded ? (
          <p role="alert" className="rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-fg)]/[0.06] p-3 text-xs text-[var(--v2-danger-fg)]">
            {error}
          </p>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <Inbox aria-hidden="true" className="size-6 text-[var(--v2-text-muted)]" />
            <p className="text-sm font-medium text-[var(--v2-text-muted)]">Belum ada pesan</p>
            <p className="max-w-xs text-xs leading-relaxed text-[var(--v2-text-muted)]">
              {viewer === 'studio'
                ? 'Mulai percakapan untuk mengonfirmasi brief atau mengirim update produksi.'
                : 'Tulis pertanyaan atau update revisi pertama Anda di sini.'}
            </p>
          </div>
        ) : (
          messages.map((message, index) => {
            const mine = message.sender === viewer;
            const isNewest = index === messages.length - 1;
            const readAt =
              message.sender === 'studio' ? message.read_by_customer_at : message.read_by_studio_at;
            return (
              <div
                key={message.id}
                className={`flex ${mine ? 'justify-end' : 'justify-start'} ${isNewest ? 'message-in' : ''}`}
              >
                <div className={`max-w-[85%] ${mine ? 'items-end text-right' : 'items-start text-left'} flex flex-col gap-1`}>
                  <div
                    className={`max-w-full break-words rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                      mine
                        ? 'rounded-md bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)]'
                        : 'rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] text-[var(--v2-text-base)]'
                    }`}
                  >
                    {message.body && (
                      <p className="whitespace-pre-wrap break-words">{message.body}</p>
                    )}
                    {message.attachment && <MessageAttachmentCard attachment={message.attachment} />}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-[var(--v2-text-muted)]">
                    <span className="font-medium">
                      {mine ? 'Anda' : message.sender === 'studio' ? 'Studio in.torma' : order.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <time
                      dateTime={message.created_at}
                      title={tanggalJam(message.created_at)}
                      className="cursor-help"
                    >
                      {relativeTimeLabel(message.created_at, liveNow)}
                    </time>
                    {mine && (
                      <span title={readAt ? 'Sudah dibaca' : 'Terkirim'} aria-label={readAt ? 'Sudah dibaca' : 'Terkirim'}>
                        {readAt ? (
                          <CheckCheck aria-hidden="true" className="size-3" />
                        ) : (
                          <Check aria-hidden="true" className="size-3" />
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        </div>

        {newBelow > 0 && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="detail-rise absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-[var(--v2-bg-button-contrast)] px-3 py-1.5 text-[11px] font-semibold text-[var(--v2-text-inverse)] shadow-[var(--v2-elevation-raised)] transition-colors hover:bg-[var(--v2-bg-accent-hover)] cursor-pointer"
          >
            <ArrowDown aria-hidden="true" className="size-3.5" />
            <span>{newBelow} pesan baru</span>
          </button>
        )}
      </div>

      <form ref={formRef} onSubmit={handleSubmit} className="space-y-3 border-t border-[var(--v2-border-base)] p-4">
        <div className="flex flex-wrap gap-1.5">
          {quickRepliesFor(viewer).map((template) => (
            <button
              key={template}
              type="button"
              onClick={() => useTemplate(template)}
              className="comfort-target before:-inset-y-[9px] rounded-full border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-2.5 py-1 text-[11px] text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)] cursor-pointer"
            >
              {template}
            </button>
          ))}
        </div>
        <Textarea
          ref={textareaRef}
          id={`order-message-${viewer}`}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value.slice(0, MESSAGE_BODY_MAX));
            if (error) setError('');
          }}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
              event.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
          maxLength={MESSAGE_BODY_MAX}
          rows={2}
          placeholder={viewer === 'studio' ? 'Tulis balasan untuk pelanggan…' : 'Tulis pesan untuk studio…'}
          aria-label="Tulis pesan"
          className="min-h-[84px]"
        />
        {(attaching || attachment) && (
          <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-3 py-1.5">
            {attaching ? (
              <Loader2 aria-hidden="true" className="size-3.5 shrink-0 animate-spin text-[var(--v2-text-muted)]" />
            ) : (
              <Paperclip aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-muted)]" />
            )}
            <span className="min-w-0 flex-1 truncate text-xs text-[var(--v2-text-muted)]">
              {attaching ? 'Mengunggah berkas…' : attachment?.name}
            </span>
            {!attaching && attachment && (
              <>
                <span className="shrink-0 font-mono text-[9px] text-[var(--v2-text-muted)]">
                  {formatFileSize(attachment.size)}
                </span>
                <button
                  type="button"
                  onClick={clearAttachment}
                  aria-label={`Buang lampiran ${attachment.name}`}
                  className="relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--v2-text-muted)] transition-colors before:absolute before:-inset-1 before:content-[''] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-xs text-[var(--v2-danger-fg)]">
            {error}
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <label htmlFor={attachInputId} className="sr-only">
              Lampirkan berkas
            </label>
            <input
              ref={fileInputRef}
              id={attachInputId}
              type="file"
              tabIndex={-1}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                void handleAttachFile(file);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={attaching || sending}
              aria-label="Lampirkan berkas"
              title="Lampirkan berkas (maks 200 MB)"
              className="relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--v2-border-base)] text-[var(--v2-text-muted)] transition-colors before:absolute before:-inset-1 before:content-[''] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              {attaching ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <Paperclip aria-hidden="true" className="size-4" />
              )}
            </button>
            <span className="truncate font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)]">
              {draft.length}/{MESSAGE_BODY_MAX} · Ctrl + Enter
            </span>
          </div>
          <Button
            type="submit"
            size="sm"
            loading={sending}
            disabled={(!attachment && draft.trim().length < 2) || attaching}
            className="min-h-11"
          >
            <Send aria-hidden="true" className="size-3.5" />
            <span>Kirim</span>
          </Button>
        </div>
      </form>
    </section>
  );
}
