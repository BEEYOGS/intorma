import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  BellOff,
  CalendarDays,
  Camera,
  Check,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleHelp,
  Columns3,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Headphones,
  Heart,
  History,
  ImageIcon,
  Info,
  Link2,
  Loader2,
  LogOut,
  MapPin,
  Maximize2,
  MessageCircle,
  MessageSquare,
  MessageSquareQuote,
  Mic,
  Minimize2,
  Minus,
  Paperclip,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Soundwave,
  Star,
  StatusRing,
  Sticker,
  StopCircle,
  Tag,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  VideoMsg,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from '../ui/d2-icons';
import { api } from '../../lib/api';
import { copyFailureMessage, copyText } from '../../lib/clipboard';
import { formatWaDisplay, normalizeWA } from '../../lib/format';
import { MESSAGE_BODY_MAX } from '../../lib/messages';
import { relativeTimeLabel } from '../../lib/live-time';
import { announceNotificationsChanged } from '../../lib/notifications';
import { AppLink } from '../../lib/router';
import type {
  ChatConversation,
  ChatMessage,
  ChatMessageAttachment,
  ChatSender,
  MessagingCapabilitiesResponse,
  WaContact,
  WaStatus,
} from '../../lib/types';
import {
  CHAT_ASSIGNEE_PRESETS,
  CHAT_FILTERS,
  CHAT_LIST_LABELS,
  CHAT_THEMES,
  avatarToneClass,
  buildChatExport,
  canEditMessage,
  chatExportFilename,
  chatLabelColorMeta,
  chatPrefsScope,
  conversationFilterCounts,
  conversationMediaPreview,
  conversationPreview,
  conversationSenderPrefix,
  conversationTimeLabel,
  dedupeEchoMessages,
  displayConversationName,
  extractLinkPreview,
  fileKindLabel,
  filterAndSortConversations,
  formatFileSize,
  findUnreadDivider,
  formatMediaCountSummary,
  formatPresenceStatus,
  formatReplyQuote,
  getBrowserStorage,
  groupMessagesByDay,
  groupTimelineAlbums,
  highlightSegments,
  initials,
  isConversationMuted,
  isConversationUnread,
  isConversationUnreplied,
  isPlaceholderName,
  isSoundStickerAttachment,
  isStickerAttachment,
  isViewOnceAttachment,
  loadChatDrafts,
  loadChatNotes,
  loadChatThemes,
  loadPinnedConversationIds,
  mergeMessages,
  messageClock,
  messageMatchesQuery,
  parseReplyQuote,
  parseViewOnceMarker,
  parseWaText,
  quoteSnippet,
  resolveChatTheme,
  resolveMessageReceipt,
  saveChatDrafts,
  saveChatNotes,
  saveChatThemes,
  savePinnedConversationIds,
  summarizeTrailingMedia,
  syncStatusLabel,
  togglePinnedId,
  waCountryHint,
  waMessageIdFromClientId,
  withChatDraft,
  type ChatDraftMap,
  type ChatFilter,
  type ChatMode,
  type ChatThemeId,
  type LinkPreviewMeta,
  type ParsedViewOnce,
  type PreviewMediaKind,
  type StorageLike,
  type UnreadDividerMarker,
} from '../../lib/chat-inbox';
import { unduhBlob } from '../../lib/sticker/zip';
import { ErrorState, LoadingSkeleton } from '../ui/EmptyState';
import { useToast } from '../ui/Toast';

type Mode = ChatMode;

interface ChatWorkspaceProps {
  mode: Mode;
  customerWa?: string;
  initialConversationId?: string;
  frameless?: boolean;
  className?: string;
}

/** Berkas yang sudah terunggah dan siap dilampirkan pada pesan berikutnya. */
interface PendingAttachment {
  code: string;
  name: string;
  mime: string;
  size: number;
  /** URL blob lokal untuk pratinjau optimistic. */
  previewUrl: string;
}

/** Pesan yang gagal terkirim; disimpan agar bisa dikirim ulang dengan id klien sama. */
interface OutboxItem {
  clientMessageId: string;
  conversationId: string;
  body: string;
  sender: ChatSender;
  senderName: string;
  createdAt: string;
  attachment: PendingAttachment | null;
  error: string;
}

interface ReplyTarget {
  messageId: string;
  author: string;
  text: string;
}

const MAX_FILE_BYTES = 200 * 1024 * 1024;
const DIRECT_WA_MEDIA_MAX_BYTES = Math.floor(3.2 * 1024 * 1024);
const POLL_INTERVAL_MS = 10_000;
const TEXTAREA_MAX_HEIGHT = 160;
const CHAT_EXPORT_PAGE_SIZE = 60;
const CHAT_EXPORT_MAX_PAGES = 40;

interface WaMediaDraft {
  file: File;
  base64: string;
  name: string;
  mime: string;
  size: number;
  previewUrl: string;
  caption: string;
  asSticker?: boolean;
}

interface StatusMediaDraft {
  file: File;
  base64: string;
  name: string;
  mime: string;
  kind: 'image' | 'video' | 'audio';
  previewUrl: string;
  caption: string;
}

const SNAP_BG_PRESETS = [
  '#111b21',
  '#065f46',
  '#1e3a8a',
  '#7f1d1d',
  '#78350f',
  '#4c1d95',
] as const;

function fullAvatarUrl(url?: string): string {
  if (!url) return '';
  return url.includes('full=') ? url : `${url}${url.includes('?') ? '&' : '?'}full=1`;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function waveformBarsForSeed(seed: string, count = 24): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    h = Math.imul(h ^ (i + 17), 1664525) + 1013904223;
    const norm = ((h >>> 0) % 100) / 100;
    bars.push(24 + Math.round(norm * 68));
  }
  return bars;
}

function pickSupportedMime(candidates: string[]): string {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function WaAudioPlayer({
  url,
  seed,
  label,
  size,
  onError,
}: {
  url: string;
  seed: string;
  label?: string;
  size?: number;
  onError?: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);
  const bars = useMemo(() => waveformBarsForSeed(seed, 24), [seed]);
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.playbackRate = rate;
      void el.play().catch(() => setPlaying(false));
    } else {
      el.pause();
    }
  };

  const cycleRate = () => {
    const next: 1 | 1.5 | 2 = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  return (
    <div
      onClick={(event) => event.stopPropagation()}
      className="mb-1 flex min-w-[232px] max-w-[300px] items-center gap-2.5 rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)]/85 px-2.5 py-2"
    >
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(event) => {
          const d = event.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onError={onError}
        className="hidden"
      />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Jeda pesan suara' : 'Putar pesan suara'}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--v2-success-fg)] text-[#080808] transition-transform hover:scale-105"
      >
        {playing ? (
          <Pause aria-hidden="true" className="size-4" />
        ) : (
          <Play aria-hidden="true" className="size-4 translate-x-[1px]" />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div
          role="slider"
          aria-label={label || 'Posisi audio'}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onClick={(event) => {
            const el = audioRef.current;
            if (!el || !duration) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
            el.currentTime = ratio * duration;
            setCurrentTime(el.currentTime);
          }}
          className="flex h-7 cursor-pointer items-center gap-[2px] rounded-[4px] focus-visible:outline-2 focus-visible:outline-[var(--v2-border-focus)]"
        >
          {bars.map((pct, i) => {
            const filled = (i + 0.5) / bars.length <= progress;
            return (
              <span
                key={i}
                style={{ height: `${pct}%` }}
                className={`w-[3px] flex-1 rounded-full transition-colors ${
                  filled ? 'bg-[var(--v2-success-fg)]' : 'bg-[var(--v2-text-faint)]/45'
                }`}
              />
            );
          })}
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2 font-mono text-[9.5px] tabular-nums text-[var(--v2-text-faint)]">
          <span>{formatDuration(playing || currentTime > 0 ? currentTime : duration)}</span>
          <span className="truncate">{size && size > 0 ? formatFileSize(size) : 'Voice note'}</span>
        </div>
      </div>
      <button
        type="button"
        onClick={cycleRate}
        aria-label={`Kecepatan putar ${rate}x`}
        className="shrink-0 rounded-full border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--v2-text-base)] hover:bg-[var(--v2-bg-layer-03)]"
      >
        {rate}x
      </button>
    </div>
  );
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Gagal membaca berkas.'));
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
    reader.readAsDataURL(file);
  });
}

const QUICK_REPLIES: Record<Mode, string[]> = {
  customer: [
    'Halo, mau tanya estimasi harga cetak.',
    'Boleh cek progres pesanan saya?',
    'Saya mau minta revisi desain.',
    'Kapan pesanan bisa diambil?',
  ],
  admin: [
    'Halo, pesanan sudah kami terima dan masuk antrean.',
    'Desain sudah siap, mohon dicek & dikonfirmasi ya.',
    'Pesanan sedang dalam proses cetak.',
    'Pesanan sudah selesai dan siap diambil.',
  ],
};

const EMOJI_SET = [
  '😀', '😁', '😂', '🙂', '😊', '😉', '😍', '🤝',
  '👍', '🙏', '👌', '👏', '🙌', '💪', '✌️', '👋',
  '🎉', '✨', '🔥', '❤️', '💯', '✅', '📌', '📎',
  '📦', '🚚', '🖨️', '🎨', '📐', '📝', '🧾', '💰',
  '⏰', '☕', '📞', '📱', '🔗', '💡', '😅', '🤔',
];

const WA_QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

function PinGlyph({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 1 1 0 0 0 0-2H8a1 1 0 0 0 0 2 1 1 0 0 1 1 1z" />
    </svg>
  );
}

function ReplyGlyph({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M9 17 4 12l5-5" />
      <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
    </svg>
  );
}

function ForwardGlyph({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m15 17 5-5-5-5" />
      <path d="M4 18v-2a4 4 0 0 1 4-4h12" />
    </svg>
  );
}

function WaAvatar({
  name,
  src,
  sizeClass = 'size-10',
  textClass = 'text-[11px]',
  highlighted = false,
}: {
  name: string;
  src?: string;
  sizeClass?: string;
  textClass?: string;
  highlighted?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  const showImage = Boolean(src) && !broken;
  return (
    <span
      aria-hidden="true"
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full border-[0.5px] font-mono font-semibold ${sizeClass} ${textClass} ${
        showImage
          ? 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)]'
          : highlighted
            ? `${avatarToneClass(name)} ring-1 ring-white/15`
            : avatarToneClass(name)
      }`}
    >
      {showImage ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setBroken(true)}
          className="size-full object-cover"
        />
      ) : (
        initials(name)
      )}
    </span>
  );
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

/**
 * Komponen Stiker & Stiker Suara ala WhatsApp Web:
 * - Tanpa bingkai bubble berat & tanpa zoom foto raksasa (maks ~180px).
 * - Stiker suara **senyap (muted) secara bawaan**; klik untuk memutar hingga 3x putaran.
 * - Untuk stiker masuk dari GoWA tanpa audio lokal, klik akan mengecek `&part=audio`
 *   secara malas (lazy) tanpa menambah latensi render awal.
 */
function WaStickerCard({
  attachment,
  onOpenPreview,
  onInfoToast,
}: {
  attachment: ChatMessageAttachment;
  onOpenPreview?: () => void;
  onInfoToast?: (message: string) => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const loopRef = useRef(0);
  const [previewBroken, setPreviewBroken] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loopNum, setLoopNum] = useState(1);
  const [probing, setProbing] = useState(false);
  const [probedNoAudio, setProbedNoAudio] = useState(false);
  const [soundConfirmedNoAudio, setSoundConfirmedNoAudio] = useState(false);
  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);

  useEffect(() => {
    setPreviewBroken(false);
    setPlaying(false);
    setLoopNum(1);
    setProbedNoAudio(false);
    setSoundConfirmedNoAudio(false);
    loopRef.current = 0;
  }, [attachment.url, attachment.sticker_audio_url]);

  useEffect(() => {
    return () => {
      if (localAudioUrl) URL.revokeObjectURL(localAudioUrl);
    };
  }, [localAudioUrl]);

  const effectiveAudioUrl = attachment.sticker_audio_url || localAudioUrl || '';
  const hasSoundBadge =
    Boolean(effectiveAudioUrl) ||
    isSoundStickerAttachment(attachment) ||
    soundConfirmedNoAudio;

  const stopPlayback = () => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    loopRef.current = 0;
    setLoopNum(1);
    setPlaying(false);
  };

  const playUrl = (urlToPlay: string) => {
    const el = audioRef.current;
    if (!el) return;
    if (el.src !== urlToPlay) {
      el.src = urlToPlay;
    }
    el.currentTime = 0;
    loopRef.current = 1;
    setLoopNum(1);
    void el.play().then(() => setPlaying(true)).catch(() => {
      setPlaying(false);
      onInfoToast?.('Browser memblokir pemutaran audio stiker. Coba klik lagi.');
    });
  };

  const handleStickerClick = async (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (playing) {
      stopPlayback();
      return;
    }
    if (effectiveAudioUrl) {
      playUrl(effectiveAudioUrl);
      return;
    }
    if (soundConfirmedNoAudio) {
      onInfoToast?.(
        'Ini stiker suara WhatsApp — gateway GoWA v10 belum menyediakan jalur unduh audio terpisah untuk stiker suara.',
      );
      return;
    }
    if (
      !probedNoAudio &&
      !probing &&
      attachment.url &&
      attachment.code.toLowerCase().startsWith('wamedia-')
    ) {
      setProbing(true);
      try {
        const sep = attachment.url.includes('?') ? '&' : '?';
        const res = await fetch(`${attachment.url}${sep}part=audio`, {
          credentials: 'same-origin',
        });
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && ct.startsWith('audio/')) {
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          setLocalAudioUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return objUrl;
          });
          setProbing(false);
          playUrl(objUrl);
          return;
        }
        const flaggedSound = res.headers.get('x-wa-sticker-sound') === '1';
        setProbedNoAudio(true);
        setProbing(false);
        if (flaggedSound || isSoundStickerAttachment(attachment)) {
          setSoundConfirmedNoAudio(true);
          onInfoToast?.(
            'Ini stiker suara WhatsApp — gateway GoWA v10 belum menyediakan jalur unduh audio terpisah untuk stiker suara.',
          );
          return;
        }
      } catch {
        setProbedNoAudio(true);
        setProbing(false);
      }
    }
    onOpenPreview?.();
  };

  if (previewBroken || !attachment.url) {
    return (
      <div className="inline-flex items-center gap-2 rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 py-2 text-[11px] text-[var(--v2-text-faint)]">
        <Sticker aria-hidden="true" className="size-4" />
        <span>Stiker belum tersedia</span>
      </div>
    );
  }

  return (
    <div className="relative inline-block">
      <audio
        ref={audioRef}
        src={effectiveAudioUrl || undefined}
        preload="none"
        onPause={() => setPlaying(false)}
        onEnded={() => {
          if (loopRef.current < 3) {
            loopRef.current += 1;
            setLoopNum(loopRef.current);
            const el = audioRef.current;
            if (el) {
              el.currentTime = 0;
              void el.play().catch(() => setPlaying(false));
              return;
            }
          }
          loopRef.current = 0;
          setLoopNum(1);
          setPlaying(false);
        }}
        className="hidden"
      />
      <button
        type="button"
        onClick={(event) => void handleStickerClick(event)}
        title={
          playing
            ? 'Klik untuk hentikan suara stiker'
            : effectiveAudioUrl
              ? 'Klik untuk putar suara stiker'
              : soundConfirmedNoAudio
                ? 'Stiker suara WhatsApp (audio belum diekspos GoWA v10)'
                : 'Klik untuk putar suara / lihat stiker'
        }
        aria-label={
          playing
            ? 'Hentikan suara stiker'
            : effectiveAudioUrl
              ? 'Putar suara stiker'
              : 'Lihat stiker'
        }
        className={`relative block overflow-hidden rounded-[8px] transition-transform focus-visible:outline-2 focus-visible:outline-[var(--v2-border-focus)] ${
          playing
            ? 'ring-2 ring-[var(--v2-success-fg)]/80 scale-[1.015]'
            : 'hover:scale-[1.02]'
        }`}
      >
        <img
          src={attachment.url}
          alt={attachment.name || 'Stiker WhatsApp'}
          loading="lazy"
          onError={() => setPreviewBroken(true)}
          className="block max-h-[176px] w-auto max-w-[176px] select-none object-contain [filter:drop-shadow(0_2px_10px_rgba(0,0,0,0.35))] sm:max-h-[188px] sm:max-w-[188px]"
        />
        {(hasSoundBadge || probing) && (
          <span
            className={`absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium backdrop-blur-xs transition-colors ${
              playing
                ? 'bg-[var(--v2-success-fg)] text-[#080808]'
                : soundConfirmedNoAudio
                  ? 'bg-black/75 text-[var(--v2-warning-fg)]'
                  : 'bg-black/70 text-white'
            }`}
          >
            {probing ? (
              <Loader2 aria-hidden="true" className="size-3 animate-spin" />
            ) : playing ? (
              <>
                <Soundwave aria-hidden="true" className="size-3.5 animate-pulse" />
                <span className="font-mono text-[9.5px] leading-none">{loopNum}/3</span>
              </>
            ) : effectiveAudioUrl ? (
              <>
                <VolumeX aria-hidden="true" className="size-3.5" />
                <span className="leading-none">Suara</span>
              </>
            ) : (
              <>
                <Volume2 aria-hidden="true" className="size-3.5 opacity-85" />
                <span className="leading-none">Stiker suara</span>
              </>
            )}
          </span>
        )}
      </button>
    </div>
  );
}

/** Kartu lampiran pada bubble pesan: stiker, gambar, video, audio/voice note, atau dokumen. */
type MessageAttachmentCardProps = {
  attachment: ChatMessageAttachment;
  onOpenLightbox?: () => void;
  onOpenStickerPreview?: () => void;
  onInfoToast?: (message: string) => void;
};

function MessageAttachmentCard({ attachment, onOpenLightbox, onOpenStickerPreview, onInfoToast }: MessageAttachmentCardProps) {
  const [previewBroken, setPreviewBroken] = useState(false);
  useEffect(() => setPreviewBroken(false), [attachment.url]);
  const mime = String(attachment.mime || '').toLowerCase();
  const isSticker = Boolean(attachment.url) && isStickerAttachment(attachment);
  const isImage = Boolean(attachment.url) && !isSticker && mime.startsWith('image/');
  const isVideo = Boolean(attachment.url) && mime.startsWith('video/');
  const isAudio = Boolean(attachment.url) && mime.startsWith('audio/');

  if (isSticker) {
    return (
      <WaStickerCard
        attachment={attachment}
        onOpenPreview={onOpenStickerPreview}
        onInfoToast={onInfoToast}
      />
    );
  }

  if (isImage && !previewBroken) {
    return (
      <div className="mb-1 first:mt-0">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            if (onOpenLightbox) onOpenLightbox();
          }}
          className="group/media relative block overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] focus-visible:outline-2 focus-visible:outline-[var(--v2-border-focus)]"
          title="Klik untuk memperbesar"
        >
          <img
            src={attachment.url}
            alt={attachment.name || 'Gambar WhatsApp'}
            loading="lazy"
            onError={() => setPreviewBroken(true)}
            className="max-h-72 w-auto max-w-[260px] object-cover transition-transform duration-150 group-hover/media:scale-[1.015] sm:max-w-[300px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-black/55 text-white opacity-0 transition-opacity group-hover/media:opacity-100"
          >
            <ZoomIn className="size-3.5" />
          </span>
        </button>
      </div>
    );
  }

  if (isVideo && !previewBroken) {
    return (
      <div className="relative mb-1 max-w-[280px] overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-black sm:max-w-[320px]">
        <video
          src={attachment.url}
          controls
          preload="metadata"
          playsInline
          onError={() => setPreviewBroken(true)}
          onClick={(event) => event.stopPropagation()}
          className="max-h-72 w-full object-contain"
        />
        {onOpenLightbox && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpenLightbox();
            }}
            aria-label="Perbesar video"
            title="Buka di layar penuh"
            className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-black/65 text-white backdrop-blur-xs hover:bg-black/85"
          >
            <ZoomIn aria-hidden="true" className="size-3.5" />
          </button>
        )}
      </div>
    );
  }

  if (isAudio && attachment.url && !previewBroken) {
    return (
      <WaAudioPlayer
        url={attachment.url}
        seed={`${attachment.code || ''}-${attachment.name || ''}`}
        label={attachment.name || 'Pesan suara'}
        size={attachment.size}
        onError={() => setPreviewBroken(true)}
      />
    );
  }

  return (
    <div className="mb-1 first:mt-0">
      {(isImage || isVideo || isAudio) && previewBroken && (
        <p className="mb-1 text-[11px] text-[var(--v2-text-faint)]">
          Pratinjau tidak tersedia — buka atau unduh berkasnya.
        </p>
      )}
      <a
        href={attachment.url || undefined}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => event.stopPropagation()}
        className="relative inline-flex min-h-11 max-w-full items-center gap-2.5 rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)]/80 px-3 py-1.5 text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-03)]"
        title={`Unduh ${attachment.name}`}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-[8px] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]">
          <FileText aria-hidden="true" className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block max-w-44 truncate text-[12px] font-medium">
            {attachment.name || 'Dokumen'}
          </span>
          <span className="block font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
            {fileKindLabel(attachment.mime)}
            {attachment.size > 0 ? ` · ${formatFileSize(attachment.size)}` : ''}
          </span>
        </span>
        <Download aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-muted)]" />
      </a>
    </div>
  );
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const segments = highlightSegments(text, query);
  return (
    <>
      {segments.map((segment, index) =>
        segment.match ? (
          <mark
            key={index}
            className="rounded-[2px] bg-[var(--v2-warning-bg)] px-0.5 text-[var(--v2-text-base)]"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}

/**
 * Render teks pesan dengan format WhatsApp (`*tebal*`, `_miring_`,
 * `~coret~`, ```mono```) dan tautan http/https, tetap aman karena semua
 * segmen dirender sebagai node teks React (tanpa HTML mentah).
 */
function FormattedText({ text, query }: { text: string; query: string }) {
  const segments = parseWaText(text);
  const searching = Boolean(query.trim());
  return (
    <>
      {segments.map((segment, index) => {
        const inner = searching ? (
          highlightSegments(segment.text, query).map((part, partIndex) =>
            part.match ? (
              <mark
                key={partIndex}
                className="rounded-[2px] bg-[var(--v2-warning-bg)] px-0.5 text-[var(--v2-text-base)]"
              >
                {part.text}
              </mark>
            ) : (
              <Fragment key={partIndex}>{part.text}</Fragment>
            ),
          )
        ) : (
          segment.text
        );
        let node = <>{inner}</>;
        if (segment.mono) {
          node = (
            <code className="rounded-[3px] bg-[var(--v2-bg-layer-03)] px-1 py-0.5 font-mono text-[0.92em]">
              {node}
            </code>
          );
        }
        if (segment.strike) node = <s>{node}</s>;
        if (segment.italic) node = <em>{node}</em>;
        if (segment.bold) node = <strong className="font-semibold">{node}</strong>;
        if (segment.href) {
          node = (
            <a
              href={segment.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => event.stopPropagation()}
              className="break-all text-[var(--v2-text-accent)] underline decoration-[var(--v2-text-accent)]/50 underline-offset-2 hover:decoration-current"
            >
              {node}
            </a>
          );
        }
        return <Fragment key={index}>{node}</Fragment>;
      })}
    </>
  );
}

function shortenQuickReply(template: string): string {
  return template.length > 28 ? `${template.slice(0, 27)}…` : template;
}

/** Ikon lingkaran putus-putus dengan angka 1 khas media sekali lihat WhatsApp. */
function ViewOnceGlyph({ className = 'size-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12 3a9 9 0 0 1 9 9"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M20.2 15.6A9 9 0 0 1 12 21M8.4 20.2a9 9 0 0 1-5-6.2M3.3 10.2A9 9 0 0 1 8.5 3.7"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeDasharray="2.5 3.2"
      />
      <path
        d="M10.8 9.2 12.6 8v8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ViewOnceMessageCard({
  info,
  hasUrl,
  opened,
  mediaUnavailable,
  onOpen,
}: {
  info: ParsedViewOnce;
  hasUrl: boolean;
  opened: boolean;
  mediaUnavailable: boolean;
  onOpen: () => void;
}) {
  if (hasUrl && !opened && !mediaUnavailable) {
    return (
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onOpen();
        }}
        className="mb-1 flex min-h-11 w-full min-w-[210px] items-center gap-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] px-3 py-2 text-left transition-colors hover:bg-[var(--v2-bg-layer-03)] focus-visible:outline-2 focus-visible:outline-[var(--v2-border-focus)]"
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--v2-info-bg)] text-[var(--v2-text-accent)]">
          <ViewOnceGlyph className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] font-medium text-[var(--v2-text-base)]">
            {info.label}
          </span>
          <span className="block text-[10.5px] text-[var(--v2-text-muted)]">
            Ketuk untuk membuka sekali
          </span>
        </span>
      </button>
    );
  }
  return (
    <div className="mb-1 flex min-w-[210px] items-start gap-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)]/65 px-3 py-2 text-left">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-faint)]">
        <ViewOnceGlyph className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] font-medium text-[var(--v2-text-muted)]">
          {opened ? `${info.label} · Dibuka` : info.label}
        </span>
        <span className="mt-0.5 block text-[10.5px] leading-snug text-[var(--v2-text-faint)]">
          {opened
            ? 'Sudah dibuka pada sesi ini.'
            : mediaUnavailable
              ? 'WhatsApp membatasi unduhan media ini di perangkat tertaut. Buka dari HP WhatsApp utama.'
              : 'Provider tidak menyertakan berkas media ini. Pesan tetap dicatat — buka dari HP WhatsApp utama.'}
        </span>
      </span>
    </div>
  );
}

function PreviewMediaIcon({ kind }: { kind: PreviewMediaKind }) {
  if (kind === 'view_once') {
    return <ViewOnceGlyph className="size-3.5 shrink-0 text-[var(--v2-text-accent)]" />;
  }
  if (kind === 'photo' || kind === 'album') {
    return <ImageIcon aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-faint)]" />;
  }
  if (kind === 'video') {
    return <VideoMsg aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-faint)]" />;
  }
  if (kind === 'audio') {
    return <Mic aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-faint)]" />;
  }
  if (kind === 'sticker') {
    return <Sticker aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-faint)]" />;
  }
  if (kind === 'doc') {
    return <FileText aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-faint)]" />;
  }
  return null;
}

function LinkPreviewCard({
  preview,
  own,
  ownClass,
}: {
  preview: LinkPreviewMeta;
  own: boolean;
  ownClass?: string;
}) {
  return (
    <a
      href={preview.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      className={`mb-2 flex items-start gap-2.5 overflow-hidden rounded-[6px] border-[0.5px] p-2 transition-colors ${
        own
          ? ownClass || 'border-[var(--v2-info-border)]/45 bg-[#0b101d] hover:border-[var(--v2-border-focus)]/60'
          : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] hover:border-[var(--v2-border-strong)]'
      }`}
    >
      <span
        aria-hidden="true"
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] font-mono text-[11px] font-semibold tracking-wider text-[var(--v2-text-accent)]"
      >
        {preview.badge}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-semibold leading-snug text-[var(--v2-text-base)]">
          {preview.title}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-[var(--v2-text-muted)]">
          {preview.description}
        </span>
        <span className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-[var(--v2-text-faint)]">
          <ExternalLink aria-hidden="true" className="size-2.5" />
          <span className="truncate">{preview.hostname}</span>
        </span>
      </span>
    </a>
  );
}

function formatDateLong(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function ChatWorkspace({
  mode,
  customerWa,
  initialConversationId,
  frameless = false,
  className = '',
}: ChatWorkspaceProps) {
  const { showToast } = useToast();
  const authWa = mode === 'customer' ? customerWa : undefined;
  const senderRole: ChatSender = mode === 'admin' ? 'studio' : 'customer';
  const [storage] = useState<StorageLike | null>(() => getBrowserStorage());
  const scope = useMemo(() => chatPrefsScope(mode, customerWa), [mode, customerWa]);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() =>
    loadPinnedConversationIds(storage, scope),
  );
  const [themesByConv, setThemesByConv] = useState<Record<string, ChatThemeId>>(() =>
    loadChatThemes(storage, scope),
  );
  const [notesByConv, setNotesByConv] = useState<Record<string, string>>(() =>
    loadChatNotes(storage, scope),
  );
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [labelPickerOpen, setLabelPickerOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const [draftNote, setDraftNote] = useState('');
  const [drafts, setDrafts] = useState<ChatDraftMap>(() => loadChatDrafts(storage, scope));
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const [conversations, setConversations] = useState<ChatConversation[]>(() => {
    try {
      const raw = window.sessionStorage.getItem(`intorma.chat.cache.v1:${scope}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as ChatConversation[]) : [];
    } catch {
      return [];
    }
  });
  const conversationsRef = useRef<ChatConversation[]>(conversations);
  conversationsRef.current = conversations;
  const [activeId, setActiveId] = useState<string | null>(initialConversationId ?? null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [viewerName, setViewerName] = useState(mode === 'admin' ? 'Studio' : 'Anda');
  const [loadingList, setLoadingList] = useState(() => conversations.length === 0);
  const [loadingThread, setLoadingThread] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [listError, setListError] = useState('');
  const [threadError, setThreadError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [composer, setComposer] = useState(() =>
    initialConversationId ? drafts[initialConversationId]?.body ?? '' : '',
  );
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [attachingName, setAttachingName] = useState('');
  const [attachingTargetId, setAttachingTargetId] = useState<string | null>(null);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [retryingIds, setRetryingIds] = useState<string[]>([]);
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [threadSearchOpen, setThreadSearchOpen] = useState(false);
  const [threadQuery, setThreadQuery] = useState('');
  const [threadMatchIndex, setThreadMatchIndex] = useState(0);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [unseenCount, setUnseenCount] = useState(0);
  const [unreadDivider, setUnreadDivider] = useState<
    (UnreadDividerMarker & { conversationId: string }) | null
  >(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncFailed, setSyncFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'contacts' | 'status' | 'media'>('chats');
  const [assignedOnly, setAssignedOnly] = useState(false);
  const [labelFilter, setLabelFilter] = useState('');
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [quickAssistantOpen, setQuickAssistantOpen] = useState(false);
  const [waContacts, setWaContacts] = useState<WaContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [syncingWa, setSyncingWa] = useState(false);
  const [syncingThreadWa, setSyncingThreadWa] = useState(false);
  const [capabilities, setCapabilities] = useState<MessagingCapabilitiesResponse | null>(null);
  const [exportingChat, setExportingChat] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [reactionsByMessageId, setReactionsByMessageId] = useState<Record<string, string>>({});
  const [menuMessageId, setMenuMessageId] = useState<string | null>(null);
  const [menuEmojiExpanded, setMenuEmojiExpanded] = useState(false);
  const [infoMessage, setInfoMessage] = useState<ChatMessage | null>(null);
  const [forwardMessage, setForwardMessage] = useState<ChatMessage | null>(null);
  const [forwardingToId, setForwardingToId] = useState<string | null>(null);
  const [forwardQuery, setForwardQuery] = useState('');
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [editBody, setEditBody] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deletingIds, setDeletingIds] = useState<string[]>([]);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [waMediaDraft, setWaMediaDraft] = useState<WaMediaDraft | null>(null);
  const [sendingWaMedia, setSendingWaMedia] = useState(false);
  const [stickerAudioDraft, setStickerAudioDraft] = useState<{
    base64: string;
    mime: string;
    name: string;
    size: number;
    durationSec: number;
    previewUrl: string;
  } | null>(null);
  const [sendStickerAudioToWa, setSendStickerAudioToWa] = useState(true);
  const [stickerRecActive, setStickerRecActive] = useState(false);
  const [stickerRecSec, setStickerRecSec] = useState(0);
  const stickerAudioInputRef = useRef<HTMLInputElement>(null);
  const stickerRecRef = useRef<MediaRecorder | null>(null);
  const stickerRecStreamRef = useRef<MediaStream | null>(null);
  const stickerRecChunksRef = useRef<Blob[]>([]);
  const stickerRecTimerRef = useRef<number | null>(null);
  const [stickerPreviewMessage, setStickerPreviewMessage] = useState<ChatMessage | null>(null);
  const [viewOnceModal, setViewOnceModal] = useState<{
    message: ChatMessage;
    info: ParsedViewOnce;
  } | null>(null);
  const [viewOnceFailedIds, setViewOnceFailedIds] = useState<string[]>([]);
  const [openedViewOnceIds, setOpenedViewOnceIds] = useState<string[]>(() => {
    try {
      const raw = window.sessionStorage.getItem('intorma-view-once-opened');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const markViewOnceOpened = useCallback((id: string) => {
    setOpenedViewOnceIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev.slice(-199), id];
      try {
        window.sessionStorage.setItem('intorma-view-once-opened', JSON.stringify(next));
      } catch {
        // abaikan jika sessionStorage penuh/diblokir
      }
      return next;
    });
  }, []);
  const markViewOnceUnavailable = useCallback((id: string) => {
    setViewOnceFailedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setViewOnceModal((current) => (current?.message.id === id ? null : current));
  }, []);
  const [lightboxMessageId, setLightboxMessageId] = useState<string | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState(1);
  const [detailsTab, setDetailsTab] = useState<'info' | 'media' | 'docs' | 'links' | 'starred'>('info');
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [contactPickQuery, setContactPickQuery] = useState('');
  const [sendingRich, setSendingRich] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollMaxAnswer, setPollMaxAnswer] = useState(1);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'normal' | 'maximized' | 'minimized'>('normal');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState<{
    name: string;
    wa: string;
    avatarUrl?: string;
    conversationId?: string;
  } | null>(null);
  const [profilePhotoZoom, setProfilePhotoZoom] = useState(1);
  const [profilePhotoFailed, setProfilePhotoFailed] = useState(false);
  const [waStatuses, setWaStatuses] = useState<WaStatus[]>([]);
  const [loadingStatuses, setLoadingStatuses] = useState(false);
  const [statusViewer, setStatusViewer] = useState<{
    items: WaStatus[];
    index: number;
    paused: boolean;
    showViewers: boolean;
  } | null>(null);
  const [statusProgress, setStatusProgress] = useState(0);
  const [statusReplyDraft, setStatusReplyDraft] = useState('');
  const [sendingStatusReply, setSendingStatusReply] = useState(false);
  const [createStatusOpen, setCreateStatusOpen] = useState(false);
  const [createStatusTab, setCreateStatusTab] = useState<'text' | 'media'>('text');
  const [statusText, setStatusText] = useState('');
  const [statusBg, setStatusBg] = useState<string>(SNAP_BG_PRESETS[0]);
  const [statusMediaDraft, setStatusMediaDraft] = useState<StatusMediaDraft | null>(null);
  const [publishingStatus, setPublishingStatus] = useState(false);
  const [deletingStatusId, setDeletingStatusId] = useState<string | null>(null);
  const statusFileInputRef = useRef<HTMLInputElement>(null);
  const statusLoadedAtRef = useRef(0);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'recording' | 'paused' | 'preview'>('idle');
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceLevels, setVoiceLevels] = useState<number[]>(() => Array(16).fill(18));
  const [voicePreviewUrl, setVoicePreviewUrl] = useState('');
  const [sendingVoice, setSendingVoice] = useState(false);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceCtxRef = useRef<AudioContext | null>(null);
  const voiceRafRef = useRef<number | null>(null);
  const voiceMimeRef = useRef('audio/webm');
  const voiceBlobRef = useRef<Blob | null>(null);
  const voiceFinishModeRef = useRef<'preview' | 'send' | 'discard'>('preview');

  const [videoNoteOpen, setVideoNoteOpen] = useState(false);
  const [videoNoteStatus, setVideoNoteStatus] = useState<'idle' | 'recording' | 'preview'>('idle');
  const [videoNoteSeconds, setVideoNoteSeconds] = useState(0);
  const [videoNotePreviewUrl, setVideoNotePreviewUrl] = useState('');
  const [videoNoteError, setVideoNoteError] = useState('');
  const [sendingVideoNote, setSendingVideoNote] = useState(false);
  const videoNoteLiveRef = useRef<HTMLVideoElement>(null);
  const videoNoteRecorderRef = useRef<MediaRecorder | null>(null);
  const videoNoteStreamRef = useRef<MediaStream | null>(null);
  const videoNoteChunksRef = useRef<Blob[]>([]);
  const videoNoteTimerRef = useRef<number | null>(null);
  const videoNoteMimeRef = useRef('video/webm');
  const videoNoteBlobRef = useRef<Blob | null>(null);

  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [locLat, setLocLat] = useState('');
  const [locLng, setLocLng] = useState('');
  const [locName, setLocName] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [locBusy, setLocBusy] = useState(false);

  const [chatMenuId, setChatMenuId] = useState<string | null>(null);
  const [chatMenuSub, setChatMenuSub] = useState<'none' | 'mute' | 'assign' | 'label'>('none');
  const [customAssignee, setCustomAssignee] = useState('');
  const [confirmChatAction, setConfirmChatAction] = useState<{
    kind: 'clear' | 'delete';
    conversation: ChatConversation;
  } | null>(null);
  const [runningChatAction, setRunningChatAction] = useState(false);
  const chatMenuWrapRef = useRef<HTMLDivElement>(null);
  const knownLastMsgRef = useRef<Map<string, string>>(new Map());
  const firstConvLoadRef = useRef(true);
  const mediaFileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const stickerFileInputRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const attachMenuWrapRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef(0);
  const autoSyncedRef = useRef(false);
  const contactsLoadedAtRef = useRef(0);
  const loadingContactsRef = useRef(false);
  const [actionMessageId, setActionMessageId] = useState<string | null>(null);
  const [newWa, setNewWa] = useState('');
  const [opening, setOpening] = useState(false);
  const [newError, setNewError] = useState('');
  const [mobileThread, setMobileThread] = useState(Boolean(initialConversationId));
  const [shortcutHint] = useState(() =>
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/i.test(`${navigator.platform} ${navigator.userAgent}`)
      ? '⌘K'
      : 'Ctrl K',
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const listSearchRef = useRef<HTMLInputElement>(null);
  const threadSearchRef = useRef<HTMLInputElement>(null);
  const emojiWrapRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const activeIdRef = useRef<string | null>(activeId);
  const loadedRef = useRef(false);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const composerRef = useRef(composer);
  const attachmentRef = useRef<PendingAttachment | null>(attachment);
  const outboxRef = useRef<OutboxItem[]>(outbox);
  const loadingOlderRef = useRef(false);
  const openSeqRef = useRef(0);

  activeIdRef.current = activeId;
  messagesRef.current = messages;
  composerRef.current = composer;
  attachmentRef.current = attachment;
  outboxRef.current = outbox;

  const activeConversation =
    conversations.find((conversation) => conversation.id === activeId) ?? null;
  const activeConversationRef = useRef<ChatConversation | null>(activeConversation);
  activeConversationRef.current = activeConversation;
  const activeTheme = useMemo(
    () => resolveChatTheme(activeId ? themesByConv[activeId] : undefined),
    [activeId, themesByConv],
  );
  const activeNote = activeId ? notesByConv[activeId] ?? '' : '';

  const setConversationTheme = (conversationId: string, themeId: ChatThemeId) => {
    setThemesByConv((prev) => {
      const next = { ...prev, [conversationId]: themeId };
      saveChatThemes(getBrowserStorage(), scope, next);
      return next;
    });
    showToast(`Tema obrolan diubah ke ${resolveChatTheme(themeId).label}.`, 'success');
  };

  const saveConversationNote = (conversationId: string, value: string) => {
    const trimmed = value.trim().slice(0, 600);
    setNotesByConv((prev) => {
      const next = { ...prev };
      if (trimmed) next[conversationId] = trimmed;
      else delete next[conversationId];
      saveChatNotes(getBrowserStorage(), scope, next);
      return next;
    });
    setEditingNote(false);
    showToast(trimmed ? 'Catatan pelanggan disimpan di browser ini.' : 'Catatan dihapus.', 'success');
  };

  useEffect(() => {
    if (mode !== 'admin' || !detailsOpen || capabilities) return;
    let cancelled = false;
    void api
      .chatCapabilities()
      .then((report) => {
        if (!cancelled) setCapabilities(report);
      })
      .catch(() => {
        // Opsional: biarkan panel detail tetap berfungsi bila endpoint gagal.
      });
    return () => {
      cancelled = true;
    };
  }, [mode, detailsOpen, capabilities]);

  const availableLabels = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of conversations) {
      if (c.archived) continue;
      const lbl = String(c.list_label ?? '').trim();
      if (!lbl) continue;
      map.set(lbl, (map.get(lbl) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [conversations]);

  const assignedCount = useMemo(
    () => conversations.filter((c) => !c.archived && Boolean(c.assigned_to?.trim())).length,
    [conversations],
  );

  const visibleConversations = useMemo(() => {
    const base = filterAndSortConversations(conversations, { query, filter, pinnedIds });
    return base.filter((c) => {
      if (pinnedOnly && !pinnedSet.has(c.id)) return false;
      if (assignedOnly && !c.assigned_to?.trim()) return false;
      if (labelFilter && (c.list_label ?? '').trim() !== labelFilter) return false;
      return true;
    });
  }, [conversations, query, filter, pinnedIds, pinnedOnly, pinnedSet, assignedOnly, labelFilter]);
  const visibleWaContacts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    if (!q) return waContacts;
    return waContacts.filter((contact) => {
      const display = contact.display_name.toLowerCase();
      const full = contact.full_name.toLowerCase();
      const push = contact.push_name.toLowerCase();
      const biz = contact.business_name.toLowerCase();
      const formatted = formatWaDisplay(contact.wa).toLowerCase();
      return (
        display.includes(q) ||
        full.includes(q) ||
        push.includes(q) ||
        biz.includes(q) ||
        formatted.includes(q) ||
        (digits.length >= 2 && contact.wa.includes(digits))
      );
    });
  }, [waContacts, query]);
  const filterCounts = useMemo(() => conversationFilterCounts(conversations), [conversations]);
  const activeOutbox = useMemo(
    () => outbox.filter((item) => item.conversationId === activeId),
    [outbox, activeId],
  );
  const outboxByMessageId = useMemo(() => {
    const map = new Map<string, OutboxItem>();
    for (const item of activeOutbox) map.set(`local-${item.clientMessageId}`, item);
    return map;
  }, [activeOutbox]);
  const timelineMessages = useMemo(() => {
    const failedMessages: ChatMessage[] = activeOutbox.map((item) => ({
      id: `local-${item.clientMessageId}`,
      conversation_id: item.conversationId,
      sender: item.sender,
      sender_name: item.senderName,
      body: item.body,
      client_message_id: item.clientMessageId,
      created_at: item.createdAt,
      attachment: item.attachment
        ? {
            code: item.attachment.code,
            name: item.attachment.name,
            mime: item.attachment.mime,
            size: item.attachment.size,
            url: item.attachment.previewUrl,
          }
        : null,
    }));
    return dedupeEchoMessages(mergeMessages(messages, failedMessages));
  }, [messages, activeOutbox]);
  const timeline = useMemo(() => groupMessagesByDay(timelineMessages), [timelineMessages]);
  const activeTrailingMedia = useMemo(
    () => summarizeTrailingMedia(timelineMessages),
    [timelineMessages],
  );
  const mediaItems = useMemo(
    () =>
      timelineMessages.filter((m) => {
        const mime = m.attachment?.mime?.toLowerCase() ?? '';
        return (
          Boolean(m.attachment?.url) &&
          !m.deleted_at &&
          !isStickerAttachment(m.attachment) &&
          !isViewOnceAttachment(m.attachment) &&
          !parseViewOnceMarker(m.body, m.attachment) &&
          (mime.startsWith('image/') || mime.startsWith('video/'))
        );
      }),
    [timelineMessages],
  );
  const docItems = useMemo(
    () =>
      timelineMessages.filter((m) => {
        const mime = m.attachment?.mime?.toLowerCase() ?? '';
        return (
          Boolean(m.attachment?.url) &&
          !m.deleted_at &&
          !mime.startsWith('image/') &&
          !mime.startsWith('video/')
        );
      }),
    [timelineMessages],
  );
  const linkItems = useMemo(() => {
    const out: Array<{ id: string; url: string; body: string; created_at: string }> = [];
    const seen = new Set<string>();
    for (const m of timelineMessages) {
      if (m.deleted_at || !m.body) continue;
      const matches = m.body.match(/https?:\/\/[^\s<>"')]+/gi) ?? [];
      for (const url of matches) {
        if (seen.has(url)) continue;
        seen.add(url);
        out.push({ id: `${m.id}-${url}`, url, body: m.body, created_at: m.created_at });
      }
    }
    return out;
  }, [timelineMessages]);
  const lightboxIndex = useMemo(
    () => (lightboxMessageId ? mediaItems.findIndex((m) => m.id === lightboxMessageId) : -1),
    [lightboxMessageId, mediaItems],
  );
  const lightboxItem = lightboxIndex >= 0 ? mediaItems[lightboxIndex] : null;
  const pinnedMessage = useMemo(
    () => timelineMessages.find((m) => m.pinned && !m.deleted_at) ?? null,
    [timelineMessages],
  );
  const starredItems = useMemo(
    () => timelineMessages.filter((m) => m.starred && !m.deleted_at),
    [timelineMessages],
  );
  const presenceInfo = useMemo(
    () =>
      activeConversation && mode === 'admin'
        ? formatPresenceStatus(activeConversation, Date.now())
        : { label: '', tone: 'none' as const },
    [activeConversation, mode, lastSyncedAt],
  );
  const forwardTargets = useMemo(() => {
    const q = forwardQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      if (c.id === activeId) return false;
      if (!q) return true;
      return (
        displayConversationName(c, mode).toLowerCase().includes(q) ||
        c.customer_wa.includes(q.replace(/\D/g, '') || q)
      );
    });
  }, [conversations, activeId, forwardQuery, mode]);
  const threadMatches = useMemo(() => {
    if (!threadQuery.trim()) return [];
    return timelineMessages.filter((message) => messageMatchesQuery(message, threadQuery));
  }, [timelineMessages, threadQuery]);
  const activeMatchIndex = threadMatches.length
    ? ((threadMatchIndex % threadMatches.length) + threadMatches.length) % threadMatches.length
    : 0;
  const activeMatchId = threadMatches[activeMatchIndex]?.id ?? null;
  const replyOverhead = replyTarget ? formatReplyQuote(replyTarget, 'x').length - 1 : 0;
  const maxComposerLength = Math.max(200, MESSAGE_BODY_MAX - replyOverhead);
  const maxComposerLengthRef = useRef(maxComposerLength);
  maxComposerLengthRef.current = maxComposerLength;
  const attachingHere = attaching && attachingTargetId === activeId;
  const activeWaDigits = activeConversation ? normalizeWA(activeConversation.customer_wa) : '';
  const waLink = activeWaDigits ? `https://wa.me/${activeWaDigits}` : '';

  const loadConversations = useCallback(async (): Promise<ChatConversation[]> => {
    const result = await api.chatConversations(authWa);
    const rawList = result.conversations;
    // Jangan biarkan respons GET /conversations yang terlambat menimpa obrolan aktif menjadi belum dibaca kembali.
    const list = rawList.map((c) =>
      c.id === activeIdRef.current && (c.unread_count > 0 || c.manual_unread)
        ? { ...c, unread_count: 0, manual_unread: false }
        : c,
    );
    // Notifikasi halus bila ada pesan masuk baru dari pelanggan pada obrolan non-aktif & tidak dibisukan.
    if (!firstConvLoadRef.current && mode === 'admin') {
      for (const c of list) {
        const prev = knownLastMsgRef.current.get(c.id);
        if (
          c.id !== activeIdRef.current &&
          c.last_sender === 'customer' &&
          isConversationUnread(c) &&
          !isConversationMuted(c) &&
          prev !== undefined &&
          c.last_message_at > prev
        ) {
          showToast(
            `Pesan baru dari ${displayConversationName(c, mode)}: ${quoteSnippet(c.last_message || 'Lampiran', 50)}`,
            'info',
          );
          break;
        }
      }
    }
    const nextMap = new Map<string, string>();
    for (const c of list) nextMap.set(c.id, c.last_message_at);
    knownLastMsgRef.current = nextMap;
    firstConvLoadRef.current = false;
    setConversations(list);
    conversationsRef.current = list;
    try {
      window.sessionStorage.setItem(`intorma.chat.cache.v1:${scope}`, JSON.stringify(list.slice(0, 80)));
    } catch {
      // sessionStorage penuh / diblokir — abaikan.
    }
    setLastSyncedAt(Date.now());
    setSyncFailed(false);
    return list;
  }, [authWa, mode, scope, showToast]);

  const loadWaContacts = useCallback(
    async (force = false) => {
      if (mode !== 'admin' || loadingContactsRef.current) return;
      const isFresh =
        contactsLoadedAtRef.current > 0 && Date.now() - contactsLoadedAtRef.current < 60_000;
      if (!force && isFresh) return;
      loadingContactsRef.current = true;
      setLoadingContacts(true);
      try {
        const result = await api.chatWaContacts('');
        setWaContacts(result.contacts);
        contactsLoadedAtRef.current = Date.now();
      } catch {
        /* fallback: tampilkan daftar lokal terakhir */
      } finally {
        loadingContactsRef.current = false;
        setLoadingContacts(false);
      }
    },
    [mode],
  );

  const syncAllWa = useCallback(
    async (includeMessages = true, silent = false) => {
      if (mode !== 'admin' || syncingWa) return;
      setSyncingWa(true);
      try {
        const summary = await api.chatWaSync(includeMessages);
        await loadConversations();
        await loadWaContacts(true);
        if (!silent) {
          const parts = [
            `${summary.contactsSynced} kontak`,
            `${summary.chatsSynced} obrolan`,
            summary.namesRepaired > 0 ? `${summary.namesRepaired} nama diperbaiki` : '',
            summary.messagesImported > 0 ? `${summary.messagesImported} pesan baru` : '',
          ].filter(Boolean);
          showToast(`WhatsApp tersinkron: ${parts.join(' · ')}`, 'success');
        }
      } catch (error) {
        if (!silent) {
          showToast(
            error instanceof Error ? error.message : 'Gagal menyinkronkan WhatsApp.',
            'error',
          );
        }
      } finally {
        setSyncingWa(false);
      }
    },
    [mode, syncingWa, loadConversations, loadWaContacts, showToast],
  );

  const syncActiveThreadWa = useCallback(async () => {
    const id = activeIdRef.current;
    if (mode !== 'admin' || !id || syncingThreadWa) return;
    setSyncingThreadWa(true);
    try {
      const result = await api.chatConversationWaSync(id);
      const page = await api.chatMessages(id, { limit: 60 });
      if (activeIdRef.current === id) {
        setMessages((current) => mergeMessages(current, page.messages));
        setCursor(page.next_cursor);
        setHasMore(page.has_more);
      }
      await loadConversations();
      showToast(
        result.imported > 0
          ? `${result.imported} pesan WhatsApp ditarik.`
          : 'Riwayat & nama WhatsApp sudah mutakhir.',
        'success',
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal menarik riwayat WhatsApp.',
        'error',
      );
    } finally {
      setSyncingThreadWa(false);
    }
  }, [mode, syncingThreadWa, loadConversations, showToast]);

  const exportActiveConversation = async () => {
    const conversation = activeConversationRef.current;
    const id = activeIdRef.current;
    if (!conversation || !id || exportingChat) return;
    setExportingChat(true);
    try {
      const all: ChatMessage[] = messagesRef.current.filter(
        (message) => !message.id.startsWith('local-'),
      );
      const seen = new Set(all.map((message) => message.id));
      let nextCursor = cursor;
      let remaining = hasMore;
      let pages = 0;
      while (remaining && nextCursor && pages < CHAT_EXPORT_MAX_PAGES) {
        const page = await api.chatMessages(id, {
          customerWa: authWa,
          before: nextCursor,
          limit: CHAT_EXPORT_PAGE_SIZE,
        });
        if (activeIdRef.current !== id) return;
        for (const message of page.messages) {
          if (seen.has(message.id)) continue;
          seen.add(message.id);
          all.push(message);
        }
        remaining = page.has_more;
        nextCursor = page.next_cursor;
        pages += 1;
      }
      if (activeIdRef.current !== id) return;
      const exportedAt = new Date();
      const truncated = remaining;
      const text = buildChatExport({
        conversation,
        messages: all,
        mode,
        exportedAt,
        truncated,
      });
      unduhBlob(
        new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' }),
        chatExportFilename(conversation, mode, exportedAt),
      );
      showToast(
        truncated
          ? `Ekspor dibatasi ${all.length.toLocaleString('id-ID')} pesan terbaru.`
          : `Obrolan diekspor (${all.length.toLocaleString('id-ID')} pesan).`,
        'success',
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengekspor obrolan.', 'error');
    } finally {
      setExportingChat(false);
    }
  };

  const openConversation = useCallback(
    async (id: string) => {
      const seq = ++openSeqRef.current;
      const previousId = activeIdRef.current;
      activeIdRef.current = id;
      setActiveId(id);
      setMobileThread(true);
      setLoadingThread(true);
      setThreadError('');
      setUnseenCount(0);
      if (previousId !== id) {
        // Jangan tampilkan pesan percakapan lama saat percakapan baru dimuat;
        // cursor/hasMore lama juga tidak boleh dipakai untuk memuat pesan lama.
        setMessages([]);
        messagesRef.current = [];
        setUnreadDivider(null);
        setCursor(null);
        setHasMore(false);
        setReplyTarget(null);
        setEmojiOpen(false);
        setActionMessageId(null);
        setThreadSearchOpen(false);
        setThreadQuery('');
        setThreadMatchIndex(0);
        setDetailsOpen(false);
        const draftBody = draftsRef.current[id]?.body ?? '';
        composerRef.current = draftBody;
        setComposer(draftBody);
        if (attachmentRef.current) {
          URL.revokeObjectURL(attachmentRef.current.previewUrl);
          attachmentRef.current = null;
          setAttachment(null);
        }
      }
      try {
        const page = await api.chatMessages(id, { customerWa: authWa, limit: 30 });
        if (seq !== openSeqRef.current) return;
        setMessages(page.messages);
        messagesRef.current = page.messages;
        const divider = findUnreadDivider(
          page.messages,
          page.conversation.unread_count,
          mode === 'customer' ? 'customer' : 'studio',
        );
        setUnreadDivider(divider ? { ...divider, conversationId: id } : null);
        setCursor(page.next_cursor);
        setHasMore(page.has_more);
        setViewerName(page.viewer.name);
        setConversations((current) => {
          const next = current.map((conversation) =>
            conversation.id === id
              ? {
                  ...conversation,
                  unread_count: 0,
                  manual_unread: false,
                  peer_last_read_at: page.conversation.peer_last_read_at ?? conversation.peer_last_read_at,
                  last_seen_at: page.conversation.last_seen_at ?? conversation.last_seen_at,
                  presence_state: page.conversation.presence_state ?? conversation.presence_state,
                  presence_updated_at: page.conversation.presence_updated_at ?? conversation.presence_updated_at,
                }
              : conversation,
          );
          conversationsRef.current = next;
          try {
            window.sessionStorage.setItem(`intorma.chat.cache.v1:${scope}`, JSON.stringify(next.slice(0, 80)));
          } catch {
            // abaikan
          }
          return next;
        });
        setLastSyncedAt(Date.now());
        setSyncFailed(false);
        stickToBottom.current = true;
        setAtBottom(true);
        requestAnimationFrame(() => {
          const element = scrollRef.current;
          if (element) element.scrollTop = element.scrollHeight;
        });
        // Non-blocking mark-read agar isi pesan langsung muncul tanpa menunggu POST /read.
        void api
          .chatMarkRead(id, authWa)
          .then(() => {
            if (seq === openSeqRef.current) announceNotificationsChanged();
          })
          .catch(() => undefined);
      } catch (error) {
        if (seq !== openSeqRef.current) return;
        setThreadError(error instanceof Error ? error.message : 'Gagal memuat percakapan.');
      } finally {
        if (seq === openSeqRef.current) setLoadingThread(false);
      }
    },
    [authWa, mode],
  );

  const loadOlder = useCallback(async () => {
    const id = activeIdRef.current;
    if (!id || !cursor || loadingOlderRef.current || !hasMore) return;
    const element = scrollRef.current;
    const previousHeight = element?.scrollHeight ?? 0;
    const previousTop = element?.scrollTop ?? 0;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const page = await api.chatMessages(id, {
        customerWa: authWa,
        before: cursor,
        limit: 30,
      });
      if (activeIdRef.current !== id) return;
      setMessages((current) => mergeMessages(page.messages, current));
      setCursor(page.next_cursor);
      setHasMore(page.has_more);
      requestAnimationFrame(() => {
        const node = scrollRef.current;
        if (node && node === element) {
          node.scrollTop = node.scrollHeight - previousHeight + previousTop;
        }
      });
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal memuat pesan lama.', 'error');
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [authWa, cursor, hasMore, showToast]);

  const scrollToBottom = (smooth: boolean) => {
    const element = scrollRef.current;
    if (!element) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    stickToBottom.current = true;
    setAtBottom(true);
    setUnseenCount(0);
    element.scrollTo({
      top: element.scrollHeight,
      behavior: smooth && !reduceMotion ? 'smooth' : 'auto',
    });
  };

  const handleScroll = () => {
    const element = scrollRef.current;
    if (!element) return;
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
    const bottom = distance < 96;
    stickToBottom.current = bottom;
    setAtBottom((previous) => (previous === bottom ? previous : bottom));
    if (bottom) setUnseenCount((count) => (count === 0 ? count : 0));
    if (element.scrollTop < 48 && hasMore && !loadingOlderRef.current) void loadOlder();
  };

  const persistDrafts = useCallback(
    (next: ChatDraftMap) => {
      draftsRef.current = next;
      setDrafts(next);
      saveChatDrafts(storage, scope, next);
    },
    [storage, scope],
  );

  const handleComposerChange = (value: string) => {
    const active = activeIdRef.current;
    const clipped = value.slice(0, maxComposerLengthRef.current);
    composerRef.current = clipped;
    setComposer(clipped);
    if (active) persistDrafts(withChatDraft(draftsRef.current, active, clipped));
    if (mode === 'admin' && active && clipped.trim()) {
      const now = Date.now();
      if (now - lastTypingSentRef.current > 4000) {
        lastTypingSentRef.current = now;
        void api.chatSendTyping(active, 'start').catch(() => undefined);
      }
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = window.setTimeout(() => {
        if (activeIdRef.current) void api.chatSendTyping(activeIdRef.current, 'stop').catch(() => undefined);
      }, 4500);
    }
  };

  const clearDraftFor = useCallback(
    (conversationId: string) => {
      persistDrafts(withChatDraft(draftsRef.current, conversationId, ''));
    },
    [persistDrafts],
  );

  const togglePin = (conversationId: string) => {
    const next = togglePinnedId(pinnedIds, conversationId);
    setPinnedIds(next);
    savePinnedConversationIds(storage, scope, next);
  };

  const clearAttachment = () => {
    if (attachmentRef.current) URL.revokeObjectURL(attachmentRef.current.previewUrl);
    attachmentRef.current = null;
    setAttachment(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const stopStickerRecStreams = useCallback(() => {
    if (stickerRecTimerRef.current) {
      window.clearInterval(stickerRecTimerRef.current);
      stickerRecTimerRef.current = null;
    }
    if (stickerRecStreamRef.current) {
      for (const track of stickerRecStreamRef.current.getTracks()) track.stop();
      stickerRecStreamRef.current = null;
    }
    stickerRecRef.current = null;
    setStickerRecActive(false);
    setStickerRecSec(0);
  }, []);

  const clearStickerAudioDraft = useCallback(() => {
    stopStickerRecStreams();
    setStickerAudioDraft((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    if (stickerAudioInputRef.current) stickerAudioInputRef.current.value = '';
  }, [stopStickerRecStreams]);

  useEffect(() => {
    return () => {
      stopStickerRecStreams();
    };
  }, [stopStickerRecStreams]);

  const handlePickStickerAudio = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      showToast('Pilih berkas audio (OGG, MP3, WAV, M4A, atau WebM).', 'error');
      return;
    }
    if (file.size > Math.floor(1.5 * 1024 * 1024)) {
      showToast('Ukuran klip suara stiker maksimal 1,5 MB.', 'error');
      return;
    }
    try {
      const base64 = await readFileAsBase64(file);
      const previewUrl = URL.createObjectURL(file);
      setStickerAudioDraft((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return {
          base64,
          mime: file.type || 'audio/ogg',
          name: file.name || 'suara-stiker.ogg',
          size: file.size,
          durationSec: 0,
          previewUrl,
        };
      });
    } catch {
      showToast('Gagal membaca berkas audio.', 'error');
    }
  };

  const toggleStickerAudioRecord = async () => {
    if (stickerRecActive && stickerRecRef.current) {
      stickerRecRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Browser tidak mendukung perekaman audio.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickSupportedMime(['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']);
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      stickerRecStreamRef.current = stream;
      stickerRecRef.current = recorder;
      stickerRecChunksRef.current = [];
      const startedAt = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) stickerRecChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const dur = Math.max(1, Math.min(10, Math.round((Date.now() - startedAt) / 1000)));
        const blobMime = recorder.mimeType || mime || 'audio/webm';
        const blob = new Blob(stickerRecChunksRef.current, { type: blobMime });
        stopStickerRecStreams();
        if (blob.size === 0 || blob.size > Math.floor(1.5 * 1024 * 1024)) {
          showToast('Rekaman terlalu besar atau kosong.', 'error');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl) return;
          const previewUrl = URL.createObjectURL(blob);
          setStickerAudioDraft((prev) => {
            if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
            return {
              base64: dataUrl,
              mime: blobMime.split(';')[0] || 'audio/webm',
              name: `suara-stiker-${dur}d.webm`,
              size: blob.size,
              durationSec: dur,
              previewUrl,
            };
          });
        };
        reader.readAsDataURL(blob);
      };
      recorder.start(200);
      setStickerRecActive(true);
      setStickerRecSec(0);
      stickerRecTimerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startedAt) / 1000);
        setStickerRecSec(sec);
        if (sec >= 10 && recorder.state === 'recording') {
          recorder.stop();
        }
      }, 250);
    } catch {
      stopStickerRecStreams();
      showToast('Izin mikrofon ditolak atau perangkat tidak tersedia.', 'error');
    }
  };

  const clearWaMediaDraft = () => {
    clearStickerAudioDraft();
    if (waMediaDraft) URL.revokeObjectURL(waMediaDraft.previewUrl);
    setWaMediaDraft(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSendWaMedia = async (event?: FormEvent) => {
    event?.preventDefault();
    const targetConversationId = activeIdRef.current;
    if (!waMediaDraft || !targetConversationId || sendingWaMedia) return;
    setSendingWaMedia(true);
    try {
      const res = await api.chatSendWaMedia(targetConversationId, {
        base64: waMediaDraft.base64,
        filename: waMediaDraft.name,
        mime: waMediaDraft.mime,
        caption: waMediaDraft.asSticker ? '' : waMediaDraft.caption.trim(),
        asSticker: Boolean(waMediaDraft.asSticker),
        replyMessageId: replyTarget ? waMessageIdFromClientId(replyTarget.messageId) ?? undefined : undefined,
        ...(waMediaDraft.asSticker && stickerAudioDraft
          ? {
              audioBase64: stickerAudioDraft.base64,
              audioMime: stickerAudioDraft.mime,
              audioDurationSec: stickerAudioDraft.durationSec,
              sendAudioToWa: sendStickerAudioToWa,
            }
          : {}),
      });
      if (activeIdRef.current === targetConversationId) {
        setMessages((current) => mergeMessages(current, [res.message]));
        setUnreadDivider(null);
        stickToBottom.current = true;
        setAtBottom(true);
      }
      patchConversationAfterSend(
        targetConversationId,
        res.message.body,
        res.message.sender,
        res.message.created_at,
        res.message.attachment?.name,
      );
      const sentSoundSticker = Boolean(waMediaDraft.asSticker && stickerAudioDraft);
      clearStickerAudioDraft();
      URL.revokeObjectURL(waMediaDraft.previewUrl);
      setWaMediaDraft(null);
      setReplyTarget(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      showToast(
        sentSoundSticker
          ? sendStickerAudioToWa
            ? 'Stiker suara terkirim (di WA dikirim sebagai stiker + klip suara).'
            : 'Stiker suara terkirim ke Inbox Studio & stiker ke WhatsApp.'
          : waMediaDraft.asSticker
            ? 'Stiker terkirim ke WhatsApp.'
            : 'Media terkirim ke WhatsApp.',
        'success',
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengirim media.', 'error');
    } finally {
      setSendingWaMedia(false);
    }
  };

  const handleAttachFile = async (file: File | null, asSticker = false) => {
    if (!file) return;
    const targetConversationId = activeIdRef.current;
    if (!targetConversationId) return;
    const targetConversation = activeConversationRef.current;
    if (!targetConversation || targetConversation.status === 'closed') {
      showToast('Percakapan ini sudah ditutup.', 'error');
      return;
    }
    if (attaching) return;
    if (file.size > MAX_FILE_BYTES) {
      showToast('Ukuran berkas maksimal 200 MB.', 'error');
      return;
    }
    // Admin mengirim file <= 3.2 MB langsung ke WhatsApp GoWA (pratinjau + caption instan).
    if (mode === 'admin' && file.size <= DIRECT_WA_MEDIA_MAX_BYTES) {
      try {
        const base64 = await readFileAsBase64(file);
        if (waMediaDraft) URL.revokeObjectURL(waMediaDraft.previewUrl);
        setWaMediaDraft({
          file,
          base64,
          name: file.name || (asSticker ? 'stiker.webp' : 'media'),
          mime: file.type || 'application/octet-stream',
          size: file.size,
          previewUrl: URL.createObjectURL(file),
          caption: asSticker ? '' : composerRef.current.trim(),
          asSticker,
        });
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal membaca berkas.', 'error');
        return;
      }
    }
    setAttaching(true);
    setAttachingName(file.name);
    setAttachingTargetId(targetConversationId);
    try {
      // Identitas: pelanggan lewat nomor WA tersimpan, admin lewat bearer
      // token. Token sesi upload membawa identitas bertanda tangan, jadi
      // berkas yang diunggah tercatat milik pemanggil (lihat routes/drive.ts).
      const session = await api.getUploadSession(mode === 'customer' ? customerWa : undefined);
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
      if (activeIdRef.current !== targetConversationId) {
        showToast(
          'Percakapan berpindah saat berkas selesai diunggah. Lampirkan ulang bila perlu.',
          'info',
        );
        return;
      }
      if (attachmentRef.current) URL.revokeObjectURL(attachmentRef.current.previewUrl);
      const next: PendingAttachment = {
        code: finalized.code,
        name: finalized.name || file.name,
        mime: finalized.mime || file.type || 'application/octet-stream',
        size: finalized.size || file.size,
        previewUrl: URL.createObjectURL(file),
      };
      attachmentRef.current = next;
      setAttachment(next);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Berkas gagal diunggah.', 'error');
    } finally {
      setAttaching(false);
      setAttachingName('');
      setAttachingTargetId(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!activeConversation || activeConversation.status === 'closed') return;
    const types = Array.from(event.dataTransfer?.types ?? []);
    if (!types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    if (!dragActive) setDragActive(true);
  };

  const handleDragLeave = (event: ReactDragEvent<HTMLDivElement>) => {
    const related = event.relatedTarget;
    if (related instanceof Node && event.currentTarget.contains(related)) return;
    setDragActive(false);
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) void handleAttachFile(file);
  };

  const handlePaste = (event: ReactClipboardEvent<HTMLTextAreaElement>) => {
    const files = event.clipboardData?.files;
    const file = files && files.length > 0 ? files[0] : null;
    if (!file) return;
    event.preventDefault();
    void handleAttachFile(file);
  };

  const patchConversationAfterSend = (
    conversationId: string,
    body: string,
    sender: ChatSender,
    createdAt: string,
    attachmentName?: string,
  ) => {
    const lastMessage = body || (attachmentName ? `Lampiran: ${attachmentName}` : '');
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === conversationId
          ? {
              ...conversation,
              last_message: lastMessage,
              last_sender: sender,
              last_message_at: createdAt,
            }
          : conversation,
      ),
    );
  };

  const handleSend = async () => {
    const targetConversationId = activeIdRef.current;
    if (!targetConversationId) return;
    if (attaching) {
      if (composerRef.current.trim() || attachmentRef.current) {
        showToast('Tunggu berkas selesai diunggah dulu.', 'error');
      }
      return;
    }
    const typedBody = composerRef.current.trim();
    const pendingAttachment = attachmentRef.current;
    if (!typedBody && !pendingAttachment) return;
    if (activeConversationRef.current?.status === 'closed') return;
    const body = replyTarget
      ? formatReplyQuote(replyTarget, typedBody || (pendingAttachment ? 'Lampiran' : ''))
      : typedBody;
    const clientMessageId = crypto.randomUUID();
    const sender = senderRole;
    const createdAt = new Date().toISOString();
    const optimistic: ChatMessage = {
      id: `local-${clientMessageId}`,
      conversation_id: targetConversationId,
      sender,
      sender_name: viewerName,
      body,
      client_message_id: clientMessageId,
      created_at: createdAt,
      attachment: pendingAttachment
        ? {
            code: pendingAttachment.code,
            name: pendingAttachment.name,
            mime: pendingAttachment.mime,
            size: pendingAttachment.size,
            url: pendingAttachment.previewUrl,
          }
        : null,
    };
    const previousPreview = activeConversationRef.current
      ? {
          last_message: activeConversationRef.current.last_message,
          last_sender: activeConversationRef.current.last_sender,
          last_message_at: activeConversationRef.current.last_message_at,
        }
      : null;
    composerRef.current = '';
    setComposer('');
    attachmentRef.current = null;
    setAttachment(null);
    setReplyTarget(null);
    setEmojiOpen(false);
    clearDraftFor(targetConversationId);
    stickToBottom.current = true;
    setAtBottom(true);
    setUnseenCount(0);
    setUnreadDivider(null);
    setMessages((current) => [...current, optimistic]);
    patchConversationAfterSend(
      targetConversationId,
      body,
      sender,
      createdAt,
      pendingAttachment?.name,
    );
    try {
      const result = await api.chatSend(
        targetConversationId,
        body,
        clientMessageId,
        authWa,
        pendingAttachment?.code ?? null,
      );
      if (pendingAttachment) URL.revokeObjectURL(pendingAttachment.previewUrl);
      if (activeIdRef.current === targetConversationId) {
        setMessages((current) => {
          const withoutLocal = current.filter(
            (message) =>
              message.id !== optimistic.id && message.client_message_id !== clientMessageId,
          );
          return mergeMessages(withoutLocal, [result.message]);
        });
      }
      patchConversationAfterSend(
        targetConversationId,
        result.message.body,
        result.message.sender,
        result.message.created_at,
        result.message.attachment?.name,
      );
      announceNotificationsChanged();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Pesan gagal dikirim.';
      setMessages((current) =>
        current.filter(
          (item) => item.id !== optimistic.id && item.client_message_id !== clientMessageId,
        ),
      );
      setOutbox((current) => [
        ...current,
        {
          clientMessageId,
          conversationId: targetConversationId,
          body,
          sender,
          senderName: viewerName,
          createdAt,
          attachment: pendingAttachment,
          error: message,
        },
      ]);
      if (previousPreview) {
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === targetConversationId &&
            conversation.last_message_at === createdAt
              ? { ...conversation, ...previousPreview }
              : conversation,
          ),
        );
      }
      showToast(`${message} Pesan ada di percakapan dengan tombol "Coba lagi".`, 'error');
    }
  };

  const retryOutboxItem = async (item: OutboxItem) => {
    if (retryingIds.includes(item.clientMessageId)) return;
    setRetryingIds((current) => [...current, item.clientMessageId]);
    try {
      const result = await api.chatSend(
        item.conversationId,
        item.body,
        item.clientMessageId,
        authWa,
        item.attachment?.code ?? null,
      );
      if (item.attachment) URL.revokeObjectURL(item.attachment.previewUrl);
      setOutbox((current) =>
        current.filter((entry) => entry.clientMessageId !== item.clientMessageId),
      );
      if (activeIdRef.current === item.conversationId) {
        setMessages((current) => mergeMessages(current, [result.message]));
        setUnreadDivider(null);
        stickToBottom.current = true;
        setAtBottom(true);
      }
      patchConversationAfterSend(
        item.conversationId,
        result.message.body,
        result.message.sender,
        result.message.created_at,
        result.message.attachment?.name,
      );
      announceNotificationsChanged();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Pesan gagal dikirim.';
      setOutbox((current) =>
        current.map((entry) =>
          entry.clientMessageId === item.clientMessageId ? { ...entry, error: message } : entry,
        ),
      );
      showToast(message, 'error');
    } finally {
      setRetryingIds((current) => current.filter((id) => id !== item.clientMessageId));
    }
  };

  const dismissOutboxItem = (item: OutboxItem) => {
    if (retryingIds.includes(item.clientMessageId)) return;
    if (item.attachment) URL.revokeObjectURL(item.attachment.previewUrl);
    setOutbox((current) => current.filter((entry) => entry.clientMessageId !== item.clientMessageId));
  };

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setListError('');
    try {
      await loadConversations();
      const id = activeIdRef.current;
      if (id) await openConversation(id);
    } catch (error) {
      setSyncFailed(true);
      setListError(error instanceof Error ? error.message : 'Gagal memuat percakapan.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleOpenNew = async (event: FormEvent) => {
    event.preventDefault();
    const target = newWa.trim();
    if (!target || opening) return;
    setOpening(true);
    setNewError('');
    try {
      const result = await api.chatOpen({ adminTargetWa: target });
      setQuery('');
      setFilter('all');
      setSidebarTab('chats');
      await loadConversations();
      setNewWa('');
      setNewChatOpen(false);
      await openConversation(result.conversation.id);
    } catch (error) {
      setNewError(error instanceof Error ? error.message : 'Percakapan gagal dibuka.');
    } finally {
      setOpening(false);
    }
  };

  const openContactChat = async (contact: WaContact) => {
    if (opening) return;
    setOpening(true);
    setNewError('');
    try {
      const result = await api.chatOpen({ adminTargetWa: contact.wa });
      setSidebarTab('chats');
      setFilter('all');
      await loadConversations();
      await openConversation(result.conversation.id);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal membuka obrolan kontak WA.',
        'error',
      );
    } finally {
      setOpening(false);
    }
  };

  const saveContactName = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeConversation || savingName) return;
    const trimmed = draftName.trim();
    if (!trimmed) return;
    setSavingName(true);
    try {
      const res = await api.chatUpdateConversation(activeConversation.id, {
        customerName: trimmed,
      });
      if (res.conversation) {
        setConversations((current) =>
          current.map((c) => (c.id === res.conversation!.id ? res.conversation! : c)),
        );
      }
      setEditingName(false);
      await loadWaContacts(true);
      showToast('Nama kontak diperbarui.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal menyimpan nama.', 'error');
    } finally {
      setSavingName(false);
    }
  };

  const toggleConversationStatus = async () => {
    if (!activeConversation || togglingStatus) return;
    const nextStatus = activeConversation.status === 'open' ? 'closed' : 'open';
    setTogglingStatus(true);
    try {
      const res = await api.chatUpdateConversation(activeConversation.id, {
        status: nextStatus,
      });
      if (res.conversation) {
        setConversations((current) =>
          current.map((c) => (c.id === res.conversation!.id ? res.conversation! : c)),
        );
      }
      showToast(
        nextStatus === 'closed' ? 'Obrolan ditutup.' : 'Obrolan dibuka kembali.',
        'success',
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengubah status.', 'error');
    } finally {
      setTogglingStatus(false);
    }
  };

  const sendWaReaction = async (message: ChatMessage, emoji: string) => {
    const waId = waMessageIdFromClientId(message.client_message_id) ?? '';
    if (!activeIdRef.current) return;
    const prevEmoji = reactionsByMessageId[message.id] ?? message.reaction ?? '';
    const nextEmoji = prevEmoji === emoji ? '' : emoji;
    setReactionsByMessageId((prev) => ({ ...prev, [message.id]: nextEmoji }));
    setMessages((current) =>
      current.map((m) => (m.id === message.id ? { ...m, reaction: nextEmoji } : m)),
    );
    setMenuMessageId(null);
    setMenuEmojiExpanded(false);
    setActionMessageId(null);
    try {
      if (mode === 'admin') {
        await api.chatWaReact(activeIdRef.current, waId, nextEmoji, message.id);
        showToast(
          nextEmoji ? `Reaksi ${nextEmoji} disimpan & dikirim ke WhatsApp.` : 'Reaksi dihapus.',
          'success',
        );
      }
    } catch (error) {
      setReactionsByMessageId((prev) => ({ ...prev, [message.id]: prevEmoji }));
      setMessages((current) =>
        current.map((m) => (m.id === message.id ? { ...m, reaction: prevEmoji } : m)),
      );
      showToast(error instanceof Error ? error.message : 'Gagal mengirim reaksi WA.', 'error');
    }
  };

  const toggleMessageStar = async (message: ChatMessage) => {
    if (!activeIdRef.current) return;
    const next = !message.starred;
    setMenuMessageId(null);
    setMessages((current) =>
      current.map((m) => (m.id === message.id ? { ...m, starred: next } : m)),
    );
    try {
      await api.chatMessageMeta(activeIdRef.current, message.id, { starred: next }, authWa);
      showToast(next ? 'Pesan dibintangi.' : 'Bintang dihapus.', 'success');
    } catch (error) {
      setMessages((current) =>
        current.map((m) => (m.id === message.id ? { ...m, starred: !next } : m)),
      );
      showToast(error instanceof Error ? error.message : 'Gagal memperbarui bintang.', 'error');
    }
  };

  const toggleMessagePin = async (message: ChatMessage) => {
    if (!activeIdRef.current) return;
    const next = !message.pinned;
    setMenuMessageId(null);
    setMessages((current) =>
      current.map((m) => (m.id === message.id ? { ...m, pinned: next } : m)),
    );
    try {
      await api.chatMessageMeta(activeIdRef.current, message.id, { pinned: next }, authWa);
      showToast(next ? 'Pesan disematkan di atas obrolan.' : 'Sematan pesan dilepas.', 'success');
    } catch (error) {
      setMessages((current) =>
        current.map((m) => (m.id === message.id ? { ...m, pinned: !next } : m)),
      );
      showToast(error instanceof Error ? error.message : 'Gagal menyematkan pesan.', 'error');
    }
  };

  const handleSaveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingMessage || !activeIdRef.current || savingEdit) return;
    const trimmed = editBody.trim();
    if (trimmed.length < 2) {
      showToast('Pesan minimal 2 karakter.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      const res = await api.chatEditMessage(
        activeIdRef.current,
        editingMessage.id,
        trimmed,
        authWa,
      );
      setMessages((current) =>
        current.map((m) => (m.id === editingMessage.id ? { ...m, ...res.message } : m)),
      );
      setEditingMessage(null);
      setEditBody('');
      showToast('Pesan diperbarui.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengedit pesan.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (message: ChatMessage, forEveryone: boolean) => {
    if (!activeIdRef.current) return;
    setMenuMessageId(null);
    setDeletingIds((prev) => [...prev, message.id]);
    try {
      const res = await api.chatDeleteMessage(
        activeIdRef.current,
        message.id,
        forEveryone,
        authWa,
      );
      setMessages((current) =>
        current.map((m) => (m.id === message.id ? { ...m, ...res.message } : m)),
      );
      showToast(
        forEveryone ? 'Pesan ditarik untuk semua orang.' : 'Pesan dihapus.',
        'success',
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal menghapus pesan.', 'error');
    } finally {
      setDeletingIds((prev) => prev.filter((id) => id !== message.id));
    }
  };

  const handleForwardTo = async (targetConversationId: string) => {
    if (!forwardMessage || !activeIdRef.current || forwardingToId) return;
    setForwardingToId(targetConversationId);
    try {
      await api.chatForwardMessage(
        activeIdRef.current,
        forwardMessage.id,
        targetConversationId,
      );
      setForwardMessage(null);
      setForwardQuery('');
      await loadConversations();
      showToast('Pesan diteruskan.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal meneruskan pesan.', 'error');
    } finally {
      setForwardingToId(null);
    }
  };

  const ownStatuses = useMemo(() => waStatuses.filter((s) => s.is_own), [waStatuses]);
  const contactStatusGroups = useMemo(() => {
    const map = new Map<string, { authorWa: string; authorName: string; avatarUrl?: string; items: WaStatus[] }>();
    for (const s of waStatuses) {
      if (s.is_own) continue;
      const key = s.author_wa || s.author_name || s.id;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(s);
      } else {
        map.set(key, {
          authorWa: s.author_wa,
          authorName: s.author_name || (s.author_wa ? formatWaDisplay(s.author_wa) : 'Kontak WA'),
          avatarUrl: s.author_avatar_url,
          items: [s],
        });
      }
    }
    return [...map.values()].map((g) => ({
      ...g,
      items: [...g.items].sort((a, b) => (a.created_at > b.created_at ? 1 : -1)),
    }));
  }, [waStatuses]);

  const openProfilePhoto = useCallback(
    (target: { name: string; wa: string; avatarUrl?: string; conversationId?: string }) => {
      setProfilePhotoFailed(false);
      setProfilePhotoZoom(1);
      setProfilePhoto(target);
    },
    [],
  );

  const loadWaStatuses = useCallback(async (force = false) => {
    if (mode !== 'admin') return;
    if (!force && statusLoadedAtRef.current > 0 && Date.now() - statusLoadedAtRef.current < 30_000) {
      return;
    }
    setLoadingStatuses(true);
    try {
      const res = await api.chatWaStatuses();
      setWaStatuses(res.statuses ?? []);
      statusLoadedAtRef.current = Date.now();
    } catch {
      // Abaikan error sementara agar tab lain tidak terganggu.
    } finally {
      setLoadingStatuses(false);
    }
  }, [mode]);

  const clearStatusMediaDraft = useCallback(() => {
    setStatusMediaDraft((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  }, []);

  const handleStatusFileSelect = async (file: File | null) => {
    if (!file) return;
    if (file.size > 3.2 * 1024 * 1024) {
      showToast('Ukuran media Snap maksimal 3,2 MB.', 'error');
      return;
    }
    const kind: 'image' | 'video' | 'audio' = file.type.startsWith('video/')
      ? 'video'
      : file.type.startsWith('audio/')
        ? 'audio'
        : 'image';
    try {
      const base64 = await readFileAsBase64(file);
      clearStatusMediaDraft();
      setStatusMediaDraft({
        file,
        base64,
        name: file.name,
        mime: file.type || 'application/octet-stream',
        kind,
        previewUrl: URL.createObjectURL(file),
        caption: '',
      });
      setCreateStatusTab('media');
    } catch {
      showToast('Gagal membaca berkas Snap.', 'error');
    }
  };

  const handlePublishStatus = async (event: FormEvent) => {
    event.preventDefault();
    if (publishingStatus) return;
    setPublishingStatus(true);
    try {
      if (createStatusTab === 'text') {
        if (!statusText.trim()) return;
        const res = await api.chatCreateWaStatus({
          kind: 'text',
          text: statusText.trim(),
          backgroundColor: statusBg,
          textColor: '#ffffff',
        });
        setWaStatuses((prev) => [res.status, ...prev.filter((s) => s.id !== res.status.id)]);
        setStatusText('');
      } else {
        if (!statusMediaDraft) return;
        const res = await api.chatCreateWaStatus({
          kind: statusMediaDraft.kind,
          base64: statusMediaDraft.base64,
          filename: statusMediaDraft.name,
          mime: statusMediaDraft.mime,
          caption: statusMediaDraft.caption.trim(),
        });
        setWaStatuses((prev) => [res.status, ...prev.filter((s) => s.id !== res.status.id)]);
        clearStatusMediaDraft();
      }
      setCreateStatusOpen(false);
      showToast('Snap berhasil diterbitkan ke WhatsApp!', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal menerbitkan Snap.', 'error');
    } finally {
      setPublishingStatus(false);
    }
  };

  const handleDeleteStatus = async (status: WaStatus) => {
    if (deletingStatusId) return;
    setDeletingStatusId(status.id);
    try {
      await api.chatDeleteWaStatus(status.id);
      setWaStatuses((prev) => prev.filter((s) => s.id !== status.id));
      setStatusViewer((prev) => {
        if (!prev) return null;
        const nextItems = prev.items.filter((i) => i.id !== status.id);
        if (nextItems.length === 0) return null;
        return { ...prev, items: nextItems, index: Math.min(prev.index, nextItems.length - 1) };
      });
      showToast('Snap dihapus dari WhatsApp.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal menghapus Snap.', 'error');
    } finally {
      setDeletingStatusId(null);
    }
  };

  const handleReplyToStatus = async (event: FormEvent, status: WaStatus) => {
    event.preventDefault();
    const text = statusReplyDraft.trim();
    if (!text || !status.author_wa || sendingStatusReply) return;
    setSendingStatusReply(true);
    try {
      const opened = await api.chatOpen({ adminTargetWa: status.author_wa });
      const quote = formatReplyQuote(
        { author: status.author_name, text: status.body || `[Snap ${status.media_kind}]` },
        text,
      );
      await api.chatSend(opened.conversation.id, quote, crypto.randomUUID(), undefined, null);
      setStatusReplyDraft('');
      setStatusViewer(null);
      setSidebarTab('chats');
      await loadConversations();
      await openConversation(opened.conversation.id);
      showToast('Balasan Snap terkirim.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal membalas Snap.', 'error');
    } finally {
      setSendingStatusReply(false);
    }
  };

  const stopVoiceMedia = useCallback(() => {
    if (voiceTimerRef.current) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceRafRef.current) {
      cancelAnimationFrame(voiceRafRef.current);
      voiceRafRef.current = null;
    }
    if (voiceCtxRef.current) {
      void voiceCtxRef.current.close().catch(() => undefined);
      voiceCtxRef.current = null;
    }
    if (voiceStreamRef.current) {
      for (const t of voiceStreamRef.current.getTracks()) t.stop();
      voiceStreamRef.current = null;
    }
    const id = activeIdRef.current;
    if (id) void api.chatSendTyping(id, 'stop').catch(() => undefined);
  }, []);

  const discardVoice = useCallback(() => {
    voiceFinishModeRef.current = 'discard';
    if (voiceRecorderRef.current && voiceRecorderRef.current.state !== 'inactive') {
      try {
        voiceRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    stopVoiceMedia();
    setVoicePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    voiceBlobRef.current = null;
    voiceChunksRef.current = [];
    setVoiceSeconds(0);
    setVoiceLevels(Array(16).fill(18));
    setVoiceStatus('idle');
  }, [stopVoiceMedia]);

  const sendVoiceBlob = useCallback(
    async (blob: Blob, mimeType: string) => {
      const targetId = activeIdRef.current;
      if (!targetId) return;
      if (blob.size > 3.2 * 1024 * 1024) {
        showToast('Rekaman terlalu besar (> 3,2 MB). Rekam lebih singkat.', 'error');
        return;
      }
      setSendingVoice(true);
      try {
        const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : 'webm';
        const file = new File([blob], `voice-note-${Date.now()}.${ext}`, {
          type: mimeType || 'audio/webm',
        });
        const base64 = await readFileAsBase64(file);
        const res = await api.chatSendWaMedia(targetId, {
          base64,
          filename: file.name,
          mime: file.type,
          ptt: true,
          replyMessageId: replyTarget ? waMessageIdFromClientId(replyTarget.messageId) ?? undefined : undefined,
        });
        if (activeIdRef.current === targetId) {
          setMessages((current) => mergeMessages(current, [res.message]));
          setReplyTarget(null);
        }
        discardVoice();
        showToast('Voice note terkirim ke WhatsApp!', 'success');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Gagal mengirim voice note.', 'error');
      } finally {
        setSendingVoice(false);
      }
    },
    [discardVoice, replyTarget, showToast],
  );

  const startVoiceRecording = async () => {
    if (!activeIdRef.current || voiceStatus !== 'idle') return;
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      showToast('Browser ini tidak mendukung perekam suara langsung.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      const mime = pickSupportedMime([
        'audio/ogg;codecs=opus',
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
      ]);
      voiceMimeRef.current = mime || 'audio/webm';
      voiceChunksRef.current = [];
      voiceFinishModeRef.current = 'preview';
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32_000 })
        : new MediaRecorder(stream);
      voiceRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const mode = voiceFinishModeRef.current;
        stopVoiceMedia();
        if (mode === 'discard') return;
        const blob = new Blob(voiceChunksRef.current, { type: voiceMimeRef.current });
        voiceBlobRef.current = blob;
        if (mode === 'send') {
          void sendVoiceBlob(blob, voiceMimeRef.current);
        } else {
          setVoicePreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(blob);
          });
          setVoiceStatus('preview');
        }
      };

      recorder.start(250);
      setVoiceSeconds(0);
      setVoiceStatus('recording');
      if (activeIdRef.current) {
        void api.chatSendTyping(activeIdRef.current, 'recording').catch(() => undefined);
      }

      // Analyser gelombang suara langsung (Web Audio API)
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          voiceCtxRef.current = ctx;
          const bins = new Uint8Array(analyser.frequencyBinCount);
          const tickWave = () => {
            analyser.getByteFrequencyData(bins);
            const next: number[] = [];
            for (let i = 0; i < 16; i += 1) {
              const v = bins[i % bins.length] ?? 0;
              next.push(14 + Math.round((v / 255) * 82));
            }
            setVoiceLevels(next);
            voiceRafRef.current = requestAnimationFrame(tickWave);
          };
          voiceRafRef.current = requestAnimationFrame(tickWave);
        }
      } catch {
        // Fallback tanpa animasi frekuensi jika AudioContext dibatasi.
      }

      voiceTimerRef.current = window.setInterval(() => {
        setVoiceSeconds((s) => s + 1);
      }, 1000);
    } catch {
      stopVoiceMedia();
      showToast('Akses mikrofon ditolak atau tidak tersedia.', 'error');
    }
  };

  const togglePauseVoice = () => {
    const rec = voiceRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      if (voiceTimerRef.current) {
        window.clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      setVoiceStatus('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      voiceTimerRef.current = window.setInterval(() => {
        setVoiceSeconds((s) => s + 1);
      }, 1000);
      setVoiceStatus('recording');
    }
  };

  const finishVoice = (mode: 'preview' | 'send') => {
    if (voiceStatus === 'preview' && mode === 'send') {
      if (voiceBlobRef.current) {
        void sendVoiceBlob(voiceBlobRef.current, voiceMimeRef.current);
      }
      return;
    }
    voiceFinishModeRef.current = mode;
    const rec = voiceRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  };

  const stopVideoNoteStream = useCallback(() => {
    if (videoNoteTimerRef.current) {
      window.clearInterval(videoNoteTimerRef.current);
      videoNoteTimerRef.current = null;
    }
    if (videoNoteStreamRef.current) {
      for (const t of videoNoteStreamRef.current.getTracks()) t.stop();
      videoNoteStreamRef.current = null;
    }
  }, []);

  const closeVideoNote = useCallback(() => {
    if (videoNoteRecorderRef.current && videoNoteRecorderRef.current.state !== 'inactive') {
      try {
        videoNoteRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    stopVideoNoteStream();
    setVideoNotePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    videoNoteBlobRef.current = null;
    videoNoteChunksRef.current = [];
    setVideoNoteSeconds(0);
    setVideoNoteStatus('idle');
    setVideoNoteError('');
    setVideoNoteOpen(false);
  }, [stopVideoNoteStream]);

  const openVideoNote = async () => {
    setAttachMenuOpen(false);
    setVideoNoteError('');
    setVideoNoteSeconds(0);
    setVideoNoteStatus('idle');
    setVideoNoteOpen(true);
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setVideoNoteError('Browser ini tidak mendukung perekam pesan video singkat.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 480 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: true,
      });
      videoNoteStreamRef.current = stream;
      if (videoNoteLiveRef.current) {
        videoNoteLiveRef.current.srcObject = stream;
        await videoNoteLiveRef.current.play().catch(() => undefined);
      }
    } catch {
      setVideoNoteError('Akses kamera atau mikrofon ditolak.');
    }
  };

  const stopVideoNoteRecording = useCallback(() => {
    if (videoNoteTimerRef.current) {
      window.clearInterval(videoNoteTimerRef.current);
      videoNoteTimerRef.current = null;
    }
    const rec = videoNoteRecorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
  }, []);

  const startVideoNoteRecording = () => {
    const stream = videoNoteStreamRef.current;
    if (!stream || videoNoteStatus !== 'idle') return;
    const mime = pickSupportedMime([
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
    ]);
    videoNoteMimeRef.current = mime || 'video/webm';
    videoNoteChunksRef.current = [];
    const rec = mime
      ? new MediaRecorder(stream, {
          mimeType: mime,
          videoBitsPerSecond: 380_000,
          audioBitsPerSecond: 48_000,
        })
      : new MediaRecorder(stream);
    videoNoteRecorderRef.current = rec;
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) videoNoteChunksRef.current.push(ev.data);
    };
    rec.onstop = () => {
      stopVideoNoteStream();
      const blob = new Blob(videoNoteChunksRef.current, { type: videoNoteMimeRef.current });
      videoNoteBlobRef.current = blob;
      setVideoNotePreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
      setVideoNoteStatus('preview');
    };
    rec.start(250);
    setVideoNoteSeconds(0);
    setVideoNoteStatus('recording');
    videoNoteTimerRef.current = window.setInterval(() => {
      setVideoNoteSeconds((s) => {
        const next = s + 1;
        if (next >= 60) {
          stopVideoNoteRecording();
        }
        return next;
      });
    }, 1000);
  };

  const sendVideoNote = async () => {
    const targetId = activeIdRef.current;
    const blob = videoNoteBlobRef.current;
    if (!targetId || !blob || sendingVideoNote) return;
    if (blob.size > 3.2 * 1024 * 1024) {
      showToast('Video terlalu besar (> 3,2 MB). Coba rekam lebih singkat (mis. 15–35 dtk).', 'error');
      return;
    }
    setSendingVideoNote(true);
    try {
      const ext = videoNoteMimeRef.current.includes('mp4') ? 'mp4' : 'webm';
      const file = new File([blob], `video-singkat-${Date.now()}.${ext}`, {
        type: videoNoteMimeRef.current || 'video/webm',
      });
      const base64 = await readFileAsBase64(file);
      const res = await api.chatSendWaMedia(targetId, {
        base64,
        filename: file.name,
        mime: file.type,
        replyMessageId: replyTarget ? waMessageIdFromClientId(replyTarget.messageId) ?? undefined : undefined,
      });
      if (activeIdRef.current === targetId) {
        setMessages((current) => mergeMessages(current, [res.message]));
        setReplyTarget(null);
      }
      closeVideoNote();
      showToast('Pesan video singkat terkirim ke WhatsApp!', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengirim video singkat.', 'error');
    } finally {
      setSendingVideoNote(false);
    }
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      showToast('Geolokasi tidak didukung browser ini.', 'error');
      return;
    }
    setLocBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocLat(pos.coords.latitude.toFixed(6));
        setLocLng(pos.coords.longitude.toFixed(6));
        if (!locName.trim()) setLocName('Studio in.torma');
        setLocBusy(false);
      },
      () => {
        showToast('Izin lokasi ditolak atau gagal didapatkan.', 'error');
        setLocBusy(false);
      },
      { timeout: 8000 },
    );
  };

  const handleSendLocation = async (event: FormEvent) => {
    event.preventDefault();
    const id = activeIdRef.current;
    if (!id || !locLat.trim() || !locLng.trim() || sendingRich) return;
    setSendingRich(true);
    try {
      const res = await api.chatSendWaLocation(id, {
        latitude: locLat.trim(),
        longitude: locLng.trim(),
        name: locName.trim(),
        address: locAddress.trim(),
      });
      setMessages((current) => mergeMessages(current, [res.message]));
      setLocationModalOpen(false);
      setLocLat('');
      setLocLng('');
      setLocName('');
      setLocAddress('');
      showToast('Pin lokasi terkirim ke WhatsApp.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengirim lokasi.', 'error');
    } finally {
      setSendingRich(false);
    }
  };

  const stopCamera = useCallback(() => {
    if (cameraStreamRef.current) {
      for (const t of cameraStreamRef.current.getTracks()) t.stop();
      cameraStreamRef.current = null;
    }
    setCameraOpen(false);
    setCameraError('');
  }, []);

  const openCamera = async () => {
    setAttachMenuOpen(false);
    setCameraError('');
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      cameraStreamRef.current = stream;
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        await cameraVideoRef.current.play().catch(() => undefined);
      }
    } catch {
      setCameraError('Akses kamera ditolak atau tidak tersedia di perangkat ini.');
    }
  };

  const captureCameraPhoto = () => {
    const video = cameraVideoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `kamera-${Date.now()}.jpg`, { type: 'image/jpeg' });
        stopCamera();
        void handleAttachFile(file);
      },
      'image/jpeg',
      0.88,
    );
  };

  const handleSendWaContact = async (contact: WaContact) => {
    const id = activeIdRef.current;
    if (!id || sendingRich) return;
    setSendingRich(true);
    try {
      const res = await api.chatSendWaContact(id, {
        contactName: contact.display_name || formatWaDisplay(contact.wa),
        contactPhone: contact.wa,
      });
      setMessages((current) => mergeMessages(current, [res.message]));
      setContactModalOpen(false);
      showToast('Kartu kontak terkirim ke WhatsApp.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengirim kontak.', 'error');
    } finally {
      setSendingRich(false);
    }
  };

  const handleSendWaPoll = async (event: FormEvent) => {
    event.preventDefault();
    const id = activeIdRef.current;
    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!id || sendingRich || !pollQuestion.trim() || cleanOpts.length < 2) return;
    setSendingRich(true);
    try {
      const res = await api.chatSendWaPoll(id, {
        question: pollQuestion.trim(),
        options: cleanOpts,
        maxAnswer: pollMaxAnswer,
      });
      setMessages((current) => mergeMessages(current, [res.message]));
      setPollModalOpen(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      setPollMaxAnswer(1);
      showToast('Polling terkirim ke WhatsApp.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengirim polling.', 'error');
    } finally {
      setSendingRich(false);
    }
  };

  const handleSendEvent = async (event: FormEvent) => {
    event.preventDefault();
    const id = activeIdRef.current;
    if (!id || !eventTitle.trim()) return;
    const lines = [
      `📅 Acara: ${eventTitle.trim()}`,
      eventDate.trim() ? `🕒 Waktu: ${eventDate.trim()}` : '',
      eventLocation.trim() ? `📍 Lokasi: ${eventLocation.trim()}` : '',
    ].filter(Boolean);
    setEventModalOpen(false);
    setEventTitle('');
    setEventDate('');
    setEventLocation('');
    handleComposerChange(lines.join('\n'));
    showToast('Draf acara siap — tekan Enter untuk mengirim.', 'info');
  };

  const toggleSelectMessage = (messageId: string) => {
    setSelectedIds((prev) =>
      prev.includes(messageId) ? prev.filter((id) => id !== messageId) : [...prev, messageId],
    );
  };

  const copySelectedMessages = async () => {
    const picked = timelineMessages
      .filter((m) => selectedIds.includes(m.id) && !m.deleted_at)
      .map((m) => m.body)
      .filter(Boolean)
      .join('\n\n');
    if (!picked) return;
    const res = await copyText(picked);
    if (res.ok) showToast(`${selectedIds.length} pesan disalin.`, 'success');
    else showToast(copyFailureMessage('menyalin pesan terpilih', res), 'error');
    setSelectMode(false);
    setSelectedIds([]);
  };

  const deleteSelectedMessages = async () => {
    if (!activeIdRef.current || selectedIds.length === 0) return;
    const targets = timelineMessages.filter((m) => selectedIds.includes(m.id));
    for (const msg of targets) {
      await handleDeleteMessage(msg, msg.sender === senderRole);
    }
    setSelectMode(false);
    setSelectedIds([]);
  };

  const startReply = (message: ChatMessage) => {
    const author =
      message.sender_name || (message.sender === 'studio' ? 'Studio in.torma' : 'Pelanggan');
    const parsed = message.body ? parseReplyQuote(message.body) : null;
    const text =
      parsed?.body ||
      message.body ||
      (message.attachment ? `Lampiran: ${message.attachment.name}` : '');
    const target: ReplyTarget = { messageId: message.id, author, text };
    setReplyTarget(target);
    setActionMessageId(null);
    const quoteOverhead = formatReplyQuote(target, 'x').length - 1;
    const maxForQuote = Math.max(200, MESSAGE_BODY_MAX - quoteOverhead);
    if (composerRef.current.length > maxForQuote) {
      handleComposerChange(composerRef.current.slice(0, maxForQuote));
    }
    requestAnimationFrame(() => {
      const element = textareaRef.current;
      if (!element) return;
      element.focus();
      const end = element.value.length;
      element.setSelectionRange(end, end);
    });
  };

  const copyMessage = async (message: ChatMessage) => {
    const text =
      message.body || (message.attachment ? `Lampiran: ${message.attachment.name}` : '');
    if (!text) return;
    setActionMessageId(null);
    const result = await copyText(text);
    if (result.ok) showToast('Pesan disalin.', 'success');
    else showToast(copyFailureMessage('menyalin pesan', result), 'error');
  };

  const copyNumber = async (wa: string) => {
    const result = await copyText(formatWaDisplay(wa));
    if (result.ok) showToast('Nomor WhatsApp disalin.', 'success');
    else showToast(copyFailureMessage('menyalin nomor WhatsApp', result), 'error');
  };

  const handleBubbleClick = (event: ReactMouseEvent<HTMLDivElement>, messageId: string) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('a, button')) return;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(hover: hover)').matches) return;
    }
    setActionMessageId((current) => (current === messageId ? null : messageId));
  };

  const applyQuickReply = (template: string) => {
    handleComposerChange(template);
    requestAnimationFrame(() => {
      const element = textareaRef.current;
      if (!element) return;
      element.focus();
      element.setSelectionRange(template.length, template.length);
    });
  };

  const insertEmoji = (emoji: string) => {
    const element = textareaRef.current;
    const current = composerRef.current;
    const start =
      element && typeof element.selectionStart === 'number' ? element.selectionStart : current.length;
    const end =
      element && typeof element.selectionEnd === 'number' ? element.selectionEnd : current.length;
    const nextValue = (current.slice(0, start) + emoji + current.slice(end)).slice(
      0,
      maxComposerLengthRef.current,
    );
    handleComposerChange(nextValue);
    const caret = Math.min(maxComposerLengthRef.current, start + emoji.length);
    requestAnimationFrame(() => {
      const node = textareaRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(caret, caret);
    });
  };

  const closeThreadSearch = () => {
    setThreadSearchOpen(false);
    setThreadQuery('');
    setThreadMatchIndex(0);
  };

  const toggleThreadSearch = () => {
    if (threadSearchOpen) {
      closeThreadSearch();
      return;
    }
    setThreadSearchOpen(true);
  };

  const stepThreadMatch = (delta: number) => {
    const total = threadMatches.length;
    if (total === 0) return;
    setThreadMatchIndex((current) => {
      const normalized = ((current % total) + total) % total;
      return (((normalized + delta) % total) + total) % total;
    });
  };

  useEffect(() => {
    const nextPins = loadPinnedConversationIds(storage, scope);
    const nextDrafts = loadChatDrafts(storage, scope);
    setPinnedIds(nextPins);
    draftsRef.current = nextDrafts;
    setDrafts(nextDrafts);
  }, [storage, scope]);

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    setListError('');
    void (async () => {
      try {
        let list = await loadConversations();
        if (mode === 'customer' && list.length === 0 && customerWa) {
          await api.chatOpen({ customerWa }).catch(() => undefined);
          list = await loadConversations();
        }
        if (!active) return;
        const requested =
          initialConversationId && list.some((item) => item.id === initialConversationId)
            ? initialConversationId
            : null;
        // Di ponsel pengguna melihat daftar dulu (seperti WhatsApp); percakapan
        // pertama hanya dibuka otomatis di layar lebar atau lewat tautan langsung.
        const desktop =
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(min-width: 1024px)').matches;
        const target =
          requested ?? activeIdRef.current ?? (desktop ? (list[0]?.id ?? null) : null);
        if (target) {
          if (target !== activeIdRef.current || !loadedRef.current) {
            await openConversation(target);
          }
          loadedRef.current = true;
        }
        // Perbaiki nama placeholder ("Pelanggan WA") otomatis sekali saat admin membuka inbox.
        if (
          mode === 'admin' &&
          !autoSyncedRef.current &&
          list.some((c) => isPlaceholderName(c.customer_name) && !c.wa_name)
        ) {
          autoSyncedRef.current = true;
          let alreadyDone = false;
          try {
            alreadyDone = window.sessionStorage.getItem('intorma.chat.autosync.done') === '1';
            if (!alreadyDone) window.sessionStorage.setItem('intorma.chat.autosync.done', '1');
          } catch {
            // abaikan
          }
          if (!alreadyDone) {
            void api
              .chatWaSync(false)
              .then(() => loadConversations())
              .catch(() => undefined);
          }
        }
      } catch (error) {
        if (!active) return;
        setListError(error instanceof Error ? error.message : 'Gagal memuat daftar percakapan.');
      } finally {
        if (active) setLoadingList(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [customerWa, mode, loadConversations, openConversation, initialConversationId]);

  useEffect(() => {
    if (mode !== 'admin' || sidebarTab !== 'contacts') return;
    void loadWaContacts(false);
  }, [mode, sidebarTab, loadWaContacts]);

  useEffect(() => {
    if (mode !== 'admin') return;
    if (sidebarTab === 'status') {
      void loadWaStatuses(true);
      return;
    }
    // Muat Snap di latar belakang saat waktu luang agar pembukaan Inbox Studio tetap instan.
    const t = window.setTimeout(() => void loadWaStatuses(false), 4500);
    return () => window.clearTimeout(t);
  }, [mode, sidebarTab, loadWaStatuses]);

  useEffect(() => {
    if (!statusViewer || statusViewer.paused || statusViewer.showViewers) return;
    const current = statusViewer.items[statusViewer.index];
    if (!current || current.media_kind === 'video') return;
    setStatusProgress(0);
    const stepMs = 100;
    const durationMs = 5000;
    let elapsed = 0;
    const timer = window.setInterval(() => {
      elapsed += stepMs;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setStatusProgress(pct);
      if (elapsed >= durationMs) {
        window.clearInterval(timer);
        setStatusViewer((prev) => {
          if (!prev) return null;
          if (prev.index + 1 >= prev.items.length) return null;
          return { ...prev, index: prev.index + 1, showViewers: false };
        });
      }
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [statusViewer?.items, statusViewer?.index, statusViewer?.paused, statusViewer?.showViewers]);

  useEffect(() => {
    setEditingName(false);
    setDraftName(activeConversation ? displayConversationName(activeConversation, mode) : '');
  }, [activeConversation?.id, mode]);

  useEffect(() => {
    if (!initialConversationId) return;
    const exists = conversations.some((item) => item.id === initialConversationId);
    if (exists && initialConversationId !== activeIdRef.current) {
      void openConversation(initialConversationId);
    }
  }, [conversations, initialConversationId, openConversation]);

  const updateConversationMeta = useCallback(
    async (
      conversation: ChatConversation,
      patch: {
        archived?: boolean;
        mutedUntil?: string | null;
        pinned?: boolean;
        assignedTo?: string;
        manualUnread?: boolean;
        favorite?: boolean;
        listLabel?: string;
      },
      successMsg?: string,
    ) => {
      setChatMenuId(null);
      setChatMenuSub('none');
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversation.id
            ? {
                ...c,
                ...(patch.archived !== undefined ? { archived: patch.archived } : {}),
                ...(patch.mutedUntil !== undefined ? { muted_until: patch.mutedUntil } : {}),
                ...(patch.pinned !== undefined ? { pinned: patch.pinned } : {}),
                ...(patch.assignedTo !== undefined ? { assigned_to: patch.assignedTo } : {}),
                ...(patch.manualUnread !== undefined
                  ? {
                      manual_unread: patch.manualUnread,
                      ...(patch.manualUnread === false ? { unread_count: 0 } : {}),
                    }
                  : {}),
                ...(patch.favorite !== undefined ? { favorite: patch.favorite } : {}),
                ...(patch.listLabel !== undefined ? { list_label: patch.listLabel } : {}),
              }
            : c,
        ),
      );
      if (patch.pinned !== undefined) {
        const isLocalPinned = pinnedSet.has(conversation.id);
        if (patch.pinned !== isLocalPinned) {
          setPinnedIds((curr) => {
            const next = togglePinnedId(curr, conversation.id);
            const storage = getBrowserStorage();
            if (storage) savePinnedConversationIds(storage, scope, next);
            return next;
          });
        }
      }
      if (
        (patch.manualUnread === true || patch.archived === true) &&
        activeIdRef.current === conversation.id
      ) {
        setActiveId(null);
        setMobileThread(false);
      }
      try {
        await api.chatUpdateMeta(conversation.id, patch);
        announceNotificationsChanged();
        if (successMsg) showToast(successMsg, 'success');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Gagal memperbarui obrolan.', 'error');
        void loadConversations().catch(() => undefined);
      }
    },
    [loadConversations, pinnedSet, scope, showToast],
  );

  const runConfirmChatAction = async () => {
    const target = confirmChatAction;
    if (!target || runningChatAction) return;
    setRunningChatAction(true);
    try {
      if (target.kind === 'clear') {
        await api.chatClearMessages(target.conversation.id);
        if (activeIdRef.current === target.conversation.id) {
          setMessages([]);
        }
        await loadConversations().catch(() => undefined);
        showToast('Seluruh pesan di obrolan dibersihkan.', 'success');
      } else {
        await api.chatDeleteConversation(target.conversation.id);
        if (activeIdRef.current === target.conversation.id) {
          setActiveId(null);
          setMessages([]);
          setMobileThread(false);
        }
        setConversations((prev) => prev.filter((c) => c.id !== target.conversation.id));
        showToast('Obrolan dihapus dari inbox.', 'success');
      }
      setConfirmChatAction(null);
      announceNotificationsChanged();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal memproses aksi obrolan.', 'error');
    } finally {
      setRunningChatAction(false);
    }
  };

  useEffect(() => {
    if (!chatMenuId) return;
    const onPointerDown = (event: PointerEvent) => {
      const wrap = chatMenuWrapRef.current;
      if (wrap && event.target instanceof Node && wrap.contains(event.target)) return;
      setChatMenuId(null);
      setChatMenuSub('none');
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [chatMenuId]);

  useEffect(() => {
    let active = true;
    let ticking = false;
    const tick = async () => {
      if (document.visibilityState !== 'visible' || ticking) return;
      ticking = true;
      try {
        const id = activeIdRef.current;
        if (!id) {
          await loadConversations().catch(() => undefined);
          return;
        }
        const prevConv = conversationsRef.current.find((c) => c.id === id);
        const wasUnread = Boolean(
          prevConv && (prevConv.unread_count > 0 || prevConv.manual_unread),
        );
        const [updates] = await Promise.all([
          api.chatUpdates(id, authWa),
          loadConversations().catch(() => undefined),
        ]);
        if (!active || activeIdRef.current !== id) return;
        const freshCount = updates.messages.filter(
          (message) =>
            !messagesRef.current.some(
              (existing) =>
                existing.id === message.id ||
                (message.client_message_id &&
                  existing.client_message_id === message.client_message_id),
            ),
        ).length;
        if (freshCount > 0 && !stickToBottom.current) {
          setUnseenCount((count) => count + freshCount);
        }
        setMessages((current) => mergeMessages(current, updates.messages));
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === id
              ? {
                  ...conversation,
                  unread_count: 0,
                  manual_unread: false,
                  last_message: updates.conversation.last_message,
                  last_sender: updates.conversation.last_sender,
                  last_message_at: updates.conversation.last_message_at,
                  peer_last_read_at: updates.conversation.peer_last_read_at ?? conversation.peer_last_read_at,
                  last_seen_at: updates.conversation.last_seen_at ?? conversation.last_seen_at,
                  presence_state: updates.conversation.presence_state ?? conversation.presence_state,
                  presence_updated_at: updates.conversation.presence_updated_at ?? conversation.presence_updated_at,
                }
              : conversation,
          ),
        );
        setLastSyncedAt(Date.now());
        setSyncFailed(false);
        // Hanya kirim POST /read & refresh badge ketika memang ada pesan baru atau unread nyata.
        if (
          freshCount > 0 ||
          wasUnread ||
          updates.conversation.unread_count > 0 ||
          updates.conversation.manual_unread
        ) {
          await api.chatMarkRead(id, authWa).catch(() => undefined);
          announceNotificationsChanged();
        }
      } catch {
        // Polling bersifat best-effort; thread tetap dapat dikirim/di-refresh manual.
        if (active) setSyncFailed(true);
      } finally {
        ticking = false;
      }
    };
    // Realtime opsional belum aktif (tanpa kredensial Ably); polling terukur 10 detik
    // hanya saat tab terlihat, plus refetch langsung saat tab kembali aktif.
    const timer = window.setInterval(() => void tick(), POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [activeId, authWa, loadConversations]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    if (stickToBottom.current) element.scrollTop = element.scrollHeight;
  }, [timelineMessages]);

  useEffect(() => {
    if (threadMatches.length === 0) {
      if (threadMatchIndex !== 0) setThreadMatchIndex(0);
      return;
    }
    if (threadMatchIndex >= threadMatches.length) setThreadMatchIndex(0);
  }, [threadMatches.length, threadMatchIndex]);

  useEffect(() => {
    if (!activeMatchId) return;
    const container = scrollRef.current;
    if (!container) return;
    const node = container.querySelector<HTMLElement>(`[data-message-id="${activeMatchId}"]`);
    if (node) node.scrollIntoView({ block: 'center' });
  }, [activeMatchId]);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(TEXTAREA_MAX_HEIGHT, Math.max(44, element.scrollHeight))}px`;
  }, [composer, activeId, mobileThread]);

  useEffect(() => {
    if (!threadSearchOpen) return;
    const frame = requestAnimationFrame(() => {
      threadSearchRef.current?.focus();
      threadSearchRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [threadSearchOpen]);

  useEffect(() => {
    if (!menuMessageId) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[role="menu"]') || target?.closest('[aria-label="Menu pesan"]')) return;
      setMenuMessageId(null);
      setMenuEmojiExpanded(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [menuMessageId]);

  useEffect(() => {
    if (!attachMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const wrap = attachMenuWrapRef.current;
      if (wrap && event.target instanceof Node && wrap.contains(event.target)) return;
      setAttachMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [attachMenuOpen]);

  useEffect(
    () => () => {
      if (cameraStreamRef.current) {
        for (const t of cameraStreamRef.current.getTracks()) t.stop();
        cameraStreamRef.current = null;
      }
      if (voiceStreamRef.current) {
        for (const t of voiceStreamRef.current.getTracks()) t.stop();
        voiceStreamRef.current = null;
      }
      if (voiceTimerRef.current) window.clearInterval(voiceTimerRef.current);
      if (voiceRafRef.current) cancelAnimationFrame(voiceRafRef.current);
      if (voiceCtxRef.current) void voiceCtxRef.current.close().catch(() => undefined);
      if (videoNoteStreamRef.current) {
        for (const t of videoNoteStreamRef.current.getTracks()) t.stop();
        videoNoteStreamRef.current = null;
      }
      if (videoNoteTimerRef.current) window.clearInterval(videoNoteTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!emojiOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const wrap = emojiWrapRef.current;
      if (wrap && event.target instanceof Node && wrap.contains(event.target)) return;
      setEmojiOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [emojiOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        // Dialog lain (mis. palet perintah AdminShell) tetap pemilik Ctrl+K saat terbuka.
        if (document.querySelector('[aria-modal="true"]')) return;
        event.preventDefault();
        // AdminShell juga mendengar Ctrl+K di window; klaim pintasan agar palet
        // perintah tidak ikut terbuka dan merebut fokus dari pencarian inbox.
        event.stopImmediatePropagation();
        const desktop = window.matchMedia('(min-width: 1024px)').matches;
        if (desktop || !mobileThread) {
          listSearchRef.current?.focus();
          listSearchRef.current?.select();
        } else if (activeIdRef.current) {
          setThreadSearchOpen(true);
        }
        return;
      }
      const key = event.key.toLowerCase();
      const targetEl = event.target as HTMLElement | null;
      const typing = Boolean(
        targetEl &&
          (targetEl.tagName === 'INPUT' ||
            targetEl.tagName === 'TEXTAREA' ||
            targetEl.isContentEditable),
      );

      // Ctrl+Alt+N: chat baru · Ctrl+Shift+F: cari dalam percakapan · Ctrl+Alt+P: sematkan
      // Ctrl+Alt+I: info kontak · Ctrl+Alt+E: tutup/buka obrolan · Ctrl+Alt+S: sinkron WA
      // Ctrl+Shift+U: saring belum dibaca · Ctrl+Alt+/: cari chat
      if ((event.metaKey || event.ctrlKey) && event.altKey) {
        if (key === 'n' && mode === 'admin') {
          event.preventDefault();
          setNewChatOpen(true);
          return;
        }
        if (key === 'p' && activeIdRef.current) {
          event.preventDefault();
          togglePin(activeIdRef.current);
          return;
        }
        if (key === 'i' && activeIdRef.current) {
          event.preventDefault();
          setDetailsOpen((open) => !open);
          return;
        }
        if (key === 'e' && mode === 'admin' && activeConversationRef.current) {
          event.preventDefault();
          void toggleConversationStatus();
          return;
        }
        if (key === 's' && mode === 'admin') {
          event.preventDefault();
          void syncAllWa(true, false);
          return;
        }
        if (event.key === '/') {
          event.preventDefault();
          listSearchRef.current?.focus();
          listSearchRef.current?.select();
          return;
        }
        if (event.key === ']' || event.key === '[') {
          if (!visibleConversations.length) return;
          event.preventDefault();
          const idx = visibleConversations.findIndex((c) => c.id === activeIdRef.current);
          const delta = event.key === ']' ? 1 : -1;
          const nextIdx =
            idx < 0
              ? delta > 0
                ? 0
                : visibleConversations.length - 1
              : (idx + delta + visibleConversations.length) % visibleConversations.length;
          const next = visibleConversations[nextIdx];
          if (next) void openConversation(next.id);
          return;
        }
      }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && !event.altKey) {
        if (key === 'f' && activeIdRef.current) {
          event.preventDefault();
          setThreadSearchOpen(true);
          return;
        }
        if (key === 'u') {
          event.preventDefault();
          setFilter((prev) => (prev === 'unread' ? 'all' : 'unread'));
          return;
        }
      }
      if ((event.metaKey || event.ctrlKey) && event.altKey && key === 'm') {
        event.preventDefault();
        setViewMode((prev) => (prev === 'maximized' ? 'normal' : 'maximized'));
        return;
      }
      if (!typing && !event.metaKey && !event.ctrlKey && !event.altKey && event.key === '?') {
        event.preventDefault();
        setShortcutsOpen((open) => !open);
        return;
      }
      if (event.key === 'Escape') {
        if (lightboxMessageId) {
          setLightboxMessageId(null);
          setLightboxZoom(1);
          return;
        }
        if (profilePhoto) {
          setProfilePhoto(null);
          setProfilePhotoZoom(1);
          return;
        }
        if (statusViewer) {
          setStatusViewer(null);
          return;
        }
        if (createStatusOpen) {
          setCreateStatusOpen(false);
          return;
        }
        if (stickerPreviewMessage) {
          setStickerPreviewMessage(null);
          return;
        }
        if (waMediaDraft) {
          clearWaMediaDraft();
          return;
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (cameraOpen) {
          stopCamera();
          return;
        }
        if (videoNoteOpen) {
          closeVideoNote();
          return;
        }
        if (locationModalOpen) {
          setLocationModalOpen(false);
          return;
        }
        if (voiceStatus !== 'idle') {
          discardVoice();
          return;
        }
        if (contactModalOpen) {
          setContactModalOpen(false);
          return;
        }
        if (pollModalOpen) {
          setPollModalOpen(false);
          return;
        }
        if (eventModalOpen) {
          setEventModalOpen(false);
          return;
        }
        if (attachMenuOpen) {
          setAttachMenuOpen(false);
          return;
        }
        if (infoMessage) {
          setInfoMessage(null);
          return;
        }
        if (editingMessage) {
          setEditingMessage(null);
          return;
        }
        if (forwardMessage) {
          setForwardMessage(null);
          return;
        }
        // Dialog modal (mis. palet perintah) menutup dirinya sendiri lebih dulu.
        if (document.querySelector('[aria-modal="true"]')) return;
        if (menuMessageId) {
          setMenuMessageId(null);
          setMenuEmojiExpanded(false);
          return;
        }
        if (chatMenuId) {
          setChatMenuId(null);
          setChatMenuSub('none');
          return;
        }
        if (confirmChatAction) {
          setConfirmChatAction(null);
          return;
        }
        if (selectMode) {
          setSelectMode(false);
          setSelectedIds([]);
          return;
        }
        if (emojiOpen) {
          setEmojiOpen(false);
          return;
        }
        if (replyTarget) {
          setReplyTarget(null);
          return;
        }
        if (detailsOpen) {
          setDetailsOpen(false);
          return;
        }
        if (threadSearchOpen) {
          setThreadSearchOpen(false);
          setThreadQuery('');
          setThreadMatchIndex(0);
          return;
        }
        if (newChatOpen) {
          setNewChatOpen(false);
          return;
        }
        if (query) {
          setQuery('');
          return;
        }
        if (actionMessageId) {
          setActionMessageId(null);
          return;
        }
        // Perilaku WhatsApp Web: setelah overlay & pencarian bersih, Esc menutup obrolan aktif.
        if (activeIdRef.current) {
          activeIdRef.current = null;
          setActiveId(null);
          setMobileThread(false);
        } else if (viewMode === 'maximized') {
          setViewMode('normal');
        }
        return;
      }
      if (statusViewer && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        setStatusProgress(0);
        setStatusViewer((prev) => {
          if (!prev) return null;
          const nextIdx =
            event.key === 'ArrowRight'
              ? Math.min(prev.items.length - 1, prev.index + 1)
              : Math.max(0, prev.index - 1);
          return { ...prev, index: nextIdx, showViewers: false };
        });
        return;
      }
      if (lightboxMessageId && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        if (mediaItems.length > 0 && lightboxIndex >= 0) {
          const delta = event.key === 'ArrowRight' ? 1 : -1;
          const next = (lightboxIndex + delta + mediaItems.length) % mediaItems.length;
          setLightboxMessageId(mediaItems[next].id);
          setLightboxZoom(1);
        }
        return;
      }
      if (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        if (!visibleConversations.length) return;
        event.preventDefault();
        const index = visibleConversations.findIndex(
          (conversation) => conversation.id === activeIdRef.current,
        );
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        const nextIndex =
          index < 0
            ? delta > 0
              ? 0
              : visibleConversations.length - 1
            : (index + delta + visibleConversations.length) % visibleConversations.length;
        const next = visibleConversations[nextIndex];
        if (next) void openConversation(next.id);
      }
    };
    // Fase capture: pintasan inbox harus menang atas listener window AdminShell
    // yang mendaftar lebih dulu dan membuka palet perintah pada Ctrl+K.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    mode,
    emojiOpen,
    menuMessageId,
    chatMenuId,
    confirmChatAction,
    selectMode,
    replyTarget,
    detailsOpen,
    threadSearchOpen,
    newChatOpen,
    shortcutsOpen,
    cameraOpen,
    stopCamera,
    videoNoteOpen,
    closeVideoNote,
    locationModalOpen,
    voiceStatus,
    discardVoice,
    contactModalOpen,
    pollModalOpen,
    eventModalOpen,
    attachMenuOpen,
    profilePhoto,
    statusViewer,
    createStatusOpen,
    lightboxMessageId,
    lightboxIndex,
    mediaItems,
    stickerPreviewMessage,
    waMediaDraft,
    infoMessage,
    editingMessage,
    forwardMessage,
    query,
    actionMessageId,
    mobileThread,
    viewMode,
    visibleConversations,
    openConversation,
    syncAllWa,
  ]);

  useEffect(() => {
    return () => {
      if (attachmentRef.current) URL.revokeObjectURL(attachmentRef.current.previewUrl);
      for (const item of outboxRef.current) {
        if (item.attachment) URL.revokeObjectURL(item.attachment.previewUrl);
      }
    };
  }, []);

  return (
    <>
    {viewMode === 'minimized' && (
      <div
        role="region"
        aria-label="Dock Inbox Studio diminimalkan"
        className="fixed bottom-4 right-4 z-[55] flex items-center gap-2 rounded-full border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] py-1.5 pl-3.5 pr-1.5 text-[var(--v2-text-base)] shadow-[var(--v2-elevation-floating)] backdrop-blur-md"
      >
        <button
          type="button"
          onClick={() => setViewMode('normal')}
          className="flex items-center gap-2.5 text-left"
          title="Pulihkan Inbox Studio"
        >
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${
              syncFailed ? 'bg-[var(--v2-warning-fg)]' : 'bg-[var(--v2-success-fg)]'
            }`}
          />
          <span className="text-[12.5px] font-semibold tracking-[-0.01em]">
            {mode === 'admin' ? 'Inbox Studio' : 'Pesan'}
          </span>
          {filterCounts.unread > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--v2-success-fg)] px-1.5 font-mono text-[10px] font-bold tabular-nums text-[#080808]">
              {filterCounts.unread > 99 ? '99+' : filterCounts.unread}
            </span>
          )}
          {mode === 'admin' && filterCounts.unreplied > 0 && filterCounts.unread === 0 && (
            <span className="rounded-full border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--v2-warning-fg)]">
              {filterCounts.unreplied} blm balas
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setViewMode('normal')}
          aria-label="Pulihkan ukuran Inbox Studio"
          title="Pulihkan"
          className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-03)] hover:text-[var(--v2-text-base)]"
        >
          <Minimize2 aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => setViewMode('maximized')}
          aria-label="Maksimalkan Inbox Studio layar penuh"
          title="Maksimalkan (Ctrl+Alt+M)"
          className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-03)] hover:text-[var(--v2-text-base)]"
        >
          <Maximize2 aria-hidden="true" className="size-4" />
        </button>
      </div>
    )}
    <section
      aria-label="Percakapan"
      className={
        viewMode === 'minimized'
          ? 'hidden'
          : viewMode === 'maximized'
            ? 'fixed inset-0 z-[55] h-dvh w-screen overflow-hidden rounded-none border-0 bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-floating)]'
            : frameless
              ? `relative overflow-hidden bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] ${className}`
              : `relative overflow-hidden rounded-[var(--radius-lg)] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)] ${className}`
      }
    >
      <div
        className={`grid h-full min-h-0 grid-cols-1 ${
          mode === 'admin'
            ? sidebarCollapsed
              ? 'lg:grid-cols-[52px_minmax(0,1fr)]'
              : 'lg:grid-cols-[52px_304px_minmax(0,1fr)] xl:grid-cols-[52px_320px_minmax(0,1fr)]'
            : sidebarCollapsed
              ? 'lg:grid-cols-[minmax(0,1fr)]'
              : 'lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[348px_minmax(0,1fr)]'
        }`}
      >
        {mode === 'admin' && (
          <nav
            aria-label="Navigasi WhatsApp Studio"
            className="hidden min-h-0 flex-col items-center justify-between border-r-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] py-3 lg:flex"
          >
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSidebarTab('chats');
                  setPinnedOnly(false);
                  if (filter === 'closed') setFilter('all');
                }}
                aria-label="Obrolan"
                title="Obrolan"
                className={`relative grid size-9 place-items-center rounded-full transition-colors ${
                  sidebarTab === 'chats' && !pinnedOnly && filter !== 'closed'
                    ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                    : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <MessageCircle aria-hidden="true" className="size-5" />
                {filterCounts.unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--v2-success-fg)] px-1 font-mono text-[9px] font-bold text-[#080808]">
                    {filterCounts.unread > 99 ? '99+' : filterCounts.unread}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSidebarTab('status');
                  setPinnedOnly(false);
                  void loadWaStatuses(true);
                }}
                aria-label="Status / Snap WhatsApp"
                title="Status / Snap WhatsApp"
                className={`relative grid size-9 place-items-center rounded-full transition-colors ${
                  sidebarTab === 'status'
                    ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                    : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <StatusRing aria-hidden="true" className="size-5" />
                {waStatuses.length > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2 top-2 size-2 rounded-full bg-[var(--v2-success-fg)]"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('contacts')}
                aria-label="Kontak WhatsApp"
                title="Kontak WhatsApp"
                className={`grid size-9 place-items-center rounded-full transition-colors ${
                  sidebarTab === 'contacts'
                    ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                    : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <Users aria-hidden="true" className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSidebarTab('chats');
                  setPinnedOnly(false);
                  setFilter((f) => (f === 'archived' ? 'all' : 'archived'));
                }}
                aria-label="Obrolan diarsipkan"
                title="Obrolan diarsipkan"
                className={`relative grid size-9 place-items-center rounded-full transition-colors ${
                  sidebarTab === 'chats' && filter === 'archived'
                    ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                    : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <Archive aria-hidden="true" className="size-5" />
                {filterCounts.archived > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--v2-bg-layer-03)] px-1 font-mono text-[9px] text-[var(--v2-text-muted)]">
                    {filterCounts.archived}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSidebarTab('chats');
                  setPinnedOnly((p) => !p);
                }}
                aria-label="Obrolan disematkan"
                title="Obrolan disematkan"
                className={`grid size-9 place-items-center rounded-full transition-colors ${
                  pinnedOnly
                    ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-warning-fg)]'
                    : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <Star aria-hidden="true" className={`size-5 ${pinnedOnly ? '[&_path]:fill-current' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab((t) => (t === 'media' ? 'chats' : 'media'))}
                aria-label="Galeri media obrolan"
                title="Galeri media obrolan aktif"
                className={`relative grid size-9 place-items-center rounded-full transition-colors ${
                  sidebarTab === 'media'
                    ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                    : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <ImageIcon aria-hidden="true" className="size-5" />
                {mediaItems.length > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--v2-bg-layer-03)] px-1 font-mono text-[9.5px] tabular-nums text-[var(--v2-text-base)]">
                    {mediaItems.length > 99 ? '99+' : mediaItems.length}
                  </span>
                )}
              </button>
            </div>
            <div className="relative flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuickAssistantOpen((open) => !open)}
                aria-label="Aksi cepat studio"
                aria-expanded={quickAssistantOpen}
                title="Aksi cepat & template studio"
                className={`relative grid size-9 place-items-center rounded-full border-[0.5px] transition-colors ${
                  quickAssistantOpen
                    ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-03)]'
                    : 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-01)] hover:bg-[var(--v2-bg-layer-02)]'
                }`}
              >
                <span className="grid size-5 place-items-center rounded-full border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)]">
                  <span aria-hidden="true" className="size-2 rounded-full bg-[var(--v2-bg-accent)]" />
                </span>
              </button>
              {quickAssistantOpen && (
                <div
                  role="menu"
                  aria-label="Aksi cepat studio"
                  className="absolute bottom-12 left-12 z-40 w-56 rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-01)]/95 p-2 shadow-[var(--v2-elevation-floating)] backdrop-blur-md"
                >
                  <p className="px-2 pb-1.5 pt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                    Aksi Cepat Studio
                  </p>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setQuickAssistantOpen(false);
                      setSidebarTab('media');
                    }}
                    className="flex min-h-9 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[12px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                  >
                    <ImageIcon aria-hidden="true" className="size-3.5 text-[var(--v2-text-muted)]" />
                    <span>Galeri Media Aktif ({mediaItems.length})</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setQuickAssistantOpen(false);
                      setShortcutsOpen(true);
                    }}
                    className="flex min-h-9 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[12px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                  >
                    <CircleHelp aria-hidden="true" className="size-3.5 text-[var(--v2-text-muted)]" />
                    <span>Pintasan Keyboard (?)</span>
                  </button>
                  <AppLink
                    href="/admin/integrations"
                    onClick={() => setQuickAssistantOpen(false)}
                    className="flex min-h-9 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[12px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                  >
                    <ExternalLink aria-hidden="true" className="size-3.5 text-[var(--v2-text-accent)]" />
                    <span>Integration Center</span>
                  </AppLink>
                </div>
              )}
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                aria-label={sidebarCollapsed ? 'Tampilkan daftar obrolan' : 'Lipat daftar obrolan'}
                title={sidebarCollapsed ? 'Tampilkan daftar obrolan' : 'Lipat daftar obrolan'}
                className={`grid size-9 place-items-center rounded-full transition-colors ${
                  sidebarCollapsed
                    ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                    : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <Columns3 aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('minimized')}
                aria-label="Minimalkan Inbox Studio"
                title="Minimalkan ke sudut bawah"
                className="grid size-9 place-items-center rounded-full text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
              >
                <Minus aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode((v) => (v === 'maximized' ? 'normal' : 'maximized'))}
                aria-label={viewMode === 'maximized' ? 'Kembalikan ukuran normal' : 'Maksimalkan layar penuh'}
                title={viewMode === 'maximized' ? 'Kembalikan (Ctrl+Alt+M)' : 'Maksimalkan (Ctrl+Alt+M)'}
                className={`grid size-9 place-items-center rounded-full transition-colors ${
                  viewMode === 'maximized'
                    ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                    : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                {viewMode === 'maximized' ? (
                  <Minimize2 aria-hidden="true" className="size-4" />
                ) : (
                  <Maximize2 aria-hidden="true" className="size-4" />
                )}
              </button>
              <div className="my-0.5 h-px w-5 bg-[var(--v2-border-muted)]" />
              <button
                type="button"
                onClick={() => void syncAllWa(true, false)}
                disabled={syncingWa}
                aria-label="Sinkron WA"
                title="Sinkron kontak & chat WA"
                className="grid size-9 place-items-center rounded-full text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)] disabled:opacity-50"
              >
                <RefreshCw aria-hidden="true" className={`size-4 ${syncingWa ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                aria-label="Pintasan keyboard"
                title="Pintasan keyboard (?)"
                className="grid size-9 place-items-center rounded-full text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
              >
                <CircleHelp aria-hidden="true" className="size-4" />
              </button>
            </div>
          </nav>
        )}
        <aside
          aria-label="Daftar percakapan"
          className={`min-h-0 min-w-0 flex-col border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] lg:border-r-[0.5px] ${
            sidebarCollapsed ? 'lg:hidden' : ''
          } ${mobileThread ? 'hidden lg:flex' : 'flex'}`}
        >
          <div className="shrink-0 bg-[var(--v2-bg-base)]">
            <div className="flex h-14 items-center justify-between gap-2 px-3">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate font-display text-[17px] font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
                  {mode === 'admin'
                    ? sidebarTab === 'contacts'
                      ? 'Kontak WA'
                      : sidebarTab === 'status'
                        ? 'Status / Snap'
                        : sidebarTab === 'media'
                          ? 'Galeri Media'
                          : 'Inbox Studio'
                    : 'Pesan'}
                </h2>
                {mode === 'admin' && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border-[0.5px] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] ${
                      syncFailed
                        ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                        : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`size-1.5 rounded-full ${
                        syncFailed
                          ? 'bg-[var(--v2-warning-fg)]'
                          : lastSyncedAt
                            ? 'bg-[var(--v2-success-fg)]'
                            : 'bg-[var(--v2-text-faint)]'
                      }`}
                    />
                    WA
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {mode === 'admin' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setNewChatOpen((open) => !open)}
                      aria-label="Chat nomor baru"
                      aria-expanded={newChatOpen}
                      title="Mulai chat dengan nomor WhatsApp baru"
                      className={`inline-flex size-9 items-center justify-center rounded-[var(--radius-md)] transition-colors ${
                        newChatOpen
                          ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                          : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                      }`}
                    >
                      <Plus aria-hidden="true" className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void syncAllWa(true, false)}
                      disabled={syncingWa}
                      aria-label="Sinkronkan kontak dan chat WhatsApp"
                      title="Sinkronkan kontak, nama, foto, & chat WhatsApp"
                      className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2.5 text-[11px] font-medium text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-02)] disabled:opacity-50"
                    >
                      <RefreshCw
                        aria-hidden="true"
                        className={`size-3.5 ${syncingWa ? 'animate-spin' : ''}`}
                      />
                      <span className="hidden sm:inline">Sinkron</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => void refresh()}
                  disabled={refreshing}
                  aria-label="Muat ulang percakapan"
                  title="Muat ulang percakapan"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)] disabled:opacity-50"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  />
                </button>
              </div>
            </div>

            {mode === 'admin' && newChatOpen && (
              <form
                onSubmit={handleOpenNew}
                className="flex gap-1.5 border-t-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-3 py-2"
              >
                <label htmlFor="chat-new-wa" className="sr-only">
                  Nomor WhatsApp pelanggan
                </label>
                <input
                  id="chat-new-wa"
                  type="tel"
                  inputMode="tel"
                  autoFocus
                  value={newWa}
                  onChange={(event) => setNewWa(event.target.value)}
                  placeholder="0812… buka chat baru"
                  className="h-9 min-w-0 flex-1 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-[13px] text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)] focus:border-[var(--v2-border-focus)] focus-visible:outline-none"
                />
                <button
                  type="submit"
                  disabled={opening || !newWa.trim()}
                  aria-label="Buka percakapan pelanggan"
                  title="Buka percakapan dari nomor WhatsApp"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)] transition-colors hover:bg-[var(--v2-bg-button-contrast-hover)] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {opening ? (
                    <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <ArrowUp aria-hidden="true" className="size-4" />
                  )}
                </button>
              </form>
            )}
            {newError && (
              <p className="px-3 pb-2 text-[11px] text-[var(--v2-danger-fg)]">{newError}</p>
            )}

            <div className="px-3 pb-2">
              <div className="relative">
                <label htmlFor="chat-search" className="sr-only">
                  Cari percakapan
                </label>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--v2-text-faint)]"
                />
                <input
                  ref={listSearchRef}
                  id="chat-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={
                    mode === 'admin' && sidebarTab === 'contacts'
                      ? 'Cari kontak atau nomor…'
                      : 'Cari atau mulai chat baru…'
                  }
                  className="h-9 w-full min-w-0 rounded-full border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] pl-9 pr-12 text-[13px] text-[var(--v2-text-base)] transition-colors placeholder:text-[var(--v2-text-faint)] focus:border-[var(--v2-border-focus)] focus:bg-[var(--v2-bg-layer-02)] focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      listSearchRef.current?.focus();
                    }}
                    aria-label="Hapus pencarian"
                    title="Hapus pencarian"
                    className="absolute right-0 top-0 inline-flex size-9 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
                  >
                    <X aria-hidden="true" className="size-3.5" />
                  </button>
                ) : (
                  <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-[var(--radius-xs)] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--v2-text-faint)] sm:inline-block">
                    {shortcutHint}
                  </kbd>
                )}
              </div>
            </div>

            {mode === 'admin' && (
              <div
                role="tablist"
                aria-label="Mode daftar inbox"
                className="grid grid-cols-3 border-b-[0.5px] border-[var(--v2-border-muted)] px-3 lg:hidden"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'chats'}
                  onClick={() => setSidebarTab('chats')}
                  className={`inline-flex h-9 items-center justify-center gap-1 border-b-2 text-[11.5px] font-medium transition-colors ${
                    sidebarTab === 'chats'
                      ? 'border-[var(--v2-text-base)] text-[var(--v2-text-base)]'
                      : 'border-transparent text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                  }`}
                >
                  <MessageCircle aria-hidden="true" className="size-3.5" />
                  Obrolan
                  <span className="font-mono text-[9px] text-[var(--v2-text-faint)]">
                    {conversations.length}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'status'}
                  onClick={() => {
                    setSidebarTab('status');
                    void loadWaStatuses(true);
                  }}
                  className={`inline-flex h-9 items-center justify-center gap-1 border-b-2 text-[11.5px] font-medium transition-colors ${
                    sidebarTab === 'status'
                      ? 'border-[var(--v2-text-base)] text-[var(--v2-text-base)]'
                      : 'border-transparent text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                  }`}
                >
                  <StatusRing aria-hidden="true" className="size-3.5" />
                  Snap
                  {waStatuses.length > 0 && (
                    <span className="font-mono text-[9px] text-[var(--v2-success-fg)]">
                      {waStatuses.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'contacts'}
                  onClick={() => setSidebarTab('contacts')}
                  className={`inline-flex h-9 items-center justify-center gap-1 border-b-2 text-[11.5px] font-medium transition-colors ${
                    sidebarTab === 'contacts'
                      ? 'border-[var(--v2-text-base)] text-[var(--v2-text-base)]'
                      : 'border-transparent text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                  }`}
                >
                  <Users aria-hidden="true" className="size-3.5" />
                  Kontak
                  {waContacts.length > 0 && (
                    <span className="font-mono text-[9px] text-[var(--v2-text-faint)]">
                      {waContacts.length}
                    </span>
                  )}
                </button>
              </div>
            )}

            {(mode !== 'admin' || sidebarTab === 'chats') && (
              <div className="relative border-b-[0.5px] border-[var(--v2-border-muted)] px-3 py-1.5">
                <div
                  role="group"
                  aria-label="Saring percakapan"
                  className="oc-chat-scrollbar flex items-center gap-1.5 overflow-x-auto py-1 pr-1"
                >
                  {CHAT_FILTERS.map((item) => {
                    const showInline =
                      item.key === 'all' ||
                      item.key === 'unread' ||
                      filter === item.key ||
                      (mode !== 'admin' && item.key === 'open');
                    if (!showInline) return null;
                    const active = filter === item.key && !assignedOnly && !labelFilter;
                    const count = filterCounts[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setFilter(item.key);
                          if (item.key === 'all') {
                            setAssignedOnly(false);
                            setLabelFilter('');
                          }
                        }}
                        className={`relative inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border-[0.5px] px-2.5 text-[11px] font-medium transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] ${
                          active
                            ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)]'
                            : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                        }`}
                      >
                        <span>{item.label}</span>
                        <span
                          className={`font-mono text-[9px] tabular-nums ${
                            active
                              ? 'text-[var(--v2-text-inverse)]/75'
                              : item.key === 'unread' && count > 0
                                ? 'font-semibold text-[var(--v2-success-fg)]'
                                : 'text-[var(--v2-text-faint)]'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}

                  {mode === 'admin' && (
                    <button
                      type="button"
                      aria-pressed={assignedOnly}
                      onClick={() => setAssignedOnly((prev) => !prev)}
                      className={`relative inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border-[0.5px] px-2.5 text-[11px] font-medium transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] ${
                        assignedOnly
                          ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]'
                          : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                      }`}
                    >
                      <span>Ditugaskan</span>
                      {assignedCount > 0 && (
                        <span className="font-mono text-[9px] tabular-nums opacity-80">
                          {assignedCount}
                        </span>
                      )}
                    </button>
                  )}

                  {mode === 'admin' &&
                    availableLabels.slice(0, 4).map(([lbl, count]) => {
                      const active = labelFilter === lbl;
                      const meta = chatLabelColorMeta(lbl);
                      return (
                        <button
                          key={lbl}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setLabelFilter((prev) => (prev === lbl ? '' : lbl))}
                          className={`relative inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border-[0.5px] px-2.5 text-[11px] font-medium transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] ${
                            active
                              ? meta.badge
                              : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                          }`}
                        >
                          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${meta.dot}`} />
                          <span className="max-w-[96px] truncate">{lbl}</span>
                          {count > 0 && (
                            <span className="font-mono text-[9px] tabular-nums opacity-70">{count}</span>
                          )}
                        </button>
                      );
                    })}

                  <button
                    type="button"
                    aria-label="Filter lainnya"
                    aria-expanded={moreFiltersOpen}
                    title="Filter lainnya"
                    onClick={() => setMoreFiltersOpen((open) => !open)}
                    className={`relative inline-flex size-7 shrink-0 items-center justify-center rounded-full border-[0.5px] transition-colors before:absolute before:-inset-2 before:content-[''] ${
                      moreFiltersOpen
                        ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                        : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                    }`}
                  >
                    <ChevronDown aria-hidden="true" className="size-3.5" />
                  </button>
                </div>

                {moreFiltersOpen && (
                  <div
                    role="menu"
                    aria-label="Filter tambahan"
                    className="absolute right-3 top-full z-30 mt-1 w-52 rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-01)] p-1.5 shadow-[var(--v2-elevation-floating)]"
                  >
                    {CHAT_FILTERS.filter((item) => item.key !== 'all' && item.key !== 'unread').map(
                      (item) => {
                        const active = filter === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setFilter(active ? 'all' : item.key);
                              setMoreFiltersOpen(false);
                            }}
                            className={`flex min-h-8 w-full items-center justify-between rounded-[6px] px-2.5 text-[12px] transition-colors ${
                              active
                                ? 'bg-[var(--v2-bg-layer-03)] font-medium text-[var(--v2-text-base)]'
                                : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                            }`}
                          >
                            <span>{item.label}</span>
                            <span className="font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                              {filterCounts[item.key]}
                            </span>
                          </button>
                        );
                      },
                    )}
                    {(labelFilter || assignedOnly || filter !== 'all') && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setFilter('all');
                          setAssignedOnly(false);
                          setLabelFilter('');
                          setMoreFiltersOpen(false);
                        }}
                        className="mt-1 flex min-h-8 w-full items-center justify-center rounded-[6px] border-t-[0.5px] border-[var(--v2-border-muted)] pt-1 text-[11px] font-medium text-[var(--v2-text-accent)] hover:bg-[var(--v2-row-hover)]"
                      >
                        Reset semua filter
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="oc-chat-scrollbar min-h-0 flex-1 overflow-y-auto">
            {mode === 'admin' && sidebarTab === 'media' ? (
              <div className="space-y-3 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[12px] font-semibold text-[var(--v2-text-base)]">
                      {activeConversation
                        ? `Media · ${displayConversationName(activeConversation, mode)}`
                        : 'Galeri Media'}
                    </p>
                    <p className="font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                      {mediaItems.length} foto/video · {docItems.length} dokumen
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSidebarTab('chats')}
                    className="rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2 py-1 text-[11px] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
                  >
                    Tutup
                  </button>
                </div>
                {mediaItems.length === 0 && docItems.length === 0 ? (
                  <div className="rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-4 text-center text-[12px] text-[var(--v2-text-muted)]">
                    {activeConversation
                      ? 'Belum ada media pada pesan yang dimuat.'
                      : 'Pilih percakapan untuk melihat galeri media.'}
                  </div>
                ) : (
                  <>
                    {mediaItems.length > 0 && (
                      <div className="grid grid-cols-3 gap-1.5">
                        {mediaItems.map((m) => {
                          const url = m.attachment?.url ?? '';
                          const isVid = m.attachment?.mime?.toLowerCase().startsWith('video/');
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setLightboxMessageId(m.id);
                                setLightboxZoom(1);
                              }}
                              title={m.attachment?.name || 'Lihat media'}
                              className="group/gal relative aspect-square overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]"
                            >
                              {isVid ? (
                                <video
                                  src={url}
                                  muted
                                  preload="metadata"
                                  className="size-full object-cover"
                                />
                              ) : (
                                <img
                                  src={url}
                                  alt={m.attachment?.name || 'Media'}
                                  loading="lazy"
                                  className="size-full object-cover transition-transform duration-150 group-hover/gal:scale-105"
                                />
                              )}
                              {isVid && (
                                <span
                                  aria-hidden="true"
                                  className="absolute bottom-1 right-1 grid size-5 place-items-center rounded-full bg-black/70 text-white"
                                >
                                  <Play className="size-2.5" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {docItems.length > 0 && (
                      <div className="space-y-1 pt-1">
                        <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                          Dokumen &amp; Audio
                        </p>
                        {docItems.slice(0, 12).map((m) => (
                          <a
                            key={m.id}
                            href={m.attachment?.url ?? '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-2.5 py-2 text-[11px] text-[var(--v2-text-base)] hover:bg-[var(--v2-bg-layer-02)]"
                          >
                            <FileText aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-muted)]" />
                            <span className="min-w-0 flex-1 truncate">
                              {m.attachment?.name || 'Berkas'}
                            </span>
                            <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-[var(--v2-text-faint)]">
                              {m.attachment?.size ? formatFileSize(m.attachment.size) : ''}
                            </span>
                          </a>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : mode === 'admin' && sidebarTab === 'status' ? (
              <div className="space-y-3 p-3">
                <div className="flex items-center gap-2 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (ownStatuses.length > 0) {
                        setStatusProgress(0);
                        setStatusViewer({
                          items: [...ownStatuses].reverse(),
                          index: 0,
                          paused: false,
                          showViewers: false,
                        });
                      } else {
                        setCreateStatusOpen(true);
                      }
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      className={`relative grid size-11 shrink-0 place-items-center rounded-full p-[2px] ${
                        ownStatuses.length > 0
                          ? 'ring-2 ring-[var(--v2-success-fg)]'
                          : 'ring-1 ring-[var(--v2-border-base)]'
                      }`}
                    >
                      <WaAvatar name="Studio in.torma" sizeClass="size-10" textClass="text-[10px]" highlighted />
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-[var(--v2-success-fg)] text-[#080808]"
                      >
                        <Plus className="size-2.5" />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-[var(--v2-text-base)]">
                        Status saya
                      </span>
                      <span className="block truncate text-[11px] text-[var(--v2-text-muted)]">
                        {ownStatuses.length > 0
                          ? `${ownStatuses.length} Snap aktif · klik untuk lihat`
                          : 'Klik untuk buat Snap WhatsApp'}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateStatusOpen(true)}
                    aria-label="Buat Snap baru"
                    title="Buat Snap baru"
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)] hover:bg-[var(--v2-bg-button-contrast-hover)]"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between px-1">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                    Pembaruan terbaru
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadWaStatuses(true)}
                    disabled={loadingStatuses}
                    className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)] disabled:opacity-50"
                  >
                    <RefreshCw aria-hidden="true" className={`size-3 ${loadingStatuses ? 'animate-spin' : ''}`} />
                    Segarkan
                  </button>
                </div>

                {loadingStatuses && waStatuses.length === 0 ? (
                  <LoadingSkeleton rows={3} />
                ) : contactStatusGroups.length > 0 ? (
                  <ul className="divide-y divide-[var(--v2-border-muted)]/60 overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)]">
                    {contactStatusGroups.map((group) => {
                      const latest = group.items[group.items.length - 1];
                      return (
                        <li key={group.authorWa || group.authorName}>
                          <button
                            type="button"
                            onClick={() => {
                              setStatusProgress(0);
                              setStatusViewer({
                                items: group.items,
                                index: 0,
                                paused: false,
                                showViewers: false,
                              });
                            }}
                            className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-[var(--v2-row-hover)]"
                          >
                            <span className="rounded-full p-[2px] ring-2 ring-[var(--v2-success-fg)]">
                              <WaAvatar
                                name={group.authorName}
                                src={group.avatarUrl}
                                sizeClass="size-10"
                                textClass="text-[10px]"
                              />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-semibold text-[var(--v2-text-base)]">
                                {group.authorName}
                              </span>
                              <span className="block truncate font-mono text-[10px] text-[var(--v2-text-faint)]">
                                {relativeTimeLabel(latest.created_at)} · {group.items.length} Snap
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="rounded-[8px] border-[0.5px] border-dashed border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)]/60 p-4 text-center">
                    <StatusRing aria-hidden="true" className="mx-auto size-6 text-[var(--v2-text-faint)]" />
                    <p className="mt-2 text-xs font-medium text-[var(--v2-text-base)]">
                      Belum ada Snap masuk dari kontak
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
                      Server GoWA standar belum menyediakan endpoint tarik daftar story lama (
                      <span className="font-mono text-[10px]">GET /status/list</span>
                      ). Snap Anda yang terbit dari sini, daftar penonton (
                      <span className="font-mono text-[10px]">message.ack</span>
                      ), serta Snap kontak yang diteruskan webhook GoWA akan tampil otomatis di sini selama 24 jam.
                    </p>
                  </div>
                )}
              </div>
            ) : mode === 'admin' && sidebarTab === 'contacts' ? (
              loadingContacts ? (
                <div className="p-3">
                  <LoadingSkeleton rows={5} />
                </div>
              ) : waContacts.length === 0 ? (
                <div className="px-5 py-12 text-center">
                  <Users
                    aria-hidden="true"
                    className="mx-auto size-6 text-[var(--v2-text-faint)]"
                  />
                  <p className="mt-3 text-sm font-medium text-[var(--v2-text-base)]">
                    Belum ada kontak WA tersinkron
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                    Tarik daftar kontak dan nama profil langsung dari WhatsApp GoWA.
                  </p>
                  <button
                    type="button"
                    onClick={() => void syncAllWa(true, false)}
                    disabled={syncingWa}
                    className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] transition-colors hover:bg-[var(--v2-bg-button-contrast-hover)] disabled:opacity-50"
                  >
                    <RefreshCw
                      aria-hidden="true"
                      className={`size-3.5 ${syncingWa ? 'animate-spin' : ''}`}
                    />
                    {syncingWa ? 'Menyinkronkan…' : 'Sinkron Kontak WA'}
                  </button>
                </div>
              ) : visibleWaContacts.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <Search
                    aria-hidden="true"
                    className="mx-auto size-5 text-[var(--v2-text-faint)]"
                  />
                  <p className="mt-3 text-sm font-medium text-[var(--v2-text-base)]">
                    Kontak tidak ditemukan
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="oc-btn oc-btn-neutral mt-3 h-10"
                  >
                    Hapus pencarian
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--v2-border-muted)]/60">
                  {visibleWaContacts.map((contact) => {
                    const label =
                      !isPlaceholderName(contact.display_name)
                        ? contact.display_name
                        : formatWaDisplay(contact.wa);
                    const meta = [
                      contact.business_name && contact.business_name !== label
                        ? contact.business_name
                        : '',
                      contact.push_name && contact.push_name !== label
                        ? `~${contact.push_name}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <li key={contact.wa}>
                        <button
                          type="button"
                          onClick={() => void openContactChat(contact)}
                          disabled={opening}
                          className="flex min-h-[64px] w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-[var(--v2-row-hover)] disabled:opacity-60"
                        >
                          <WaAvatar name={label} src={contact.avatar_url} sizeClass="size-10" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-[var(--v2-text-base)]">
                              {label}
                            </span>
                            <span className="mt-0.5 block truncate font-mono text-[10px] text-[var(--v2-text-faint)]">
                              {formatWaDisplay(contact.wa)}
                              {meta ? ` · ${meta}` : ''}
                            </span>
                          </span>
                          <MessageCircle
                            aria-hidden="true"
                            className="size-4 shrink-0 text-[var(--v2-text-faint)]"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : loadingList ? (
              <div className="p-3">
                <LoadingSkeleton rows={4} />
              </div>
            ) : listError ? (
              <div className="p-3">
                <ErrorState description={listError} onRetry={() => void refresh()} />
              </div>
            ) : conversations.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <MessageSquare
                  aria-hidden="true"
                  className="mx-auto size-6 text-[var(--v2-text-faint)]"
                />
                <p className="mt-3 text-sm font-medium text-[var(--v2-text-base)]">
                  Belum ada percakapan
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                  {mode === 'customer'
                    ? 'Percakapan dibuat otomatis setelah pesanan pertama tercatat.'
                    : 'Buka percakapan dari nomor pelanggan yang sudah memesan atau tunggu pesan WhatsApp masuk.'}
                </p>
                {mode === 'customer' && (
                  <AppLink href="/order" className="btn btn-primary btn-sm mt-4">
                    Mulai pesanan
                  </AppLink>
                )}
              </div>
            ) : visibleConversations.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <Search
                  aria-hidden="true"
                  className="mx-auto size-5 text-[var(--v2-text-faint)]"
                />
                <p className="mt-3 text-sm font-medium text-[var(--v2-text-base)]">
                  Tidak ada percakapan yang cocok
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                  Coba kata kunci lain atau ubah saringan.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setFilter('all');
                  }}
                  className="oc-btn oc-btn-neutral mt-4 h-11"
                >
                  Atur ulang saringan
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--v2-border-muted)]">
                {visibleConversations.map((conversation) => {
                  const active = conversation.id === activeId;
                  const name = displayConversationName(conversation, mode);
                  const pinned = Boolean(conversation.pinned) || pinnedSet.has(conversation.id);
                  const isUnread = isConversationUnread(conversation);
                  const isUnreplied = mode === 'admin' && isConversationUnreplied(conversation);
                  const isMuted = isConversationMuted(conversation);
                  const draftBody = drafts[conversation.id]?.body?.trim() ?? '';
                  const convForPreview =
                    active && activeTrailingMedia.photos + activeTrailingMedia.videos >= 2
                      ? {
                          ...conversation,
                          recent_media_photos: activeTrailingMedia.photos,
                          recent_media_videos: activeTrailingMedia.videos,
                        }
                      : conversation;
                  const mediaMeta = conversationMediaPreview(convForPreview);
                  const preview = draftBody
                    ? `Draft: ${quoteSnippet(draftBody, 64)}`
                    : mediaMeta.kind === 'text'
                      ? conversationPreview(conversation)
                      : mediaMeta.text;
                  const senderPrefix = !draftBody
                    ? conversationSenderPrefix(conversation, mode)
                    : '';
                  const labelMeta = conversation.list_label
                    ? chatLabelColorMeta(conversation.list_label)
                    : null;
                  const ownLast =
                    (mode === 'admin' && conversation.last_sender === 'studio') ||
                    (mode === 'customer' && conversation.last_sender === 'customer');
                  const menuOpen = chatMenuId === conversation.id;
                  return (
                    <li key={conversation.id} className="group relative">
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2 left-0 z-10 w-[2px] rounded-r-full bg-[var(--v2-bg-accent)]"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => void openConversation(conversation.id)}
                        aria-current={active ? 'true' : undefined}
                        className={`flex min-h-[68px] w-full items-center gap-3 px-3 py-2.5 pr-11 text-left transition-colors ${
                          active
                            ? 'bg-[var(--v2-bg-layer-02)]'
                            : 'hover:bg-[var(--v2-row-hover)]'
                        }`}
                      >
                        <WaAvatar
                          name={name}
                          src={mode === 'admin' ? conversation.avatar_url : undefined}
                          sizeClass="size-11"
                          textClass="text-[11px]"
                          highlighted={active || isUnread}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span
                              className={`min-w-0 flex-1 truncate text-[13.5px] tracking-[-0.01em] text-[var(--v2-text-base)] ${
                                isUnread || active
                                  ? 'font-semibold'
                                  : 'font-medium'
                              }`}
                            >
                              {name}
                            </span>
                            {conversation.favorite && (
                              <Heart
                                aria-label="Favorit"
                                className="size-3 shrink-0 text-rose-400 [&_path]:fill-current"
                              />
                            )}
                            {isMuted && (
                              <BellOff
                                aria-label="Dibisukan"
                                className="size-3 shrink-0 text-[var(--v2-text-faint)]"
                              />
                            )}
                            <span
                              title={relativeTimeLabel(conversation.last_message_at)}
                              className={`shrink-0 font-mono text-[10px] tabular-nums ${
                                isUnread
                                  ? 'font-semibold text-[var(--v2-success-fg)]'
                                  : 'text-[var(--v2-text-faint)]'
                              }`}
                            >
                              {conversationTimeLabel(conversation.last_message_at)}
                            </span>
                          </span>
                          <span className="mt-1 flex items-center gap-1.5">
                            <span
                              className={`flex min-w-0 flex-1 items-center gap-1 text-[12px] ${
                                draftBody
                                  ? 'text-[var(--v2-warning-fg)]'
                                  : isUnread
                                    ? 'font-medium text-[var(--v2-text-base)]/95'
                                    : 'text-[var(--v2-text-muted)]'
                              }`}
                            >
                              {!draftBody && ownLast && conversation.last_message && (() => {
                                const peerMs = conversation.peer_last_read_at
                                  ? new Date(conversation.peer_last_read_at).getTime()
                                  : 0;
                                const lastMs = new Date(conversation.last_message_at).getTime();
                                const isReadByPeer = peerMs > 0 && !Number.isNaN(lastMs) && lastMs <= peerMs;
                                return (
                                  <CheckCheck
                                    aria-hidden="true"
                                    className={`size-3.5 shrink-0 ${
                                      isReadByPeer
                                        ? 'text-[#53bdeb]'
                                        : 'text-[var(--v2-text-faint)]'
                                    }`}
                                  />
                                );
                              })()}
                              {senderPrefix && (
                                <span className="shrink-0 text-[var(--v2-text-muted)]">
                                  {senderPrefix}
                                </span>
                              )}
                              {!draftBody && mediaMeta.kind !== 'text' && (
                                <PreviewMediaIcon kind={mediaMeta.kind} />
                              )}
                              <span className="truncate">{preview}</span>
                            </span>
                            {mode === 'admin' && !isUnread && isUnreplied && (
                              <span className="shrink-0 rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[var(--v2-warning-fg)]">
                                Blm balas
                              </span>
                            )}
                            {conversation.status === 'closed' && (
                              <span className="shrink-0 rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
                                Tutup
                              </span>
                            )}
                            {conversation.unread_count > 0 ? (
                              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--v2-success-fg)] px-1.5 font-mono text-[10px] font-bold tabular-nums text-[#080808]">
                                {conversation.unread_count > 99
                                  ? '99+'
                                  : conversation.unread_count}
                              </span>
                            ) : (
                              conversation.manual_unread && (
                                <span
                                  aria-label="Ditandai belum dibaca"
                                  className="size-2.5 shrink-0 rounded-full bg-[var(--v2-success-fg)]"
                                />
                              )
                            )}
                          </span>
                          {(conversation.list_label || conversation.assigned_to) && (
                            <span className="mt-1 flex flex-wrap items-center gap-1">
                              {conversation.list_label && labelMeta && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-[4px] border-[0.5px] px-1.5 py-0.5 font-mono text-[9.5px] ${labelMeta.badge}`}
                                >
                                  <span
                                    aria-hidden="true"
                                    className={`size-1.5 rounded-full ${labelMeta.dot}`}
                                  />
                                  {conversation.list_label}
                                </span>
                              )}
                              {conversation.assigned_to && (
                                <span className="inline-flex items-center rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--v2-info-fg)]">
                                  @{conversation.assigned_to}
                                </span>
                              )}
                            </span>
                          )}
                        </span>
                      </button>

                      {mode === 'admin' && (
                        <div
                          ref={menuOpen ? chatMenuWrapRef : undefined}
                          className="absolute right-1 top-1 z-20"
                        >
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              if (menuOpen) {
                                setChatMenuId(null);
                                setChatMenuSub('none');
                              } else {
                                setChatMenuId(conversation.id);
                                setChatMenuSub('none');
                                setCustomAssignee(conversation.assigned_to || '');
                              }
                            }}
                            aria-label={`Menu obrolan ${name}`}
                            aria-expanded={menuOpen}
                            title="Menu obrolan"
                            className={`relative inline-flex size-7 items-center justify-center rounded-full text-[var(--v2-text-muted)] transition-opacity before:absolute before:-inset-1.5 before:content-[''] hover:bg-[var(--v2-bg-layer-03)] hover:text-[var(--v2-text-base)] focus-visible:opacity-100 ${
                              menuOpen
                                ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)] opacity-100'
                                : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            <ChevronDown aria-hidden="true" className="size-3.5" />
                          </button>

                          {menuOpen && (
                            <div
                              role="menu"
                              aria-label={`Aksi obrolan ${name}`}
                              onClick={(event) => event.stopPropagation()}
                              className="absolute right-0 top-full z-50 mt-1 w-56 overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] py-1 shadow-[var(--v2-elevation-floating)]"
                            >
                              {chatMenuSub === 'mute' ? (
                                <div className="py-1">
                                  <button
                                    type="button"
                                    onClick={() => setChatMenuSub('none')}
                                    className="flex w-full items-center gap-2 border-b-[0.5px] border-[var(--v2-border-muted)] px-3 py-1.5 text-[11px] font-semibold text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]"
                                  >
                                    <ChevronLeft className="size-3.5" />
                                    Bisukan notifikasi
                                  </button>
                                  {[
                                    { label: '8 jam', ms: 8 * 3600_000 },
                                    { label: '1 minggu', ms: 7 * 86_400_000 },
                                    { label: 'Selalu', ms: 10 * 365 * 86_400_000 },
                                  ].map((opt) => (
                                    <button
                                      key={opt.label}
                                      type="button"
                                      onClick={() =>
                                        void updateConversationMeta(
                                          conversation,
                                          { mutedUntil: new Date(Date.now() + opt.ms).toISOString() },
                                          `Notifikasi dibisukan (${opt.label}).`,
                                        )
                                      }
                                      className="flex w-full items-center px-3.5 py-2 text-left text-[12.5px] hover:bg-[var(--v2-row-hover)]"
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                  {isMuted && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateConversationMeta(
                                          conversation,
                                          { mutedUntil: null },
                                          'Notifikasi dibunyikan kembali.',
                                        )
                                      }
                                      className="flex w-full items-center border-t-[0.5px] border-[var(--v2-border-muted)] px-3.5 py-2 text-left text-[12.5px] text-[var(--v2-success-fg)] hover:bg-[var(--v2-row-hover)]"
                                    >
                                      Bunyikan notifikasi
                                    </button>
                                  )}
                                </div>
                              ) : chatMenuSub === 'assign' ? (
                                <div className="p-2">
                                  <button
                                    type="button"
                                    onClick={() => setChatMenuSub('none')}
                                    className="mb-1.5 flex w-full items-center gap-1.5 px-1 py-1 text-[11px] font-semibold text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
                                  >
                                    <ChevronLeft className="size-3.5" />
                                    Tugaskan obrolan
                                  </button>
                                  <div className="flex flex-wrap gap-1">
                                    {CHAT_ASSIGNEE_PRESETS.map((preset) => (
                                      <button
                                        key={preset}
                                        type="button"
                                        onClick={() =>
                                          void updateConversationMeta(
                                            conversation,
                                            { assignedTo: preset },
                                            `Obrolan ditugaskan ke ${preset}.`,
                                          )
                                        }
                                        className={`rounded-full border-[0.5px] px-2.5 py-1 text-[11px] ${
                                          conversation.assigned_to === preset
                                            ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)]'
                                            : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]'
                                        }`}
                                      >
                                        {preset}
                                      </button>
                                    ))}
                                  </div>
                                  <form
                                    onSubmit={(ev) => {
                                      ev.preventDefault();
                                      void updateConversationMeta(
                                        conversation,
                                        { assignedTo: customAssignee.trim() },
                                        customAssignee.trim()
                                          ? `Ditugaskan ke ${customAssignee.trim()}.`
                                          : 'Penugasan dilepas.',
                                      );
                                    }}
                                    className="mt-2 flex gap-1"
                                  >
                                    <input
                                      type="text"
                                      value={customAssignee}
                                      onChange={(ev) => setCustomAssignee(ev.target.value)}
                                      placeholder="Nama operator…"
                                      className="h-8 min-w-0 flex-1 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
                                    />
                                    <button
                                      type="submit"
                                      className="h-8 rounded-[6px] bg-[var(--v2-bg-button-contrast)] px-2.5 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
                                    >
                                      OK
                                    </button>
                                  </form>
                                  {conversation.assigned_to && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateConversationMeta(
                                          conversation,
                                          { assignedTo: '' },
                                          'Penugasan dilepas.',
                                        )
                                      }
                                      className="mt-1.5 w-full rounded-[6px] py-1 text-[11px] text-[var(--v2-danger-fg)] hover:bg-[var(--v2-row-hover)]"
                                    >
                                      Lepas penugasan
                                    </button>
                                  )}
                                </div>
                              ) : chatMenuSub === 'label' ? (
                                <div className="py-1">
                                  <button
                                    type="button"
                                    onClick={() => setChatMenuSub('none')}
                                    className="flex w-full items-center gap-2 border-b-[0.5px] border-[var(--v2-border-muted)] px-3 py-1.5 text-[11px] font-semibold text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]"
                                  >
                                    <ChevronLeft className="size-3.5" />
                                    Ubah daftar / label
                                  </button>
                                  {CHAT_LIST_LABELS.map((lbl) => (
                                    <button
                                      key={lbl}
                                      type="button"
                                      onClick={() =>
                                        void updateConversationMeta(
                                          conversation,
                                          { listLabel: lbl },
                                          `Label diubah ke "${lbl}".`,
                                        )
                                      }
                                      className={`flex w-full items-center justify-between px-3.5 py-1.5 text-left text-[12.5px] hover:bg-[var(--v2-row-hover)] ${
                                        conversation.list_label === lbl
                                          ? 'font-semibold text-[var(--v2-success-fg)]'
                                          : ''
                                      }`}
                                    >
                                      <span>{lbl}</span>
                                      {conversation.list_label === lbl && <Check className="size-3.5" />}
                                    </button>
                                  ))}
                                  {conversation.list_label && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateConversationMeta(
                                          conversation,
                                          { listLabel: '' },
                                          'Label dihapus.',
                                        )
                                      }
                                      className="flex w-full items-center border-t-[0.5px] border-[var(--v2-border-muted)] px-3.5 py-1.5 text-left text-[12px] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]"
                                    >
                                      Hapus label
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() =>
                                      void updateConversationMeta(
                                        conversation,
                                        { archived: !conversation.archived },
                                        conversation.archived
                                          ? 'Obrolan dikeluarkan dari arsip.'
                                          : 'Obrolan diarsipkan.',
                                      )
                                    }
                                    className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[12.5px] hover:bg-[var(--v2-row-hover)]"
                                  >
                                    <Archive aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />
                                    {conversation.archived ? 'Batalkan arsip' : 'Arsipkan obrolan'}
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => setChatMenuSub('mute')}
                                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[12.5px] hover:bg-[var(--v2-row-hover)]"
                                  >
                                    <span className="flex items-center gap-3">
                                      <BellOff aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />
                                      {isMuted ? 'Bunyikan notifikasi' : 'Bisukan notifikasi'}
                                    </span>
                                    <ChevronRight aria-hidden="true" className="size-3.5 text-[var(--v2-text-faint)]" />
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() =>
                                      void updateConversationMeta(
                                        conversation,
                                        { pinned: !pinned },
                                        pinned ? 'Sematan dilepas.' : 'Obrolan disematkan.',
                                      )
                                    }
                                    className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[12.5px] hover:bg-[var(--v2-row-hover)]"
                                  >
                                    <Star
                                      aria-hidden="true"
                                      className={`size-4 ${pinned ? 'text-[var(--v2-warning-fg)] [&_path]:fill-current' : 'text-[var(--v2-text-muted)]'}`}
                                    />
                                    {pinned ? 'Lepas sematan' : 'Sematkan obrolan'}
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => setChatMenuSub('assign')}
                                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[12.5px] hover:bg-[var(--v2-row-hover)]"
                                  >
                                    <span className="flex items-center gap-3">
                                      <UserPlus aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />
                                      Tugaskan obrolan
                                    </span>
                                    <ChevronRight aria-hidden="true" className="size-3.5 text-[var(--v2-text-faint)]" />
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() =>
                                      void updateConversationMeta(
                                        conversation,
                                        { manualUnread: !isUnread },
                                        isUnread
                                          ? 'Ditandai sudah dibaca.'
                                          : 'Ditandai belum dibaca.',
                                      )
                                    }
                                    className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[12.5px] hover:bg-[var(--v2-row-hover)]"
                                  >
                                    <MessageCircle aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />
                                    {isUnread ? 'Tandai sudah dibaca' : 'Tandai belum dibaca'}
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() =>
                                      void updateConversationMeta(
                                        conversation,
                                        { favorite: !conversation.favorite },
                                        conversation.favorite
                                          ? 'Dihapus dari favorit.'
                                          : 'Ditambahkan ke favorit.',
                                      )
                                    }
                                    className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[12.5px] hover:bg-[var(--v2-row-hover)]"
                                  >
                                    <Heart
                                      aria-hidden="true"
                                      className={`size-4 ${conversation.favorite ? 'text-rose-400 [&_path]:fill-current' : 'text-[var(--v2-text-muted)]'}`}
                                    />
                                    {conversation.favorite ? 'Hapus dari favorit' : 'Tambah ke favorit'}
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => setChatMenuSub('label')}
                                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[12.5px] hover:bg-[var(--v2-row-hover)]"
                                  >
                                    <span className="flex items-center gap-3">
                                      <Tag aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />
                                      Ubah label / daftar
                                    </span>
                                    <ChevronRight aria-hidden="true" className="size-3.5 text-[var(--v2-text-faint)]" />
                                  </button>
                                  <div className="my-1 border-t-[0.5px] border-[var(--v2-border-muted)]" />
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setChatMenuId(null);
                                      setConfirmChatAction({ kind: 'clear', conversation });
                                    }}
                                    className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[12.5px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                                  >
                                    <Trash2 aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />
                                    Bersihkan obrolan
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setChatMenuId(null);
                                      setConfirmChatAction({ kind: 'delete', conversation });
                                    }}
                                    className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[12.5px] text-[var(--v2-danger-fg)] hover:bg-[var(--v2-danger-bg)]/50"
                                  >
                                    <LogOut aria-hidden="true" className="size-4" />
                                    Hapus obrolan
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => togglePin(conversation.id)}
                        aria-label={pinned ? `Lepas sematan ${name}` : `Sematkan ${name}`}
                        aria-pressed={pinned}
                        title={pinned ? 'Lepas sematan' : 'Sematkan percakapan'}
                        className={`absolute bottom-1 right-1 inline-flex size-9 items-center justify-center rounded-[var(--radius-sm)] transition-opacity before:absolute before:-inset-1 before:content-[''] hover:bg-[var(--v2-bg-layer-03)] focus-visible:opacity-100 ${
                          pinned
                            ? 'text-[var(--v2-warning-fg)] opacity-100'
                            : 'text-[var(--v2-text-faint)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
                        }`}
                      >
                        <Star
                          aria-hidden="true"
                          className={`size-3.5 ${pinned ? '[&_path]:fill-current' : ''}`}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        <div
          className={`min-h-0 min-w-0 flex-col ${mobileThread ? 'flex' : 'hidden lg:flex'}`}
        >
          {activeConversation ? (
            <div
              className="relative flex min-h-0 flex-1"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
                <header className="flex h-14 shrink-0 items-center gap-2 border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]/95 px-2 backdrop-blur-sm sm:gap-2.5 sm:px-3.5">
                  <button
                    type="button"
                    onClick={() => setMobileThread(false)}
                    aria-label="Kembali ke daftar percakapan"
                    title="Kembali ke daftar percakapan"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)] lg:hidden"
                  >
                    <ArrowLeft aria-hidden="true" className="size-4" />
                  </button>
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        openProfilePhoto({
                          name: displayConversationName(activeConversation, mode),
                          wa: activeConversation.customer_wa,
                          avatarUrl: mode === 'admin' ? activeConversation.avatar_url : undefined,
                          conversationId: activeConversation.id,
                        })
                      }
                      aria-label="Lihat foto profil"
                      title="Lihat foto profil penuh"
                      className="shrink-0 rounded-full transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--v2-border-focus)]"
                    >
                      <WaAvatar
                        name={displayConversationName(activeConversation, mode)}
                        src={mode === 'admin' ? activeConversation.avatar_url : undefined}
                        sizeClass="size-9"
                        textClass="text-[10px]"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailsOpen((open) => !open)}
                      className="min-w-0 flex-1 rounded-[var(--radius-md)] px-1 py-1 text-left transition-colors hover:bg-[var(--v2-row-hover)]"
                    >
                      <span className="block truncate text-[14px] font-semibold tracking-[-0.015em] text-[var(--v2-text-base)]">
                        {displayConversationName(activeConversation, mode)}
                      </span>
                      <span className="flex min-w-0 items-center gap-1.5 font-mono text-[10px]">
                        {presenceInfo.tone === 'live' ? (
                          <>
                            <span
                              aria-hidden="true"
                              className="size-1.5 shrink-0 rounded-full bg-[var(--v2-success-fg)]"
                            />
                            <span className="truncate font-medium text-[var(--v2-success-fg)]">
                              {presenceInfo.label}
                            </span>
                          </>
                        ) : presenceInfo.tone === 'muted' ? (
                          <span className="truncate text-[var(--v2-text-faint)]">
                            {presenceInfo.label}
                          </span>
                        ) : (
                          <>
                            <span
                              aria-hidden="true"
                              className={`size-1.5 shrink-0 rounded-full ${
                                syncFailed
                                  ? 'bg-[var(--v2-warning-fg)]'
                                  : lastSyncedAt
                                    ? 'bg-[var(--v2-success-fg)]'
                                    : 'bg-[var(--v2-text-faint)]'
                              }`}
                            />
                            {mode === 'admin' && (
                              <span className="truncate text-[var(--v2-text-faint)]">
                                {formatWaDisplay(activeConversation.customer_wa)}
                              </span>
                            )}
                            <span aria-hidden="true" className="hidden text-[var(--v2-text-faint)] sm:inline">
                              ·
                            </span>
                            <span className="hidden truncate text-[var(--v2-text-faint)] sm:inline">
                              {syncStatusLabel(lastSyncedAt, Date.now(), syncFailed)}
                            </span>
                          </>
                        )}
                      </span>
                    </button>
                  </div>
                  <span className="hidden shrink-0 items-center gap-1.5 rounded-full border-[0.5px] border-[var(--v2-border-base)] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--v2-text-muted)] md:inline-flex">
                    <span
                      aria-hidden="true"
                      className={`size-1.5 rounded-full ${
                        activeConversation.status === 'open'
                          ? 'bg-[var(--v2-success-fg)]'
                          : 'bg-[var(--v2-text-faint)]'
                      }`}
                    />
                    {activeConversation.status === 'open' ? 'Aktif' : 'Ditutup'}
                  </span>
                  {mode === 'admin' && (
                    <button
                      type="button"
                      onClick={() => void syncActiveThreadWa()}
                      disabled={syncingThreadWa}
                      aria-label="Tarik riwayat WhatsApp"
                      title="Tarik riwayat & segarkan nama dari WhatsApp"
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)] disabled:opacity-50"
                    >
                      {syncingThreadWa ? (
                        <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                      ) : (
                        <History aria-hidden="true" className="size-4" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={toggleThreadSearch}
                    aria-label="Cari di dalam percakapan"
                    aria-pressed={threadSearchOpen}
                    title="Cari di dalam percakapan"
                    className={`inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] transition-colors ${
                      threadSearchOpen
                        ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                        : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                    }`}
                  >
                    <Search aria-hidden="true" className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailsOpen((open) => !open)}
                    aria-label={detailsOpen ? 'Tutup detail percakapan' : 'Buka detail percakapan'}
                    aria-expanded={detailsOpen}
                    aria-controls="chat-details-panel"
                    title="Detail percakapan"
                    className={`inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] transition-colors ${
                      detailsOpen
                        ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                        : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                    }`}
                  >
                    <Info aria-hidden="true" className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('minimized')}
                    aria-label="Minimalkan jendela chat"
                    title="Minimalkan"
                    className="hidden size-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)] sm:inline-flex"
                  >
                    <Minus aria-hidden="true" className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode((v) => (v === 'maximized' ? 'normal' : 'maximized'))}
                    aria-label={viewMode === 'maximized' ? 'Kembalikan ukuran normal' : 'Maksimalkan layar penuh'}
                    title={viewMode === 'maximized' ? 'Kembalikan (Ctrl+Alt+M)' : 'Maksimalkan (Ctrl+Alt+M)'}
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                  >
                    {viewMode === 'maximized' ? (
                      <Minimize2 aria-hidden="true" className="size-4" />
                    ) : (
                      <Maximize2 aria-hidden="true" className="size-4" />
                    )}
                  </button>
                </header>

                {pinnedMessage && (
                  <div className="flex shrink-0 items-center gap-2 border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-3 py-1.5 sm:px-4">
                    <PinGlyph className="size-3.5 shrink-0 text-[var(--v2-text-accent)]" />
                    <button
                      type="button"
                      onClick={() => {
                        const node = scrollRef.current?.querySelector<HTMLElement>(
                          `[data-message-id="${pinnedMessage.id}"]`,
                        );
                        node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      className="min-w-0 flex-1 truncate text-left text-[12px] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
                    >
                      <span className="mr-1.5 font-medium text-[var(--v2-text-base)]">Disematkan:</span>
                      {pinnedMessage.body || pinnedMessage.attachment?.name || 'Lampiran'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleMessagePin(pinnedMessage)}
                      aria-label="Lepas sematan pesan"
                      className="relative inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[var(--v2-text-faint)] before:absolute before:-inset-1.5 before:content-[''] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                    >
                      <X aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>
                )}

                {threadSearchOpen && (
                  <div className="flex shrink-0 items-center gap-1.5 border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-2 py-2 sm:px-4">
                    <Search
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-[var(--v2-text-faint)]"
                    />
                    <label htmlFor="chat-thread-search" className="sr-only">
                      Cari di dalam percakapan
                    </label>
                    <input
                      ref={threadSearchRef}
                      id="chat-thread-search"
                      type="search"
                      value={threadQuery}
                      onChange={(event) => {
                        setThreadQuery(event.target.value);
                        setThreadMatchIndex(0);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          stepThreadMatch(event.shiftKey ? -1 : 1);
                        }
                      }}
                      placeholder="Cari pesan di percakapan ini"
                      className="h-10 min-w-0 flex-1 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 text-[13px] text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)] focus:border-[var(--v2-border-focus)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] [&::-webkit-search-cancel-button]:hidden"
                    />
                    <span
                      aria-live="polite"
                      className="min-w-8 shrink-0 text-center font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]"
                    >
                      {threadQuery.trim()
                        ? threadMatches.length
                          ? `${activeMatchIndex + 1}/${threadMatches.length}`
                          : '0/0'
                        : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => stepThreadMatch(-1)}
                      disabled={threadMatches.length === 0}
                      aria-label="Hasil sebelumnya"
                      title="Hasil sebelumnya (Shift+Enter)"
                      className="comfort-target inline-flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)] disabled:opacity-35"
                    >
                      <ChevronUp aria-hidden="true" className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepThreadMatch(1)}
                      disabled={threadMatches.length === 0}
                      aria-label="Hasil berikutnya"
                      title="Hasil berikutnya (Enter)"
                      className="comfort-target inline-flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)] disabled:opacity-35"
                    >
                      <ChevronDown aria-hidden="true" className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={closeThreadSearch}
                      aria-label="Tutup pencarian dalam percakapan"
                      title="Tutup pencarian"
                      className="comfort-target inline-flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                )}

                <div className="relative min-h-0 flex-1 overflow-hidden bg-[var(--v2-bg-deep)]">
                  <div
                    ref={scrollRef}
                    onScroll={handleScroll}
                    className="oc-chat-wallpaper oc-chat-scrollbar h-full min-h-0 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5"
                    aria-live="polite"
                    aria-label="Isi percakapan"
                  >
                    {loadingThread && messages.length === 0 ? (
                      <LoadingSkeleton rows={5} />
                    ) : threadError ? (
                      <ErrorState
                        description={threadError}
                        onRetry={() => void openConversation(activeConversation.id)}
                      />
                    ) : (
                      <>
                        {hasMore && (
                          <div className="mb-4 text-center">
                            <button
                              type="button"
                              onClick={() => void loadOlder()}
                              disabled={loadingOlder}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-[0.5px] border-[var(--v2-border-base)] px-4 text-[11px] font-medium text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)] disabled:opacity-50"
                            >
                              {loadingOlder && (
                                <Loader2 aria-hidden="true" className="size-3 animate-spin" />
                              )}
                              Muat pesan lama
                            </button>
                          </div>
                        )}

                        {!hasMore && timelineMessages.length > 0 && mode === 'admin' && (() => {
                          const introName = displayConversationName(activeConversation, mode);
                          const country = waCountryHint(activeConversation.customer_wa);
                          const hasSavedName = !isPlaceholderName(activeConversation.customer_name);
                          const pushLabel =
                            activeConversation.wa_name &&
                            activeConversation.wa_name !== introName &&
                            !isPlaceholderName(activeConversation.wa_name)
                              ? `~${activeConversation.wa_name}`
                              : '';
                          return (
                            <div className="mb-5 flex flex-col items-center gap-2.5 pt-1">
                              <p className="max-w-md rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]/90 px-3 py-1.5 text-center text-[10.5px] leading-snug text-[var(--v2-text-muted)]">
                                Lampiran diamankan dengan URL HMAC &amp; TLS di server in.torma.
                                Enkripsi E2EE perangkat pribadi dikelola WhatsApp.
                              </p>
                              <div className="w-full max-w-[332px] rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-5 py-4 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openProfilePhoto({
                                      name: introName,
                                      wa: activeConversation.customer_wa,
                                      avatarUrl: activeConversation.avatar_url,
                                      conversationId: activeConversation.id,
                                    })
                                  }
                                  className="mx-auto block rounded-full transition-transform hover:scale-105"
                                  aria-label="Lihat foto profil kontak"
                                >
                                  <WaAvatar
                                    name={introName}
                                    src={activeConversation.avatar_url}
                                    sizeClass="size-16"
                                    textClass="text-base"
                                    highlighted
                                  />
                                </button>
                                <p className="mt-2.5 text-[15px] font-semibold tracking-[-0.015em] text-[var(--v2-text-base)]">
                                  {introName}
                                </p>
                                {pushLabel && (
                                  <p className="mt-0.5 text-[11.5px] text-[var(--v2-text-muted)]">
                                    {pushLabel}
                                  </p>
                                )}
                                <p className="mt-1 font-mono text-[10.5px] text-[var(--v2-text-faint)]">
                                  {[
                                    country,
                                    hasSavedName ? 'Kontak tersimpan' : 'Belum tersimpan di kontak',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                                <div className="mt-3.5 grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      showToast(
                                        'Blokir kontak WhatsApp dikelola langsung dari perangkat WhatsApp (platform_limited).',
                                        'info',
                                      )
                                    }
                                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-[11.5px] font-medium text-[var(--v2-danger-fg)] transition-colors hover:bg-[var(--v2-danger-bg)]/45"
                                  >
                                    <Minus aria-hidden="true" className="size-3.5" />
                                    <span>Blokir WA</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDetailsOpen(true);
                                      setDetailsTab('info');
                                      setDraftName(introName);
                                      setEditingName(true);
                                    }}
                                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-[11.5px] font-medium text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-02)]"
                                  >
                                    <UserPlus aria-hidden="true" className="size-3.5" />
                                    <span>{hasSavedName ? 'Edit kontak' : 'Simpan kontak'}</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {timelineMessages.length === 0 ? (
                          <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
                            <span className="grid size-12 place-items-center rounded-full border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
                              <MessageSquare
                                aria-hidden="true"
                                className="size-5 text-[var(--v2-text-faint)]"
                              />
                            </span>
                            <p className="mt-3 text-sm font-semibold text-[var(--v2-text-base)]">
                              Mulai percakapan
                            </p>
                            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[var(--v2-text-muted)]">
                              {mode === 'customer'
                                ? 'Tanyakan progres, file, atau kebutuhan cetak berikutnya langsung ke studio.'
                                : 'Balas pelanggan dari sini. Pesan akan tersimpan di portal mereka.'}
                            </p>
                          </div>
                        ) : (
                          timeline.map((day) => (
                            <section
                              key={day.key}
                              aria-label={day.label || 'Pesan'}
                              className="mb-4 last:mb-0"
                            >
                              <div className="pointer-events-none sticky top-2 z-10 mb-3 flex justify-center py-0.5">
                                <span className="rounded-[6px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-01)]/95 px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--v2-text-muted)] shadow-[var(--v2-elevation-raised)] backdrop-blur-md">
                                  {day.label}
                                </span>
                              </div>
                              <ol className="space-y-1">
                                {groupTimelineAlbums(day.items, {
                                  breakBeforeId:
                                    unreadDivider !== null &&
                                    unreadDivider.conversationId === activeConversation.id
                                      ? unreadDivider.firstUnreadId
                                      : null,
                                }).map((entry) => {
                                  if (entry.kind === 'album') {
                                    const first = entry.items[0].message;
                                    const last = entry.items[entry.items.length - 1].message;
                                    const albumOwn =
                                      (mode === 'customer' && entry.sender === 'customer') ||
                                      (mode === 'admin' && entry.sender === 'studio');
                                    const extraCount = Math.max(0, entry.items.length - 4);
                                    const albumReceipt = resolveMessageReceipt(
                                      last,
                                      activeConversation.peer_last_read_at,
                                      false,
                                    );
                                    const showAlbumUnread =
                                      unreadDivider !== null &&
                                      unreadDivider.conversationId === activeConversation.id &&
                                      unreadDivider.firstUnreadId === first.id;
                                    return (
                                      <Fragment key={entry.key}>
                                        {showAlbumUnread && unreadDivider && (
                                          <li
                                            role="separator"
                                            aria-label={`${unreadDivider.count} pesan belum dibaca`}
                                            className="my-3 flex items-center gap-3"
                                          >
                                            <span
                                              aria-hidden="true"
                                              className="h-px flex-1 bg-[var(--v2-success-border)]"
                                            />
                                            <span className="rounded-full border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--v2-success-fg)]">
                                              {unreadDivider.count} pesan belum dibaca
                                            </span>
                                            <span
                                              aria-hidden="true"
                                              className="h-px flex-1 bg-[var(--v2-success-border)]"
                                            />
                                          </li>
                                        )}
                                        <li
                                          data-message-id={first.id}
                                          className={`flex flex-col pt-2 first:pt-0 ${
                                            albumOwn ? 'items-end' : 'items-start'
                                          }`}
                                        >
                                          <div
                                            className={`relative w-[min(272px,82vw)] overflow-hidden rounded-[8px] border-[0.5px] p-1 ${
                                              albumOwn
                                                ? activeTheme.bubbleClass
                                                : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]'
                                            }`}
                                          >
                                            <div className="grid grid-cols-2 gap-1">
                                              {entry.items.slice(0, 4).map((tile, idx) => {
                                                const tm = tile.message;
                                                const url = tm.attachment?.url ?? '';
                                                const isVid = Boolean(
                                                  tm.attachment?.mime?.toLowerCase().startsWith('video/'),
                                                );
                                                const showMore = idx === 3 && extraCount > 0;
                                                return (
                                                  <button
                                                    key={tm.id}
                                                    data-message-id={idx > 0 ? tm.id : undefined}
                                                    type="button"
                                                    onClick={() => {
                                                      setLightboxMessageId(tm.id);
                                                      setLightboxZoom(1);
                                                    }}
                                                    aria-label={
                                                      showMore
                                                        ? `Buka ${extraCount} media lainnya`
                                                        : tm.attachment?.name || 'Lihat media'
                                                    }
                                                    className="group/tile relative aspect-square overflow-hidden rounded-[6px] bg-[var(--v2-bg-deep)]"
                                                  >
                                                    {isVid ? (
                                                      <video
                                                        src={url}
                                                        muted
                                                        preload="metadata"
                                                        className="size-full object-cover"
                                                      />
                                                    ) : (
                                                      <img
                                                        src={url}
                                                        alt={tm.attachment?.name || 'Media album'}
                                                        loading="lazy"
                                                        className="size-full object-cover transition-transform duration-150 group-hover/tile:scale-105"
                                                      />
                                                    )}
                                                    {isVid && !showMore && (
                                                      <span
                                                        aria-hidden="true"
                                                        className="absolute bottom-1 left-1 inline-flex items-center gap-1 rounded-[4px] bg-black/70 px-1.5 py-0.5 font-mono text-[9px] text-white"
                                                      >
                                                        <VideoMsg className="size-2.5" />
                                                        Video
                                                      </span>
                                                    )}
                                                    {showMore && (
                                                      <span className="absolute inset-0 grid place-items-center bg-black/65 font-mono text-[20px] font-semibold tabular-nums text-white backdrop-blur-[1px]">
                                                        +{extraCount}
                                                      </span>
                                                    )}
                                                  </button>
                                                );
                                              })}
                                            </div>
                                            <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 font-mono text-[9.5px] leading-none tabular-nums text-white/90 backdrop-blur-xs">
                                              <span>{messageClock(last.created_at)}</span>
                                              {albumOwn &&
                                                (albumReceipt === 'read' ? (
                                                  <CheckCheck aria-label="Dibaca" className="size-3 text-[#53bdeb]" />
                                                ) : albumReceipt === 'delivered' ? (
                                                  <CheckCheck aria-label="Terkirim" className="size-3 text-white/75" />
                                                ) : (
                                                  <Check aria-label="Terkirim ke server" className="size-3 text-white/75" />
                                                ))}
                                            </span>
                                          </div>
                                        </li>
                                      </Fragment>
                                    );
                                  }
                                  const item = entry.item;
                                  const message = item.message;
                                  const own =
                                    (mode === 'customer' && message.sender === 'customer') ||
                                    (mode === 'admin' && message.sender === 'studio');
                                  const pending = message.id.startsWith('local-');
                                  const failed = outboxByMessageId.get(message.id) ?? null;
                                  const parsedQuote = message.body
                                    ? parseReplyQuote(message.body)
                                    : null;
                                  const rawDisplayBody = parsedQuote
                                    ? parsedQuote.body
                                    : message.body;
                                  const searching = Boolean(threadQuery.trim());
                                  const matched = searching
                                    ? messageMatchesQuery(message, threadQuery)
                                    : true;
                                  const activeMatch = activeMatchId === message.id;
                                  const actionsVisible = actionMessageId === message.id;
                                  const menuOpen = menuMessageId === message.id;
                                  const isDeleted = Boolean(message.deleted_at);
                                  const parsedViewOnce = !isDeleted
                                    ? parseViewOnceMarker(rawDisplayBody, message.attachment)
                                    : null;
                                  const displayBody = parsedViewOnce
                                    ? parsedViewOnce.caption
                                    : rawDisplayBody;
                                  const isSelected = selectedIds.includes(message.id);
                                  const receipt = resolveMessageReceipt(
                                    message,
                                    activeConversation.peer_last_read_at,
                                    pending,
                                  );
                                  const reactionEmoji =
                                    reactionsByMessageId[message.id] !== undefined
                                      ? reactionsByMessageId[message.id]
                                      : message.reaction ?? '';
                                  const canEdit = own && canEditMessage(message);
                                  const retrying = failed
                                    ? retryingIds.includes(failed.clientMessageId)
                                    : false;
                                  const isStickerBubble =
                                    !isDeleted &&
                                    !parsedQuote &&
                                    !displayBody &&
                                    Boolean(message.attachment && isStickerAttachment(message.attachment));
                                  const linkPreview =
                                    !isDeleted && !isStickerBubble && !message.attachment && displayBody
                                      ? extractLinkPreview(displayBody)
                                      : null;
                                  const showUnreadDivider =
                                    unreadDivider !== null &&
                                    unreadDivider.conversationId === activeConversation.id &&
                                    unreadDivider.firstUnreadId === message.id;
                                  return (
                                    <Fragment key={message.id}>
                                      {showUnreadDivider && unreadDivider && (
                                        <li
                                          role="separator"
                                          aria-label={`${unreadDivider.count} pesan belum dibaca`}
                                          className="my-3 flex items-center gap-3"
                                        >
                                          <span
                                            aria-hidden="true"
                                            className="h-px flex-1 bg-[var(--v2-success-border)]"
                                          />
                                          <span className="rounded-full border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--v2-success-fg)]">
                                            {unreadDivider.count} pesan belum dibaca
                                          </span>
                                          <span
                                            aria-hidden="true"
                                            className="h-px flex-1 bg-[var(--v2-success-border)]"
                                          />
                                        </li>
                                      )}
                                      <li
                                        data-message-id={message.id}
                                      className={`group flex flex-col ${
                                        own ? 'items-end' : 'items-start'
                                      } ${item.firstInGroup ? 'pt-2.5 first:pt-0' : ''} ${
                                        searching && !matched ? 'opacity-35' : ''
                                      } ${reactionEmoji ? 'pb-2' : ''}`}
                                    >
                                      <div className="flex w-full items-center gap-2">
                                        {selectMode && (
                                          <button
                                            type="button"
                                            onClick={() => toggleSelectMessage(message.id)}
                                            aria-label={isSelected ? 'Batal pilih pesan' : 'Pilih pesan'}
                                            aria-pressed={isSelected}
                                            className={`inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                                              isSelected
                                                ? 'border-[var(--v2-text-accent)] bg-[var(--v2-text-accent)] text-[#080808]'
                                                : 'border-[var(--v2-border-strong)] bg-transparent'
                                            }`}
                                          >
                                            {isSelected && <Check aria-hidden="true" className="size-3.5" />}
                                          </button>
                                        )}
                                        <div
                                          className={`relative flex w-fit max-w-[88%] flex-col sm:max-w-[74%] ${
                                            own ? 'ml-auto items-end' : 'items-start'
                                          }`}
                                        >
                                          {item.firstInGroup && !own && (
                                            <p className="mb-1 px-1 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                                              {mode === 'admin'
                                                ? message.sender_name || 'Pelanggan'
                                                : 'Tim in.torma'}
                                            </p>
                                          )}
                                          <div
                                            onClick={(event) => {
                                              if (selectMode) {
                                                event.stopPropagation();
                                                toggleSelectMessage(message.id);
                                                return;
                                              }
                                              handleBubbleClick(event, message.id);
                                            }}
                                            onContextMenu={(event) => {
                                              if (failed || isDeleted) return;
                                              event.preventDefault();
                                              setMenuMessageId(menuOpen ? null : message.id);
                                              setMenuEmojiExpanded(false);
                                            }}
                                            className={`relative max-w-full ${
                                              isStickerBubble
                                                ? 'bg-transparent p-0'
                                                : `rounded-[8px] border-[0.5px] px-3 py-2 ${
                                                    own
                                                      ? activeTheme.bubbleClass
                                                      : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]'
                                                  } ${failed ? 'border-[var(--v2-danger-border)]' : ''}`
                                            } ${
                                              activeMatch ? 'ring-2 ring-[var(--v2-border-focus)]' : ''
                                            } ${isSelected ? 'rounded-[8px] ring-1 ring-[var(--v2-text-accent)]' : ''}`}
                                          >
                                            {!failed && !isDeleted && !selectMode && (
                                              <button
                                                type="button"
                                                onClick={(event) => {
                                                  event.stopPropagation();
                                                  setMenuMessageId(menuOpen ? null : message.id);
                                                  setMenuEmojiExpanded(false);
                                                }}
                                                aria-label="Menu pesan"
                                                title="Menu pesan"
                                                className={`absolute right-1 top-1 z-10 inline-flex size-6 items-center justify-center rounded-full bg-[var(--v2-bg-layer-03)]/90 text-[var(--v2-text-muted)] transition-opacity before:absolute before:-inset-1.5 before:content-[''] hover:text-[var(--v2-text-base)] ${
                                                  menuOpen
                                                    ? 'opacity-100'
                                                    : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                                                }`}
                                              >
                                                <ChevronDown aria-hidden="true" className="size-3.5" />
                                              </button>
                                            )}
                                            {!isDeleted && parsedQuote && (
                                              <div className="mb-1.5 rounded-[var(--radius-sm)] border-l-2 border-[var(--v2-text-accent)] bg-[var(--v2-bg-deep)]/80 px-2 py-1.5">
                                                <p className="truncate text-[10px] font-semibold text-[var(--v2-text-accent)]">
                                                  {parsedQuote.author}
                                                </p>
                                                <p className="line-clamp-2 text-[11px] leading-snug text-[var(--v2-text-muted)]">
                                                  <HighlightedText
                                                    text={parsedQuote.text}
                                                    query={threadQuery}
                                                  />
                                                </p>
                                              </div>
                                            )}
                                            {isDeleted ? (
                                              <p className="flex items-center gap-1.5 pr-1 text-[12.5px] italic text-[var(--v2-text-faint)]">
                                                <span>Pesan ini telah dihapus</span>
                                                <span className="ml-2 font-mono text-[9px] not-italic">
                                                  {messageClock(message.created_at)}
                                                </span>
                                              </p>
                                            ) : (
                                              <>
                                                {parsedViewOnce ? (
                                                  <ViewOnceMessageCard
                                                    info={parsedViewOnce}
                                                    hasUrl={Boolean(message.attachment?.url)}
                                                    opened={openedViewOnceIds.includes(message.id)}
                                                    mediaUnavailable={viewOnceFailedIds.includes(message.id)}
                                                    onOpen={() => {
                                                      setViewOnceModal({ message, info: parsedViewOnce });
                                                      markViewOnceOpened(message.id);
                                                    }}
                                                  />
                                                ) : message.attachment ? (
                                                  <MessageAttachmentCard
                                                    attachment={message.attachment}
                                                    onOpenStickerPreview={() => setStickerPreviewMessage(message)}
                                                    onInfoToast={(msg) => showToast(msg, 'info')}
                                                    onOpenLightbox={
                                                      message.attachment.url &&
                                                      !isStickerAttachment(message.attachment) &&
                                                      (message.attachment.mime.startsWith('image/') ||
                                                        message.attachment.mime.startsWith('video/'))
                                                        ? () => {
                                                            setLightboxMessageId(message.id);
                                                            setLightboxZoom(1);
                                                          }
                                                        : undefined
                                                    }
                                                  />
                                                ) : null}
                                                {linkPreview && (
                                                  <LinkPreviewCard
                                                    preview={linkPreview}
                                                    own={own}
                                                    ownClass={activeTheme.previewClass}
                                                  />
                                                )}
                                                <div
                                                  className={
                                                    isStickerBubble
                                                      ? 'mt-1 flex justify-end'
                                                      : 'text-[13px] leading-[1.45] text-[var(--v2-text-base)]'
                                                  }
                                                >
                                                  {displayBody && (
                                                    <span className="whitespace-pre-wrap break-words">
                                                      <FormattedText
                                                        text={displayBody}
                                                        query={threadQuery}
                                                      />
                                                    </span>
                                                  )}
                                                  <span
                                                    className={
                                                      isStickerBubble
                                                        ? `inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 font-mono text-[9.5px] leading-none tabular-nums backdrop-blur-xs ${
                                                            failed ? 'text-[var(--v2-danger-fg)]' : 'text-white/85'
                                                          }`
                                                        : `relative top-[2px] float-right ml-3 mt-1.5 inline-flex items-center gap-1 pl-1 font-mono text-[9.5px] leading-none tabular-nums ${
                                                            failed
                                                              ? 'text-[var(--v2-danger-fg)]'
                                                              : 'text-[var(--v2-text-faint)]'
                                                          }`
                                                    }
                                                  >
                                                    {message.pinned && (
                                                      <PinGlyph className="size-2.5 text-[var(--v2-text-accent)]" />
                                                    )}
                                                    {message.starred && (
                                                      <Star
                                                        aria-label="Berbintang"
                                                        className="size-2.5 text-[var(--v2-warning-fg)] [&_path]:fill-current"
                                                      />
                                                    )}
                                                    {message.edited_at && (
                                                      <span className="font-sans text-[9px] italic">
                                                        diedit
                                                      </span>
                                                    )}
                                                    <span>{messageClock(message.created_at)}</span>
                                                    {failed && (
                                                      <AlertCircle
                                                        aria-hidden="true"
                                                        className="size-3"
                                                      />
                                                    )}
                                                    {own &&
                                                      !failed &&
                                                      (receipt === 'pending' ? (
                                                        <Loader2
                                                          aria-label="Mengirim"
                                                          className="size-2.5 animate-spin"
                                                        />
                                                      ) : receipt === 'read' ? (
                                                        <CheckCheck
                                                          aria-label="Dibaca"
                                                          className="size-3.5 text-[#53bdeb]"
                                                        />
                                                      ) : receipt === 'delivered' ? (
                                                        <CheckCheck
                                                          aria-label="Terkirim"
                                                          className="size-3.5 text-[var(--v2-text-faint)]"
                                                        />
                                                      ) : (
                                                        <Check
                                                          aria-label="Terkirim ke server"
                                                          className="size-3 text-[var(--v2-text-faint)]"
                                                        />
                                                      ))}
                                                  </span>
                                                </div>
                                              </>
                                            )}
                                            {reactionEmoji && !isDeleted && (
                                              <button
                                                type="button"
                                                onClick={(event) => {
                                                  event.stopPropagation();
                                                  void sendWaReaction(message, reactionEmoji);
                                                }}
                                                title="Klik untuk hapus reaksi"
                                                aria-label={`Reaksi ${reactionEmoji}`}
                                                className={`absolute -bottom-2.5 inline-flex h-5 items-center rounded-full border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-03)] px-1.5 text-[11px] leading-none shadow-[var(--v2-elevation-raised)] hover:bg-[var(--v2-row-hover)] ${
                                                  own ? 'left-2' : 'right-2'
                                                }`}
                                              >
                                                {reactionEmoji}
                                              </button>
                                            )}
                                          </div>

                                          {!failed && !isDeleted && menuOpen && (
                                            <div
                                              role="menu"
                                              aria-label="Opsi pesan"
                                              onClick={(event) => event.stopPropagation()}
                                              className={`absolute z-40 flex flex-col gap-1.5 ${
                                                own ? 'right-0' : 'left-0'
                                              } bottom-full mb-1.5`}
                                            >
                                              <div className="flex items-center gap-0.5 rounded-full border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] px-1.5 py-1 shadow-[var(--v2-elevation-floating)]">
                                                {WA_QUICK_REACTIONS.map((emoji) => (
                                                  <button
                                                    key={emoji}
                                                    type="button"
                                                    onClick={() => void sendWaReaction(message, emoji)}
                                                    aria-label={`Reaksi ${emoji}`}
                                                    className={`inline-flex size-8 items-center justify-center rounded-full text-[17px] leading-none transition-transform hover:scale-115 hover:bg-[var(--v2-row-hover)] ${
                                                      reactionEmoji === emoji
                                                        ? 'bg-[var(--v2-bg-layer-03)]'
                                                        : ''
                                                    }`}
                                                  >
                                                    {emoji}
                                                  </button>
                                                ))}
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setMenuEmojiExpanded((prev) => !prev)
                                                  }
                                                  aria-label="Emoji lainnya"
                                                  className="inline-flex size-8 items-center justify-center rounded-full bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
                                                >
                                                  <Plus aria-hidden="true" className="size-4" />
                                                </button>
                                              </div>
                                              {menuEmojiExpanded && (
                                                <div className="grid max-h-36 w-56 grid-cols-6 gap-0.5 overflow-y-auto rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] p-1.5 shadow-[var(--v2-elevation-floating)]">
                                                  {EMOJI_SET.map((emoji) => (
                                                    <button
                                                      key={emoji}
                                                      type="button"
                                                      onClick={() =>
                                                        void sendWaReaction(message, emoji)
                                                      }
                                                      className="inline-flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-base hover:bg-[var(--v2-row-hover)]"
                                                    >
                                                      {emoji}
                                                    </button>
                                                  ))}
                                                </div>
                                              )}
                                              <div className="w-48 overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] py-1 shadow-[var(--v2-elevation-floating)]">
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => {
                                                    setInfoMessage(message);
                                                    setMenuMessageId(null);
                                                  }}
                                                  className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                                                >
                                                  <Info aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />
                                                  Info pesan
                                                </button>
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => {
                                                    setMenuMessageId(null);
                                                    startReply(message);
                                                  }}
                                                  className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                                                >
                                                  <ReplyGlyph className="size-4 text-[var(--v2-text-muted)]" />
                                                  Balas
                                                </button>
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => {
                                                    setMenuMessageId(null);
                                                    void copyMessage(message);
                                                  }}
                                                  className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                                                >
                                                  <Copy aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />
                                                  Salin
                                                </button>
                                                {mode === 'admin' && (
                                                  <button
                                                    type="button"
                                                    role="menuitem"
                                                    onClick={() => {
                                                      setForwardMessage(message);
                                                      setForwardQuery('');
                                                      setMenuMessageId(null);
                                                    }}
                                                    className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                                                  >
                                                    <ForwardGlyph className="size-4 text-[var(--v2-text-muted)]" />
                                                    Teruskan
                                                  </button>
                                                )}
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => void toggleMessagePin(message)}
                                                  className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                                                >
                                                  <PinGlyph className="size-4 text-[var(--v2-text-muted)]" />
                                                  {message.pinned ? 'Lepas sematan' : 'Sematkan'}
                                                </button>
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => void toggleMessageStar(message)}
                                                  className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                                                >
                                                  <Star
                                                    aria-hidden="true"
                                                    className={`size-4 ${
                                                      message.starred
                                                        ? 'text-[var(--v2-warning-fg)] [&_path]:fill-current'
                                                        : 'text-[var(--v2-text-muted)]'
                                                    }`}
                                                  />
                                                  {message.starred ? 'Hapus bintang' : 'Bintangi'}
                                                </button>
                                                {canEdit && (
                                                  <button
                                                    type="button"
                                                    role="menuitem"
                                                    onClick={() => {
                                                      setEditingMessage(message);
                                                      setEditBody(message.body);
                                                      setMenuMessageId(null);
                                                    }}
                                                    className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                                                  >
                                                    <Pencil aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />
                                                    Edit
                                                  </button>
                                                )}
                                                <div className="my-1 border-t-[0.5px] border-[var(--v2-border-muted)]" />
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => {
                                                    setSelectMode(true);
                                                    setSelectedIds([message.id]);
                                                    setMenuMessageId(null);
                                                  }}
                                                  className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)]"
                                                >
                                                  <CheckSquare aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />
                                                  Pilih
                                                </button>
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  disabled={deletingIds.includes(message.id)}
                                                  onClick={() =>
                                                    void handleDeleteMessage(message, own)
                                                  }
                                                  className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] text-[var(--v2-danger-fg)] hover:bg-[var(--v2-danger-bg)]/50 disabled:opacity-50"
                                                >
                                                  <Trash2 aria-hidden="true" className="size-4" />
                                                  Hapus
                                                </button>
                                              </div>
                                            </div>
                                          )}

                                          {!failed && !isDeleted && !selectMode && (
                                            <div
                                              role="group"
                                              aria-label="Aksi pesan"
                                              className={`z-20 mt-1.5 items-center gap-1 rounded-full border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-03)] p-0.5 shadow-[var(--v2-elevation-floating)] transition-opacity sm:absolute sm:top-1/2 sm:mt-0 sm:-translate-y-1/2 ${
                                                own
                                                  ? 'sm:right-full sm:mr-1.5'
                                                  : 'sm:left-full sm:ml-1.5'
                                              } ${
                                                actionsVisible
                                                  ? 'flex opacity-100'
                                                  : 'pointer-events-none hidden opacity-0 sm:flex sm:group-hover:pointer-events-auto sm:group-hover:opacity-100 sm:group-focus-within:pointer-events-auto sm:group-focus-within:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100'
                                              }`}
                                            >
                                              <button
                                                type="button"
                                                onClick={() => void copyMessage(message)}
                                                aria-label="Salin pesan"
                                                title="Salin pesan"
                                                className="relative inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                                              >
                                                <Copy aria-hidden="true" className="size-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => startReply(message)}
                                                aria-label="Balas pesan"
                                                title="Balas pesan"
                                                className="relative inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                                              >
                                                <MessageSquareQuote
                                                  aria-hidden="true"
                                                  className="size-3.5"
                                                />
                                              </button>
                                              {mode === 'admin' && (
                                                <button
                                                  type="button"
                                                  onClick={() => setForwardMessage(message)}
                                                  aria-label="Teruskan pesan"
                                                  title="Teruskan pesan"
                                                  className="relative inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] transition-colors before:absolute before:-inset-2 before:content-[''] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                                                >
                                                  <svg
                                                    aria-hidden="true"
                                                    viewBox="0 0 24 24"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    strokeWidth="1.8"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    className="size-3.5"
                                                  >
                                                    <path d="M15 17l5-5-5-5" />
                                                    <path d="M4 18v-2a4 4 0 0 1 4-4h12" />
                                                  </svg>
                                                </button>
                                              )}
                                            </div>
                                          )}

                                          {failed && (
                                            <div className="mt-1 flex w-full flex-wrap items-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-2 py-1 text-[10px] text-[var(--v2-danger-fg)]">
                                              <span className="min-w-0 flex-1 basis-28">
                                                Gagal terkirim: {failed.error}
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() => void retryOutboxItem(failed)}
                                                disabled={retrying}
                                                className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-sm)] px-2.5 font-semibold text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-02)] disabled:opacity-50"
                                              >
                                                {retrying && (
                                                  <Loader2
                                                    aria-hidden="true"
                                                    className="size-3 animate-spin"
                                                  />
                                                )}
                                                Coba lagi
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => dismissOutboxItem(failed)}
                                                disabled={retrying}
                                                className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] px-2.5 font-medium transition-colors hover:bg-[var(--v2-bg-layer-02)] disabled:opacity-50"
                                              >
                                                Hapus
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                      </li>
                                    </Fragment>
                                  );
                                })}
                              </ol>
                            </section>
                          ))
                        )}
                      </>
                    )}
                  </div>
                  {!atBottom && (
                    <button
                      type="button"
                      onClick={() => scrollToBottom(true)}
                      aria-label={
                        unseenCount > 0
                          ? `${unseenCount} pesan baru, gulir ke bawah`
                          : 'Gulir ke pesan terbaru'
                      }
                      className="absolute bottom-3 left-1/2 inline-flex min-h-11 -translate-x-1/2 items-center gap-1.5 rounded-full border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] px-3 text-[11px] font-medium text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)] transition-colors hover:bg-[var(--v2-bg-layer-03)]"
                    >
                      <ArrowDown aria-hidden="true" className="size-3.5" />
                      {unseenCount > 0 ? `${unseenCount} pesan baru` : 'Pesan terbaru'}
                    </button>
                  )}
                </div>

                <div className="shrink-0 border-t-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2.5 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] sm:px-4 sm:py-3">
                  {selectMode ? (
                    <div className="flex items-center justify-between gap-2 rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 py-2">
                      <span className="text-xs font-medium text-[var(--v2-text-base)]">
                        {selectedIds.length} pesan dipilih
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={selectedIds.length === 0}
                          onClick={() => void copySelectedMessages()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-3 text-xs font-medium text-[var(--v2-text-base)] hover:bg-[var(--v2-bg-layer-03)] disabled:opacity-40"
                        >
                          <Copy aria-hidden="true" className="size-3.5" />
                          Salin
                        </button>
                        <button
                          type="button"
                          disabled={selectedIds.length === 0}
                          onClick={() => void deleteSelectedMessages()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 text-xs font-medium text-[var(--v2-danger-fg)] disabled:opacity-40"
                        >
                          <Trash2 aria-hidden="true" className="size-3.5" />
                          Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectMode(false);
                            setSelectedIds([]);
                          }}
                          className="inline-flex h-9 items-center justify-center rounded-[var(--radius-md)] px-2.5 text-xs text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : activeConversation.status === 'closed' ? (
                    <div className="flex flex-wrap items-center justify-center gap-2.5 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-3 py-2.5 text-center text-xs text-[var(--v2-text-muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Info aria-hidden="true" className="size-3.5 shrink-0" />
                        <span>
                          {mode === 'admin'
                            ? 'Percakapan ini telah ditutup.'
                            : 'Percakapan ditutup. Hubungi studio melalui WhatsApp untuk topik baru.'}
                        </span>
                      </span>
                      {mode === 'admin' && (
                        <button
                          type="button"
                          disabled={togglingStatus}
                          onClick={() => void toggleConversationStatus()}
                          className="inline-flex min-h-8 items-center rounded-[4px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] px-2.5 text-[11px] font-medium text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-03)] disabled:opacity-50"
                        >
                          {togglingStatus ? 'Membuka…' : 'Buka kembali'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        void handleSend();
                      }}
                      className="flex flex-col"
                    >
                      {replyTarget && (
                        <div className="mb-2 flex items-center gap-2 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2.5 py-2">
                          <MessageSquareQuote
                            aria-hidden="true"
                            className="size-4 shrink-0 text-[var(--v2-text-faint)]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-semibold text-[var(--v2-text-base)]">
                              Membalas {replyTarget.author}
                            </p>
                            <p className="truncate text-[11px] text-[var(--v2-text-muted)]">
                              {quoteSnippet(replyTarget.text, 90)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setReplyTarget(null)}
                            aria-label="Batalkan balasan"
                            title="Batalkan balasan"
                            className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                          >
                            <X aria-hidden="true" className="size-4" />
                          </button>
                        </div>
                      )}

                      {(attachment || attachingHere) && (
                        <div className="mb-2 flex items-center gap-2 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2 py-1.5">
                          {attachingHere ? (
                            <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-sm)] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-02)]">
                              <Loader2
                                aria-hidden="true"
                                className="size-4 animate-spin text-[var(--v2-text-muted)]"
                              />
                            </span>
                          ) : attachment && attachment.mime.startsWith('image/') ? (
                            <img
                              src={attachment.previewUrl}
                              alt=""
                              className="size-10 shrink-0 rounded-[var(--radius-sm)] border-[0.5px] border-[var(--v2-border-muted)] object-cover"
                            />
                          ) : (
                            <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-sm)] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-02)]">
                              <FileText
                                aria-hidden="true"
                                className="size-4 text-[var(--v2-text-muted)]"
                              />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-[var(--v2-text-base)]">
                              {attachingHere
                                ? `Mengunggah ${attachingName || 'berkas'}…`
                                : attachment?.name}
                            </p>
                            <p className="font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                              {attachingHere
                                ? 'Mohon tunggu hingga selesai'
                                : `${fileKindLabel(attachment?.mime ?? '')} · ${formatFileSize(
                                    attachment?.size ?? 0,
                                  )}`}
                            </p>
                          </div>
                          {!attachingHere && attachment && (
                            <button
                              type="button"
                              onClick={clearAttachment}
                              aria-label="Buang lampiran"
                              title="Buang lampiran"
                              className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                            >
                              <X aria-hidden="true" className="size-4" />
                            </button>
                          )}
                        </div>
                      )}

                      {!composer.trim() && !attachment && !replyTarget && (
                        <div
                          aria-label="Balasan cepat"
                          className="oc-chat-scrollbar mb-2 flex gap-1.5 overflow-x-auto pb-1"
                        >
                          {QUICK_REPLIES[mode].map((template) => (
                            <button
                              key={template}
                              type="button"
                              onClick={() => applyQuickReply(template)}
                              className="chip comfort-target shrink-0 px-2.5 text-[11px]"
                            >
                              {shortenQuickReply(template)}
                            </button>
                          ))}
                        </div>
                      )}

                      <div
                        ref={emojiWrapRef}
                        className="relative flex items-end gap-1.5 rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-1.5 shadow-[var(--v2-elevation-input)] transition-colors focus-within:border-[var(--v2-border-focus)]"
                      >
                        <label htmlFor="chat-attach" className="sr-only">
                          Lampirkan berkas
                        </label>
                        <input
                          ref={fileInputRef}
                          id="chat-attach"
                          type="file"
                          tabIndex={-1}
                          className="sr-only"
                          onChange={(event) => {
                            const file = event.target.files?.[0] ?? null;
                            void handleAttachFile(file);
                          }}
                        />
                        <input
                          ref={mediaFileInputRef}
                          type="file"
                          accept="image/*,video/*"
                          tabIndex={-1}
                          className="sr-only"
                          onChange={(event) => {
                            const file = event.target.files?.[0] ?? null;
                            event.target.value = '';
                            void handleAttachFile(file);
                          }}
                        />
                        <input
                          ref={audioFileInputRef}
                          type="file"
                          accept="audio/*"
                          tabIndex={-1}
                          className="sr-only"
                          onChange={(event) => {
                            const file = event.target.files?.[0] ?? null;
                            event.target.value = '';
                            void handleAttachFile(file);
                          }}
                        />
                        <input
                          ref={stickerFileInputRef}
                          type="file"
                          accept="image/png,image/webp,image/jpeg"
                          tabIndex={-1}
                          className="sr-only"
                          onChange={(event) => {
                            const file = event.target.files?.[0] ?? null;
                            event.target.value = '';
                            void handleAttachFile(file, true);
                          }}
                        />
                        <div ref={attachMenuWrapRef} className="relative shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (mode === 'admin') {
                                setAttachMenuOpen((open) => !open);
                              } else {
                                fileInputRef.current?.click();
                              }
                            }}
                            disabled={attaching || attachingHere}
                            aria-label="Lampirkan berkas"
                            aria-expanded={mode === 'admin' ? attachMenuOpen : undefined}
                            title="Lampirkan media, dokumen, kontak, polling, atau stiker"
                            className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                              attachMenuOpen
                                ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                                : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-03)] hover:text-[var(--v2-text-base)]'
                            }`}
                          >
                            {attachingHere ? (
                              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                            ) : mode === 'admin' ? (
                              <Plus
                                aria-hidden="true"
                                className={`size-5 transition-transform ${attachMenuOpen ? 'rotate-45' : ''}`}
                              />
                            ) : (
                              <Paperclip aria-hidden="true" className="size-4" />
                            )}
                          </button>

                          {mode === 'admin' && attachMenuOpen && (
                            <div
                              role="menu"
                              aria-label="Menu lampiran WhatsApp"
                              className="absolute bottom-full left-0 z-40 mb-2 w-52 overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] py-1.5 shadow-[var(--v2-elevation-floating)]"
                            >
                              {[
                                {
                                  label: 'Dokumen',
                                  color: 'text-[#8b5cf6]',
                                  icon: <FileText aria-hidden="true" className="size-4" />,
                                  action: () => {
                                    setAttachMenuOpen(false);
                                    fileInputRef.current?.click();
                                  },
                                },
                                {
                                  label: 'Foto & video',
                                  color: 'text-[#3b82f6]',
                                  icon: <ImageIcon aria-hidden="true" className="size-4" />,
                                  action: () => {
                                    setAttachMenuOpen(false);
                                    mediaFileInputRef.current?.click();
                                  },
                                },
                                {
                                  label: 'Kamera',
                                  color: 'text-[#ec4899]',
                                  icon: <Camera aria-hidden="true" className="size-4" />,
                                  action: () => void openCamera(),
                                },
                                {
                                  label: 'Audio',
                                  color: 'text-[var(--v2-warning-fg)]',
                                  icon: <Headphones aria-hidden="true" className="size-4" />,
                                  action: () => {
                                    setAttachMenuOpen(false);
                                    audioFileInputRef.current?.click();
                                  },
                                },
                                {
                                  label: 'Kontak',
                                  color: 'text-[#0ea5e9]',
                                  icon: <UserRound aria-hidden="true" className="size-4" />,
                                  action: () => {
                                    setAttachMenuOpen(false);
                                    setContactPickQuery('');
                                    setContactModalOpen(true);
                                    void loadWaContacts(false);
                                  },
                                },
                                {
                                  label: 'Lokasi',
                                  color: 'text-[#22c55e]',
                                  icon: <MapPin aria-hidden="true" className="size-4" />,
                                  action: () => {
                                    setAttachMenuOpen(false);
                                    setLocationModalOpen(true);
                                  },
                                },
                                {
                                  label: 'Polling',
                                  color: 'text-[#f59e0b]',
                                  icon: <BarChart3 aria-hidden="true" className="size-4" />,
                                  action: () => {
                                    setAttachMenuOpen(false);
                                    setPollModalOpen(true);
                                  },
                                },
                                {
                                  label: 'Acara',
                                  color: 'text-[#f43f5e]',
                                  icon: <CalendarDays aria-hidden="true" className="size-4" />,
                                  action: () => {
                                    setAttachMenuOpen(false);
                                    setEventModalOpen(true);
                                  },
                                },
                                {
                                  label: 'Stiker baru',
                                  color: 'text-[#10b981]',
                                  icon: <Sticker aria-hidden="true" className="size-4" />,
                                  action: () => {
                                    setAttachMenuOpen(false);
                                    stickerFileInputRef.current?.click();
                                  },
                                },
                              ].map((item) => (
                                <button
                                  key={item.label}
                                  type="button"
                                  role="menuitem"
                                  onClick={item.action}
                                  className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] font-medium text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-row-hover)]"
                                >
                                  <span className={item.color}>{item.icon}</span>
                                  {item.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {mode === 'admin' && voiceStatus !== 'idle' ? (
                          <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2">
                            <button
                              type="button"
                              onClick={discardVoice}
                              aria-label="Batalkan rekaman suara"
                              title="Hapus rekaman"
                              className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[var(--v2-danger-fg)] hover:bg-[var(--v2-danger-bg)]/50"
                            >
                              <Trash2 aria-hidden="true" className="size-4" />
                            </button>
                            {voiceStatus === 'preview' && voicePreviewUrl ? (
                              <audio src={voicePreviewUrl} controls className="h-8 min-w-0 flex-1" />
                            ) : (
                              <>
                                <span
                                  aria-hidden="true"
                                  className={`size-2 shrink-0 rounded-full ${
                                    voiceStatus === 'recording' ? 'animate-pulse bg-[var(--v2-danger-fg)]' : 'bg-[var(--v2-warning-fg)]'
                                  }`}
                                />
                                <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--v2-text-base)]">
                                  {formatDuration(voiceSeconds)}
                                </span>
                                <div aria-hidden="true" className="flex h-6 min-w-0 flex-1 items-center gap-[2px] overflow-hidden">
                                  {voiceLevels.map((pct, i) => (
                                    <span
                                      key={i}
                                      style={{ height: `${voiceStatus === 'paused' ? 20 : pct}%` }}
                                      className="w-[3px] flex-1 rounded-full bg-[var(--v2-success-fg)]/85 transition-[height] duration-75"
                                    />
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={togglePauseVoice}
                                  aria-label={voiceStatus === 'paused' ? 'Lanjutkan rekaman' : 'Jeda rekaman'}
                                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-03)] hover:text-[var(--v2-text-base)]"
                                >
                                  {voiceStatus === 'paused' ? (
                                    <Play aria-hidden="true" className="size-4" />
                                  ) : (
                                    <Pause aria-hidden="true" className="size-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => finishVoice('preview')}
                                  aria-label="Hentikan untuk pratinjau"
                                  title="Dengarkan dulu sebelum kirim"
                                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-03)] hover:text-[var(--v2-text-base)]"
                                >
                                  <StopCircle aria-hidden="true" className="size-4" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              disabled={sendingVoice}
                              onClick={() => finishVoice('send')}
                              aria-label="Kirim voice note"
                              title="Kirim voice note (PTT WhatsApp)"
                              className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--v2-success-fg)] text-[#080808] hover:opacity-90 disabled:opacity-40"
                            >
                              {sendingVoice ? (
                                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                              ) : (
                                <ArrowUp aria-hidden="true" className="size-4" />
                              )}
                            </button>
                          </div>
                        ) : (
                        <>
                        <div className="relative min-w-0 flex-1">
                          <label htmlFor="chat-composer" className="sr-only">
                            Tulis pesan
                          </label>
                          <textarea
                            ref={textareaRef}
                            id="chat-composer"
                            rows={1}
                            value={composer}
                            maxLength={maxComposerLength}
                            onChange={(event) => handleComposerChange(event.target.value)}
                            onPaste={handlePaste}
                            onKeyDown={(event) => {
                              if (
                                event.key === 'Enter' &&
                                !event.shiftKey &&
                                !event.nativeEvent.isComposing
                              ) {
                                event.preventDefault();
                                void handleSend();
                                return;
                              }
                              // Pintasan ala WhatsApp/Discord: ArrowUp saat kosong mengedit pesan terakhir sendiri.
                              if (
                                event.key === 'ArrowUp' &&
                                !composerRef.current &&
                                !event.shiftKey &&
                                !event.metaKey &&
                                !event.ctrlKey
                              ) {
                                const lastOwn = [...messagesRef.current]
                                  .reverse()
                                  .find(
                                    (m) =>
                                      m.sender === senderRole &&
                                      !m.deleted_at &&
                                      canEditMessage(m),
                                  );
                                if (lastOwn) {
                                  event.preventDefault();
                                  setEditingMessage(lastOwn);
                                  setEditBody(lastOwn.body);
                                }
                              }
                            }}
                            placeholder="Tulis pesan…"
                            className="block max-h-40 min-h-11 w-full resize-none bg-transparent py-2.5 pl-1 pr-11 text-base leading-relaxed text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)] focus-visible:outline-none sm:text-[14px]"
                          />
                          <button
                            type="button"
                            onClick={() => setEmojiOpen((open) => !open)}
                            aria-label="Sisipkan emoji"
                            title="Sisipkan emoji"
                            aria-expanded={emojiOpen}
                            className={`absolute bottom-0 right-0 inline-flex size-11 items-center justify-center rounded-full transition-colors ${
                              emojiOpen
                                ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                                : 'text-[var(--v2-text-faint)] hover:bg-[var(--v2-bg-layer-03)] hover:text-[var(--v2-text-base)]'
                            }`}
                          >
                            <Sticker aria-hidden="true" className="size-4" />
                          </button>
                        </div>

                        {mode === 'admin' && !composer.trim() && !attachment && (
                          <>
                            <button
                              type="button"
                              onClick={() => void openVideoNote()}
                              aria-label="Rekam pesan video singkat"
                              title="Pesan video singkat (maks 60 dtk)"
                              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-03)] hover:text-[var(--v2-text-base)]"
                            >
                              <VideoMsg aria-hidden="true" className="size-[18px]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void startVoiceRecording()}
                              aria-label="Rekam pesan suara"
                              title="Rekam voice note (PTT)"
                              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-03)] hover:text-[var(--v2-text-base)]"
                            >
                              <Mic aria-hidden="true" className="size-[18px]" />
                            </button>
                          </>
                        )}

                        <button
                          type="submit"
                          disabled={(!composer.trim() && !attachment) || attaching || attachingHere}
                          aria-label="Kirim pesan"
                          title="Kirim pesan (Enter)"
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)] transition-colors hover:bg-[var(--v2-bg-button-contrast-hover)] disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <ArrowUp aria-hidden="true" className="size-4" />
                        </button>
                        </>
                        )}

                        {emojiOpen && (
                          <div className="absolute bottom-full right-0 z-30 mb-2 w-[min(288px,calc(100vw-1rem))] rounded-[var(--radius-lg)] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] p-2 shadow-[var(--v2-elevation-floating)]">
                            <div className="flex items-center justify-between px-1 pb-1.5">
                              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                                Emoji
                              </p>
                              <button
                                type="button"
                                onClick={() => setEmojiOpen(false)}
                                aria-label="Tutup pilihan emoji"
                                title="Tutup pilihan emoji"
                                className="relative inline-flex size-9 items-center justify-center rounded-[var(--radius-sm)] text-[var(--v2-text-muted)] before:absolute before:-inset-1 before:content-[''] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                              >
                                <X aria-hidden="true" className="size-3.5" />
                              </button>
                            </div>
                            <div className="grid max-h-56 grid-cols-5 gap-1 overflow-y-auto">
                              {EMOJI_SET.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onMouseDown={(event) => event.preventDefault()}
                                  onClick={() => insertEmoji(emoji)}
                                  aria-label={`Sisipkan ${emoji}`}
                                  className="inline-flex size-11 items-center justify-center rounded-[var(--radius-sm)] text-lg leading-none transition-colors hover:bg-[var(--v2-row-hover)]"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="mt-1.5 hidden items-center justify-between gap-3 font-mono text-[9px] text-[var(--v2-text-faint)] sm:flex">
                        <span>Enter kirim · Shift + Enter baris baru</span>
                        <span
                          className={
                            composer.length > maxComposerLength * 0.9
                              ? 'text-[var(--v2-warning-fg)]'
                              : ''
                          }
                        >
                          {composer.length}/{maxComposerLength}
                        </span>
                      </div>
                    </form>
                  )}
                </div>
              </div>

              {detailsOpen && (
                <>
                  <div
                    aria-hidden="true"
                    onClick={() => setDetailsOpen(false)}
                    className="absolute inset-0 z-20 bg-[var(--v2-bg-deep)] opacity-70 xl:hidden"
                  />
                  <aside
                    id="chat-details-panel"
                    aria-label="Detail percakapan"
                    className="absolute inset-y-0 right-0 z-30 flex w-[min(320px,100%)] flex-col border-l-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] shadow-[var(--v2-elevation-floating)] xl:static xl:z-auto xl:w-[276px] xl:shrink-0 xl:shadow-none 2xl:w-[316px]"
                  >
                    <div className="flex h-14 shrink-0 items-center justify-between border-b-[0.5px] border-[var(--v2-border-muted)] px-4">
                      <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">
                        {mode === 'admin' ? 'Info kontak' : 'Detail percakapan'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setDetailsOpen(false)}
                        aria-label="Tutup detail percakapan"
                        title="Tutup detail percakapan"
                        className="inline-flex size-11 items-center justify-center rounded-[var(--radius-md)] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                      >
                        <X aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                    <div className="oc-chat-scrollbar min-h-0 flex-1 overflow-y-auto p-4">
                      <div
                        role="tablist"
                        aria-label="Tab info percakapan"
                        className="mb-4 grid grid-cols-5 gap-0.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-1 text-[10px] font-medium"
                      >
                        {(
                          [
                            ['info', 'Info'],
                            ['media', 'Media'],
                            ['docs', 'Dok'],
                            ['links', 'Link'],
                            ['starred', '★'],
                          ] as const
                        ).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={detailsTab === key}
                            title={key === 'starred' ? 'Pesan berbintang' : label}
                            onClick={() => setDetailsTab(key)}
                            className={`h-7 rounded-[4px] font-medium tabular-nums transition-colors ${
                              detailsTab === key
                                ? 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                                : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                            }`}
                          >
                            {label}
                            {key === 'media' && mediaItems.length > 0 ? ` ${mediaItems.length}` : ''}
                            {key === 'docs' && docItems.length > 0 ? ` ${docItems.length}` : ''}
                            {key === 'links' && linkItems.length > 0 ? ` ${linkItems.length}` : ''}
                            {key === 'starred' && starredItems.length > 0 ? ` ${starredItems.length}` : ''}
                          </button>
                        ))}
                      </div>

                      {detailsTab === 'media' ? (
                        mediaItems.length === 0 ? (
                          <p className="py-10 text-center text-xs text-[var(--v2-text-faint)]">
                            Belum ada foto atau video di obrolan ini.
                          </p>
                        ) : (
                          <div className="grid grid-cols-3 gap-1.5">
                            {mediaItems.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setLightboxMessageId(m.id);
                                  setLightboxZoom(1);
                                }}
                                className="relative aspect-square overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] hover:opacity-90"
                                title={m.body || m.attachment?.name || 'Media'}
                              >
                                {m.attachment?.mime.startsWith('video/') ? (
                                  <video
                                    src={m.attachment.url}
                                    muted
                                    preload="metadata"
                                    className="size-full object-cover"
                                  />
                                ) : (
                                  <img
                                    src={m.attachment?.url}
                                    alt={m.attachment?.name || 'Media'}
                                    loading="lazy"
                                    className="size-full object-cover"
                                  />
                                )}
                              </button>
                            ))}
                          </div>
                        )
                      ) : detailsTab === 'docs' ? (
                        docItems.length === 0 ? (
                          <p className="py-10 text-center text-xs text-[var(--v2-text-faint)]">
                            Belum ada dokumen di obrolan ini.
                          </p>
                        ) : (
                          <ul className="space-y-1.5">
                            {docItems.map((m) => (
                              <li key={m.id}>
                                <a
                                  href={m.attachment?.url || undefined}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-2.5 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-2.5 hover:bg-[var(--v2-bg-layer-02)]"
                                >
                                  <FileText aria-hidden="true" className="size-4 shrink-0 text-[var(--v2-text-muted)]" />
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-xs font-medium text-[var(--v2-text-base)]">
                                      {m.attachment?.name}
                                    </span>
                                    <span className="block font-mono text-[9.5px] text-[var(--v2-text-faint)]">
                                      {formatFileSize(m.attachment?.size ?? 0)} · {messageClock(m.created_at)}
                                    </span>
                                  </span>
                                  <Download aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-faint)]" />
                                </a>
                              </li>
                            ))}
                          </ul>
                        )
                      ) : detailsTab === 'starred' ? (
                        starredItems.length === 0 ? (
                          <p className="py-10 text-center text-xs text-[var(--v2-text-faint)]">
                            Belum ada pesan berbintang di obrolan ini.
                          </p>
                        ) : (
                          <ul className="space-y-1.5">
                            {starredItems.map((item) => (
                              <li key={item.id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const el = scrollRef.current?.querySelector<HTMLElement>(
                                      `[data-message-id="${item.id}"]`,
                                    );
                                    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
                                      setDetailsOpen(false);
                                    }
                                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  }}
                                  className="w-full rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-2.5 text-left hover:bg-[var(--v2-bg-layer-02)]"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--v2-text-faint)]">
                                    <span className="flex items-center gap-1 font-medium text-[var(--v2-warning-fg)]">
                                      <Star aria-hidden="true" className="size-3 [&_path]:fill-current" />
                                      {item.sender_name}
                                    </span>
                                    <span className="font-mono">{relativeTimeLabel(item.created_at)}</span>
                                  </div>
                                  <p className="mt-1 line-clamp-2 text-xs text-[var(--v2-text-base)]">
                                    {item.body || item.attachment?.name || 'Lampiran media'}
                                  </p>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )
                      ) : detailsTab === 'links' ? (
                        linkItems.length === 0 ? (
                          <p className="py-10 text-center text-xs text-[var(--v2-text-faint)]">
                            Belum ada tautan yang dibagikan.
                          </p>
                        ) : (
                          <ul className="space-y-1.5">
                            {linkItems.map((link) => (
                              <li key={link.id}>
                                <a
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-2.5 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-2.5 hover:bg-[var(--v2-bg-layer-02)]"
                                >
                                  <Link2 aria-hidden="true" className="size-4 shrink-0 text-[var(--v2-text-accent)]" />
                                  <span className="min-w-0 flex-1 truncate text-xs text-[var(--v2-text-accent)]">
                                    {link.url}
                                  </span>
                                </a>
                              </li>
                            ))}
                          </ul>
                        )
                      ) : (
                      <>
                      <div className="flex flex-col items-center text-center">
                        <button
                          type="button"
                          onClick={() =>
                            openProfilePhoto({
                              name: displayConversationName(activeConversation, mode),
                              wa: activeConversation.customer_wa,
                              avatarUrl: mode === 'admin' ? activeConversation.avatar_url : undefined,
                              conversationId: activeConversation.id,
                            })
                          }
                          aria-label="Perbesar foto profil"
                          title="Klik untuk melihat foto profil penuh"
                          className="rounded-full transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--v2-border-focus)]"
                        >
                          <WaAvatar
                            name={displayConversationName(activeConversation, mode)}
                            src={mode === 'admin' ? activeConversation.avatar_url : undefined}
                            sizeClass="size-16"
                            textClass="text-base"
                            highlighted
                          />
                        </button>
                        {mode === 'admin' && editingName ? (
                          <form
                            onSubmit={(event) => void saveContactName(event)}
                            className="mt-3 flex w-full gap-1.5"
                          >
                            <label htmlFor="chat-edit-name" className="sr-only">
                              Nama kontak
                            </label>
                            <input
                              id="chat-edit-name"
                              value={draftName}
                              onChange={(event) => setDraftName(event.target.value)}
                              maxLength={80}
                              placeholder="Nama kontak"
                              className="h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border-[0.5px] border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-01)] px-2.5 text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
                            />
                            <button
                              type="submit"
                              disabled={savingName || !draftName.trim()}
                              aria-label="Simpan nama"
                              className="inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)] disabled:opacity-40"
                            >
                              <Check aria-hidden="true" className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingName(false)}
                              aria-label="Batal ubah nama"
                              className="inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border-[0.5px] border-[var(--v2-border-base)] text-[var(--v2-text-muted)]"
                            >
                              <X aria-hidden="true" className="size-3.5" />
                            </button>
                          </form>
                        ) : (
                          <div className="mt-3 flex items-center justify-center gap-1.5">
                            <p className="text-sm font-semibold text-[var(--v2-text-base)]">
                              {displayConversationName(activeConversation, mode)}
                            </p>
                            {mode === 'admin' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDraftName(displayConversationName(activeConversation, mode));
                                  setEditingName(true);
                                }}
                                aria-label="Ubah nama kontak"
                                title="Ubah nama kontak"
                                className="relative inline-flex size-7 items-center justify-center rounded-full text-[var(--v2-text-faint)] before:absolute before:-inset-1.5 before:content-[''] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                              >
                                <Pencil aria-hidden="true" className="size-3" />
                              </button>
                            )}
                          </div>
                        )}
                        {mode === 'admin' && (
                          <p className="mt-0.5 font-mono text-[11px] text-[var(--v2-text-muted)]">
                            {formatWaDisplay(activeConversation.customer_wa)}
                          </p>
                        )}
                        <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border-[0.5px] border-[var(--v2-border-base)] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--v2-text-muted)]">
                          <span
                            aria-hidden="true"
                            className={`size-1.5 rounded-full ${
                              activeConversation.status === 'open'
                                ? 'bg-[var(--v2-success-fg)]'
                                : 'bg-[var(--v2-text-faint)]'
                            }`}
                          />
                          {activeConversation.status === 'open' ? 'Aktif' : 'Ditutup'}
                        </span>
                      </div>

                      {mode === 'admin' && (
                        <>
                          <div className="mt-4 grid grid-cols-4 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setThreadSearchOpen(true);
                                window.setTimeout(() => threadSearchRef.current?.focus(), 40);
                              }}
                              className="flex flex-col items-center gap-1 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] py-2 text-[10px] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]"
                            >
                              <Search aria-hidden="true" className="size-4 text-[var(--v2-text-base)]" />
                              <span>Cari</span>
                            </button>
                            <button
                              type="button"
                              aria-label="Salin nomor"
                              title="Salin nomor WhatsApp"
                              onClick={() => void copyNumber(activeConversation.customer_wa)}
                              className="flex flex-col items-center gap-1 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] py-2 text-[10px] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]"
                            >
                              <Copy aria-hidden="true" className="size-4 text-[var(--v2-text-base)]" />
                              <span>Salin</span>
                            </button>
                            {waLink ? (
                              <a
                                href={waLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex flex-col items-center gap-1 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] py-2 text-[10px] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]"
                              >
                                <ExternalLink aria-hidden="true" className="size-4 text-[var(--v2-success-fg)]" />
                                <span>WA</span>
                              </a>
                            ) : (
                              <span
                                aria-disabled="true"
                                className="flex flex-col items-center gap-1 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] py-2 text-[10px] text-[var(--v2-text-faint)] opacity-50"
                              >
                                <ExternalLink aria-hidden="true" className="size-4" />
                                <span>WA</span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                showToast(
                                  'Panggilan suara/video dibatasi protokol WhatsApp (platform_limited).',
                                  'info',
                                )
                              }
                              className="flex flex-col items-center gap-1 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] py-2 text-[10px] text-[var(--v2-text-faint)] transition-colors hover:bg-[var(--v2-row-hover)]"
                              title="Dibatasi kebijakan/protokol WhatsApp"
                            >
                              <Headphones aria-hidden="true" className="size-4" />
                              <span>Suara</span>
                            </button>
                          </div>

                          <section className="mt-3 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-3">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
                                Catatan pelanggan
                              </p>
                              {!editingNote && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDraftNote(activeNote);
                                    setEditingNote(true);
                                  }}
                                  aria-label="Ubah catatan pelanggan"
                                  className="relative inline-flex size-6 items-center justify-center rounded-full text-[var(--v2-text-faint)] before:absolute before:-inset-2 before:content-[''] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                                >
                                  <Pencil aria-hidden="true" className="size-3" />
                                </button>
                              )}
                            </div>
                            {editingNote ? (
                              <div className="mt-2 space-y-2">
                                <textarea
                                  rows={3}
                                  maxLength={600}
                                  value={draftNote}
                                  onChange={(e) => setDraftNote(e.target.value)}
                                  placeholder="Tulis catatan tentang pelanggan, bahan favorit, atau jadwal ambil…"
                                  className="w-full rounded-[6px] border-[0.5px] border-[var(--v2-border-focus)] bg-[var(--v2-bg-base)] px-2.5 py-2 text-[12px] text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
                                />
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingNote(false)}
                                    className="rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] px-2.5 py-1 text-[11px] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => saveConversationNote(activeConversation.id, draftNote)}
                                    className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-medium text-[var(--v2-text-inverse)]"
                                  >
                                    Simpan
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setDraftNote(activeNote);
                                  setEditingNote(true);
                                }}
                                className="mt-1.5 block w-full text-left text-[12px] leading-snug text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
                              >
                                {activeNote || 'Tambah catatan tentang pelanggan…'}
                              </button>
                            )}
                          </section>
                        </>
                      )}

                      <section className="mt-3 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-3">
                        <button
                          type="button"
                          onClick={() => setDetailsTab('media')}
                          className="flex w-full items-center justify-between gap-2 text-left"
                        >
                          <span className="flex items-center gap-2 text-[12px] font-medium text-[var(--v2-text-base)]">
                            <ImageIcon aria-hidden="true" className="size-3.5 text-[var(--v2-text-muted)]" />
                            <span>Media, tautan &amp; dokumen</span>
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                            <span>{mediaItems.length + docItems.length + linkItems.length}</span>
                            <ChevronRight aria-hidden="true" className="size-3.5" />
                          </span>
                        </button>
                        {mediaItems.length > 0 && (
                          <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                            {mediaItems.slice(-4).reverse().map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setLightboxMessageId(m.id);
                                  setLightboxZoom(1);
                                }}
                                className="relative aspect-square overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] hover:opacity-90"
                                title={m.attachment?.name || 'Media'}
                              >
                                {m.attachment?.mime.startsWith('video/') ? (
                                  <video
                                    src={m.attachment.url}
                                    muted
                                    preload="metadata"
                                    className="size-full object-cover"
                                  />
                                ) : (
                                  <img
                                    src={m.attachment?.url}
                                    alt={m.attachment?.name || 'Media'}
                                    loading="lazy"
                                    className="size-full object-cover"
                                  />
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </section>

                      <div className="mt-3 divide-y divide-[var(--v2-border-muted)] rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] text-[12px]">
                        <button
                          type="button"
                          onClick={() => setDetailsTab('starred')}
                          className="flex min-h-10 w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[var(--v2-row-hover)]"
                        >
                          <span className="flex items-center gap-2.5 text-[var(--v2-text-base)]">
                            <Star aria-hidden="true" className="size-3.5 text-[var(--v2-warning-fg)]" />
                            <span>Pesan berbintang</span>
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                            {starredItems.length}
                          </span>
                        </button>

                        {mode === 'admin' && (
                          <>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isConversationMuted(activeConversation)}
                              onClick={() => {
                                const muted = isConversationMuted(activeConversation);
                                void updateConversationMeta(
                                  activeConversation,
                                  {
                                    mutedUntil: muted
                                      ? null
                                      : new Date(Date.now() + 7 * 86_400_000).toISOString(),
                                  },
                                  muted ? 'Notifikasi diaktifkan.' : 'Obrolan dibisukan 7 hari.',
                                );
                              }}
                              className="flex min-h-10 w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[var(--v2-row-hover)]"
                            >
                              <span className="flex items-center gap-2.5 text-[var(--v2-text-base)]">
                                <BellOff aria-hidden="true" className="size-3.5 text-[var(--v2-text-muted)]" />
                                <span>Bisukan notifikasi</span>
                              </span>
                              <span
                                aria-hidden="true"
                                className={`inline-flex h-5 w-9 items-center rounded-full border-[0.5px] p-0.5 transition-colors ${
                                  isConversationMuted(activeConversation)
                                    ? 'justify-end border-[var(--v2-success-border)] bg-[var(--v2-success-bg)]'
                                    : 'justify-start border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-03)]'
                                }`}
                              >
                                <span
                                  className={`size-3.5 rounded-full ${
                                    isConversationMuted(activeConversation)
                                      ? 'bg-[var(--v2-success-fg)]'
                                      : 'bg-[var(--v2-text-muted)]'
                                  }`}
                                />
                              </span>
                            </button>

                            <button
                              type="button"
                              role="switch"
                              aria-checked={Boolean(activeConversation.favorite)}
                              onClick={() =>
                                void updateConversationMeta(
                                  activeConversation,
                                  { favorite: !activeConversation.favorite },
                                  activeConversation.favorite
                                    ? 'Dihapus dari favorit.'
                                    : 'Ditambahkan ke favorit.',
                                )
                              }
                              className="flex min-h-10 w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[var(--v2-row-hover)]"
                            >
                              <span className="flex items-center gap-2.5 text-[var(--v2-text-base)]">
                                <Heart
                                  aria-hidden="true"
                                  className={`size-3.5 ${
                                    activeConversation.favorite
                                      ? 'text-rose-400 [&_path]:fill-current'
                                      : 'text-[var(--v2-text-muted)]'
                                  }`}
                                />
                                <span>Favorit</span>
                              </span>
                              <span
                                aria-hidden="true"
                                className={`inline-flex h-5 w-9 items-center rounded-full border-[0.5px] p-0.5 transition-colors ${
                                  activeConversation.favorite
                                    ? 'justify-end border-[var(--v2-success-border)] bg-[var(--v2-success-bg)]'
                                    : 'justify-start border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-03)]'
                                }`}
                              >
                                <span
                                  className={`size-3.5 rounded-full ${
                                    activeConversation.favorite
                                      ? 'bg-[var(--v2-success-fg)]'
                                      : 'bg-[var(--v2-text-muted)]'
                                  }`}
                                />
                              </span>
                            </button>

                            <div className="px-3 py-2">
                              <button
                                type="button"
                                aria-expanded={labelPickerOpen}
                                onClick={() => setLabelPickerOpen((v) => !v)}
                                className="flex min-h-6 w-full items-center justify-between gap-2 text-left"
                              >
                                <span className="flex items-center gap-2.5 text-[var(--v2-text-base)]">
                                  <Tag aria-hidden="true" className="size-3.5 text-[var(--v2-text-muted)]" />
                                  <span>Label / daftar</span>
                                </span>
                                <span className="font-mono text-[10px] text-[var(--v2-text-faint)]">
                                  {activeConversation.list_label || 'Pilih'}
                                </span>
                              </button>
                              {labelPickerOpen && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {CHAT_LIST_LABELS.map((lbl) => {
                                    const activeLbl = activeConversation.list_label === lbl;
                                    const meta = chatLabelColorMeta(lbl);
                                    return (
                                      <button
                                        key={lbl}
                                        type="button"
                                        onClick={() =>
                                          void updateConversationMeta(
                                            activeConversation,
                                            { listLabel: activeLbl ? '' : lbl },
                                            activeLbl ? 'Label dihapus.' : `Label diatur ke ${lbl}.`,
                                          )
                                        }
                                        className={`inline-flex items-center gap-1 rounded-[4px] border-[0.5px] px-2 py-0.5 text-[10px] ${
                                          activeLbl
                                            ? meta.badge
                                            : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                                        }`}
                                      >
                                        <span aria-hidden="true" className={`size-1.5 rounded-full ${meta.dot}`} />
                                        {lbl}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </>
                        )}

                        <div className="px-3 py-2">
                          <button
                            type="button"
                            aria-expanded={themePickerOpen}
                            onClick={() => setThemePickerOpen((v) => !v)}
                            className="flex min-h-6 w-full items-center justify-between gap-2 text-left"
                          >
                            <span className="flex items-center gap-2.5 text-[var(--v2-text-base)]">
                              <span
                                aria-hidden="true"
                                style={{ backgroundColor: activeTheme.swatch }}
                                className="inline-block size-3.5 rounded-full border-[0.5px] border-[var(--v2-border-strong)]"
                              />
                              <span>Tema obrolan</span>
                            </span>
                            <span className="font-mono text-[10px] text-[var(--v2-text-faint)]">
                              {activeTheme.label}
                            </span>
                          </button>
                          {themePickerOpen && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {CHAT_THEMES.map((t) => {
                                const selected = activeTheme.id === t.id;
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => setConversationTheme(activeConversation.id, t.id)}
                                    className={`inline-flex items-center gap-1.5 rounded-[4px] border-[0.5px] px-2 py-1 text-[10px] ${
                                      selected
                                        ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                                        : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                                    }`}
                                  >
                                    <span
                                      aria-hidden="true"
                                      style={{ backgroundColor: t.swatch }}
                                      className="size-2.5 rounded-full border-[0.5px] border-[var(--v2-border-strong)]"
                                    />
                                    {t.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="space-y-0.5 px-3 py-2 text-[11px] text-[var(--v2-text-faint)]">
                          <p className="font-medium text-[var(--v2-text-muted)]">Enkripsi &amp; fitur WA</p>
                          <p className="leading-snug">
                            Lampiran memakai URL HMAC &amp; TLS di server in.torma. Pesan sementara,
                            kunci E2EE pribadi, blokir &amp; laporkan dikelola di perangkat WhatsApp
                            (<span className="font-mono text-[10px]">platform_limited</span>).
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => togglePin(activeConversation.id)}
                        aria-pressed={pinnedSet.has(activeConversation.id)}
                        className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-[11px] font-medium text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-02)]"
                      >
                        <Star
                          aria-hidden="true"
                          className={`size-3.5 ${
                            pinnedSet.has(activeConversation.id)
                              ? '[&_path]:fill-current text-[var(--v2-warning-fg)]'
                              : 'text-[var(--v2-text-muted)]'
                          }`}
                        />
                        {pinnedSet.has(activeConversation.id)
                          ? 'Lepas sematan'
                          : 'Sematkan percakapan'}
                      </button>

                      <button
                        type="button"
                        onClick={() => void exportActiveConversation()}
                        disabled={exportingChat || messages.length === 0}
                        title="Unduh obrolan sebagai berkas teks"
                        className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-[11px] font-medium text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-02)] disabled:opacity-50"
                      >
                        {exportingChat ? (
                          <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
                        ) : (
                          <Download aria-hidden="true" className="size-3.5" />
                        )}
                        {exportingChat ? 'Mengekspor…' : 'Ekspor obrolan (.txt)'}
                      </button>

                      {mode === 'admin' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void syncActiveThreadWa()}
                            disabled={syncingThreadWa}
                            className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-[11px] font-medium text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-02)] disabled:opacity-50"
                          >
                            <History
                              aria-hidden="true"
                              className={`size-3.5 ${syncingThreadWa ? 'animate-spin' : ''}`}
                            />
                            {syncingThreadWa ? 'Menarik riwayat…' : 'Tarik riwayat WhatsApp'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleConversationStatus()}
                            disabled={togglingStatus}
                            className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-[11px] font-medium text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] disabled:opacity-50"
                          >
                            {activeConversation.status === 'open'
                              ? 'Tutup obrolan'
                              : 'Buka kembali obrolan'}
                          </button>
                        </>
                      )}

                      <dl className="mt-4 divide-y divide-[var(--v2-border-muted)] rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] text-[11px]">
                        <div className="flex items-start justify-between gap-3 px-3 py-2.5">
                          <dt className="text-[var(--v2-text-faint)]">Status</dt>
                          <dd className="text-right font-medium text-[var(--v2-text-base)]">
                            {activeConversation.status === 'open' ? 'Aktif' : 'Ditutup'}
                          </dd>
                        </div>
                        {mode === 'admin' && (
                          <div className="flex items-start justify-between gap-3 px-3 py-2.5">
                            <dt className="text-[var(--v2-text-faint)]">WhatsApp</dt>
                            <dd className="text-right font-mono tabular-nums text-[var(--v2-text-base)]">
                              {formatWaDisplay(activeConversation.customer_wa)}
                            </dd>
                          </div>
                        )}
                        <div className="flex items-start justify-between gap-3 px-3 py-2.5">
                          <dt className="text-[var(--v2-text-faint)]">Dibuat</dt>
                          <dd className="text-right font-medium text-[var(--v2-text-base)]">
                            {formatDateLong(activeConversation.created_at)}
                          </dd>
                        </div>
                        <div className="flex items-start justify-between gap-3 px-3 py-2.5">
                          <dt className="text-[var(--v2-text-faint)]">Aktivitas terakhir</dt>
                          <dd className="text-right font-medium text-[var(--v2-text-base)]">
                            {relativeTimeLabel(activeConversation.last_message_at)}
                          </dd>
                        </div>
                        <div className="flex items-start justify-between gap-3 px-3 py-2.5">
                          <dt className="text-[var(--v2-text-faint)]">Pesan dimuat</dt>
                          <dd className="text-right font-medium tabular-nums text-[var(--v2-text-base)]">
                            {messages.length}
                            {hasMore ? '+' : ''}
                          </dd>
                        </div>
                      </dl>

                      {mode === 'admin' && capabilities && (
                        <section
                          aria-label="Status kapabilitas inbox"
                          className="mt-4 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                              Kapabilitas · {capabilities.activeProvider.toUpperCase()}
                            </p>
                            <span
                              className={`rounded-[4px] border-[0.5px] px-1.5 py-0.5 font-mono text-[9.5px] ${
                                capabilities.connected
                                  ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                                  : capabilities.configured
                                    ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]'
                              }`}
                            >
                              {capabilities.connected
                                ? 'Terhubung'
                                : capabilities.configured
                                  ? 'Menunggu sesi'
                                  : 'Belum diatur'}
                            </span>
                          </div>
                          <p className="mt-1.5 font-mono text-[10px] text-[var(--v2-text-faint)]">
                            Engine: {capabilities.bloodEngine} · catatan internal diblokir dari remote
                          </p>
                          <ul className="mt-2.5 space-y-1.5 text-[11px]">
                            {capabilities.capabilities.slice(0, 8).map((cap) => (
                              <li key={cap.key} className="flex items-start justify-between gap-2">
                                <span className="text-[var(--v2-text-muted)]">{cap.label}</span>
                                <span
                                  className={`shrink-0 font-mono text-[9.5px] ${
                                    cap.status === 'available'
                                      ? 'text-[var(--v2-success-fg)]'
                                      : cap.status === 'requires_connection'
                                        ? 'text-[var(--v2-warning-fg)]'
                                        : 'text-[var(--v2-text-faint)]'
                                  }`}
                                >
                                  {cap.status === 'available'
                                    ? 'aktif'
                                    : cap.status === 'requires_connection'
                                      ? 'butuh WA'
                                      : 'terbatas'}
                                </span>
                              </li>
                            ))}
                          </ul>
                          <AppLink
                            href="/admin/integrations"
                            className="mt-3 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 text-[11px] font-medium text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-02)]"
                          >
                            <ExternalLink aria-hidden="true" className="size-3" />
                            <span>Buka Integration Center</span>
                          </AppLink>
                        </section>
                      )}

                      {mode === 'admin' && (
                        <div className="mt-3 divide-y divide-[var(--v2-border-muted)] rounded-[8px] border-[0.5px] border-[var(--v2-danger-border)]/45 bg-[var(--v2-bg-layer-01)] text-[12px]">
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmChatAction({ kind: 'clear', conversation: activeConversation })
                            }
                            className="flex min-h-10 w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--v2-danger-fg)] hover:bg-[var(--v2-danger-bg)]/45"
                          >
                            <Minus aria-hidden="true" className="size-3.5" />
                            <span>Bersihkan obrolan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmChatAction({ kind: 'delete', conversation: activeConversation })
                            }
                            className="flex min-h-10 w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--v2-danger-fg)] hover:bg-[var(--v2-danger-bg)]/45"
                          >
                            <Trash2 aria-hidden="true" className="size-3.5" />
                            <span>Hapus obrolan</span>
                          </button>
                        </div>
                      )}

                      <p className="mt-3 text-[10px] leading-relaxed text-[var(--v2-text-faint)]">
                        {mode === 'admin'
                          ? 'Sematan dan draf tersimpan di peramban ini saja. Pesan tetap tersimpan di server studio.'
                          : 'Sematan dan draf tersimpan di peramban ini saja. Balasan studio juga dikirim ke WhatsApp Anda bila nomor terdaftar.'}
                      </p>
                      </>
                      )}
                    </div>
                  </aside>
                </>
              )}

              {dragActive && (
                <div className="pointer-events-none absolute inset-2 z-40 grid place-items-center rounded-[var(--radius-lg)] border-2 border-dashed border-[var(--v2-border-focus)] bg-[var(--v2-bg-deep)] px-4 text-center">
                  <div>
                    <Paperclip
                      aria-hidden="true"
                      className="mx-auto size-6 text-[var(--v2-text-base)]"
                    />
                    <p className="mt-2 text-sm font-semibold text-[var(--v2-text-base)]">
                      Lepaskan berkas untuk melampirkan
                    </p>
                    <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
                      Berkas diunggah ke Drive lalu siap dikirim bersama pesan.
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div
              className="oc-chat-wallpaper relative flex h-full min-h-80 flex-col items-center justify-center px-6 text-center"
            >
              <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]/80 p-1 backdrop-blur-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('minimized')}
                  aria-label="Minimalkan Inbox Studio"
                  title="Minimalkan"
                  className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                >
                  <Minus aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode((v) => (v === 'maximized' ? 'normal' : 'maximized'))}
                  aria-label={viewMode === 'maximized' ? 'Kembalikan ukuran normal' : 'Maksimalkan layar penuh'}
                  title={viewMode === 'maximized' ? 'Kembalikan (Ctrl+Alt+M)' : 'Maksimalkan (Ctrl+Alt+M)'}
                  className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                >
                  {viewMode === 'maximized' ? (
                    <Minimize2 aria-hidden="true" className="size-4" />
                  ) : (
                    <Maximize2 aria-hidden="true" className="size-4" />
                  )}
                </button>
              </div>
              <img
                src="/int.svg"
                alt="in.torma"
                width={130}
                height={28}
                className="h-7 w-auto opacity-85"
              />
              <p className="mt-4 text-base font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                Inbox Studio terhubung ke WhatsApp
              </p>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--v2-text-muted)]">
                Pilih percakapan di sebelah kiri atau buka tab Kontak WA untuk mulai membalas
                pesan secara real-time.
              </p>
              {mode === 'admin' && (
                <button
                  type="button"
                  onClick={() => void syncAllWa(true, false)}
                  disabled={syncingWa}
                  className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] transition-colors hover:bg-[var(--v2-bg-button-contrast-hover)] disabled:opacity-50"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className={`size-3.5 ${syncingWa ? 'animate-spin' : ''}`}
                  />
                  {syncingWa ? 'Menyinkronkan…' : 'Sinkronkan WhatsApp'}
                </button>
              )}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 font-mono text-[10px] text-[var(--v2-text-faint)]">
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="rounded-[var(--radius-xs)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-1.5 py-0.5 text-[9px] text-[var(--v2-text-muted)]">
                    {shortcutHint}
                  </kbd>
                  Cari
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="rounded-[var(--radius-xs)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-1.5 py-0.5 text-[9px] text-[var(--v2-text-muted)]">
                    Alt ↑↓
                  </kbd>
                  Pindah chat
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="rounded-[var(--radius-xs)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-1.5 py-0.5 text-[9px] text-[var(--v2-text-muted)]">
                    Esc
                  </kbd>
                  Tutup chat
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="rounded-[var(--radius-xs)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-1.5 py-0.5 text-[9px] text-[var(--v2-text-muted)]">
                    Ctrl+Alt+M
                  </kbd>
                  Layar penuh
                </span>
                <button
                  type="button"
                  onClick={() => setShortcutsOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2.5 py-0.5 text-[10px] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]"
                >
                  <kbd className="font-mono">?</kbd>
                  Semua pintasan
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {waMediaDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau media sebelum kirim"
          onClick={clearWaMediaDraft}
          className="fixed inset-0 z-[70] flex flex-col bg-black/85 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="mx-auto flex h-full w-full max-w-2xl flex-col"
          >
            <div className="flex items-center justify-between gap-2 pb-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{waMediaDraft.name}</p>
                <p className="font-mono text-[10px] text-white/60">
                  {fileKindLabel(waMediaDraft.mime)} · {formatFileSize(waMediaDraft.size)} · Kirim langsung ke WhatsApp
                </p>
              </div>
              <button
                type="button"
                onClick={clearWaMediaDraft}
                aria-label="Tutup pratinjau media"
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[rgba(255,255,255,0.1)] text-white hover:bg-[rgba(255,255,255,0.2)]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <div className="grid min-h-0 flex-1 place-items-center overflow-hidden rounded-[8px] border-[0.5px] border-white/15 bg-[#080808] p-3">
              {waMediaDraft.asSticker ? (
                <div className="flex flex-col items-center gap-4">
                  <div
                    className="grid size-52 place-items-center rounded-[8px] border border-white/10 p-3"
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg,#18181b 25%,transparent 25%),linear-gradient(-45deg,#18181b 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#18181b 75%),linear-gradient(-45deg,transparent 75%,#18181b 75%)',
                      backgroundSize: '18px 18px',
                      backgroundPosition: '0 0,0 9px,9px -9px,-9px 0',
                      backgroundColor: '#101012',
                    }}
                  >
                    <img
                      src={waMediaDraft.previewUrl}
                      alt={waMediaDraft.name}
                      className="max-h-44 max-w-44 object-contain [filter:drop-shadow(0_2px_10px_rgba(0,0,0,0.45))]"
                    />
                  </div>
                  <div className="w-full max-w-sm rounded-[8px] border-[0.5px] border-white/15 bg-[var(--v2-bg-layer-01)] p-3 text-white">
                    <div className="flex items-center justify-between gap-2 pb-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <Volume2 aria-hidden="true" className="size-3.5 text-[var(--v2-success-fg)]" />
                        Suara Stiker (opsional)
                      </span>
                      <span className="font-mono text-[10px] text-white/50">Maks 10 detik · 1,5 MB</span>
                    </div>
                    <input
                      ref={stickerAudioInputRef}
                      type="file"
                      accept="audio/*"
                      tabIndex={-1}
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0] ?? null;
                        event.target.value = '';
                        void handlePickStickerAudio(file);
                      }}
                    />
                    {stickerAudioDraft ? (
                      <div className="space-y-2">
                        <audio src={stickerAudioDraft.previewUrl} controls className="h-9 w-full" />
                        <div className="flex items-center justify-between gap-2 text-[11px] text-white/70">
                          <span className="truncate">
                            {stickerAudioDraft.name} · {formatFileSize(stickerAudioDraft.size)}
                          </span>
                          <button
                            type="button"
                            onClick={clearStickerAudioDraft}
                            className="shrink-0 text-[var(--v2-danger-fg)] hover:brightness-110"
                          >
                            Hapus suara
                          </button>
                        </div>
                        <label className="flex cursor-pointer items-start gap-2 pt-1 text-[11px] text-white/75">
                          <input
                            type="checkbox"
                            checked={sendStickerAudioToWa}
                            onChange={(event) => setSendStickerAudioToWa(event.target.checked)}
                            className="mt-0.5 accent-[var(--v2-success-fg)]"
                          />
                          <span>
                            Kirim juga klip suara ke WhatsApp (karena GoWA v10 belum mendukung{' '}
                            <code className="font-mono text-[10px]">/send/audio-sticker</code> native).
                          </span>
                        </label>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => stickerAudioInputRef.current?.click()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-[rgba(255,255,255,0.05)] px-3 text-xs font-medium text-white hover:bg-[rgba(255,255,255,0.1)]"
                        >
                          <Headphones aria-hidden="true" className="size-3.5" />
                          Pilih Audio
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleStickerAudioRecord()}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
                            stickerRecActive
                              ? 'border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)] hover:brightness-110'
                              : 'border border-white/20 bg-[rgba(255,255,255,0.05)] text-white hover:bg-[rgba(255,255,255,0.1)]'
                          }`}
                        >
                          {stickerRecActive ? (
                            <>
                              <StopCircle aria-hidden="true" className="size-3.5" />
                              Stop ({stickerRecSec}d / 10d)
                            </>
                          ) : (
                            <>
                              <Mic aria-hidden="true" className="size-3.5" />
                              Rekam Suara
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : waMediaDraft.mime.startsWith('image/') ? (
                <img
                  src={waMediaDraft.previewUrl}
                  alt={waMediaDraft.name}
                  className="max-h-full max-w-full rounded-[8px] object-contain"
                />
              ) : waMediaDraft.mime.startsWith('video/') ? (
                <video
                  src={waMediaDraft.previewUrl}
                  controls
                  autoPlay={false}
                  className="max-h-full max-w-full rounded-[8px]"
                />
              ) : waMediaDraft.mime.startsWith('audio/') ? (
                <audio src={waMediaDraft.previewUrl} controls className="w-full max-w-md" />
              ) : (
                <div className="text-center text-white">
                  <FileText aria-hidden="true" className="mx-auto size-12 text-white/60" />
                  <p className="mt-2 text-sm font-medium">{waMediaDraft.name}</p>
                  <p className="text-xs text-white/60">{formatFileSize(waMediaDraft.size)}</p>
                </div>
              )}
            </div>
            <form
              onSubmit={(event) => void handleSendWaMedia(event)}
              className={`mt-3 flex items-center gap-2 ${waMediaDraft.asSticker ? 'justify-end' : ''}`}
            >
              {!waMediaDraft.asSticker && (
                <input
                  type="text"
                  autoFocus
                  value={waMediaDraft.caption}
                  onChange={(event) =>
                    setWaMediaDraft((prev) =>
                      prev ? { ...prev, caption: event.target.value.slice(0, 1000) } : null,
                    )
                  }
                  placeholder="Tambah keterangan…"
                  className="h-11 min-w-0 flex-1 rounded-full border-[0.5px] border-white/20 bg-[var(--v2-bg-layer-01)] px-4 text-sm text-white placeholder:text-white/45 focus:border-[var(--v2-border-focus)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
                />
              )}
              <button
                type="submit"
                disabled={sendingWaMedia || stickerRecActive}
                aria-label="Kirim media ke WhatsApp"
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[var(--v2-bg-button-contrast)] px-5 text-xs font-semibold text-[var(--v2-text-inverse)] hover:bg-[var(--v2-bg-button-contrast-hover)] disabled:opacity-50"
              >
                {sendingWaMedia ? (
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <ArrowUp aria-hidden="true" className="size-4" />
                )}
                {waMediaDraft.asSticker
                  ? stickerAudioDraft
                    ? 'Kirim Stiker Suara'
                    : 'Kirim Stiker'
                  : 'Kirim'}
              </button>
            </form>
          </div>
        </div>
      )}

      {stickerPreviewMessage && stickerPreviewMessage.attachment?.url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau stiker"
          onClick={() => setStickerPreviewMessage(null)}
          className="fixed inset-0 z-[70] grid place-items-center bg-black/75 p-6 backdrop-blur-xs"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[320px] rounded-[8px] border-[0.5px] border-white/15 bg-[var(--v2-bg-base)] p-4 text-white shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between gap-2 pb-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {isSoundStickerAttachment(stickerPreviewMessage.attachment)
                    ? 'Stiker Suara WhatsApp'
                    : 'Stiker WhatsApp'}
                </p>
                <p className="truncate font-mono text-[10px] text-white/55">
                  {stickerPreviewMessage.sender_name || 'WhatsApp'} ·{' '}
                  {messageClock(stickerPreviewMessage.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStickerPreviewMessage(null)}
                aria-label="Tutup pratinjau stiker"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[rgba(255,255,255,0.1)] text-white hover:bg-[rgba(255,255,255,0.2)]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <div
              className="grid place-items-center rounded-[8px] p-4"
              style={{
                backgroundImage:
                  'linear-gradient(45deg,#18181b 25%,transparent 25%),linear-gradient(-45deg,#18181b 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#18181b 75%),linear-gradient(-45deg,transparent 75%,#18181b 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0,0 8px,8px -8px,-8px 0',
                backgroundColor: '#101012',
              }}
            >
              <img
                src={stickerPreviewMessage.attachment.url}
                alt={stickerPreviewMessage.attachment.name || 'Stiker WhatsApp'}
                className="max-h-[220px] max-w-[220px] object-contain [filter:drop-shadow(0_2px_10px_rgba(0,0,0,0.45))]"
              />
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <a
                href={stickerPreviewMessage.attachment.url}
                download={stickerPreviewMessage.attachment.name || 'stiker.webp'}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[rgba(255,255,255,0.1)] px-3.5 text-xs font-medium text-white hover:bg-[rgba(255,255,255,0.2)]"
              >
                <Download aria-hidden="true" className="size-3.5" />
                Simpan WebP
              </a>
              <button
                type="button"
                onClick={() => {
                  const target = stickerPreviewMessage;
                  setStickerPreviewMessage(null);
                  startReply(target);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--v2-bg-button-contrast)] px-3.5 text-xs font-semibold text-[var(--v2-text-inverse)] hover:bg-[var(--v2-bg-button-contrast-hover)]"
              >
                <MessageSquareQuote aria-hidden="true" className="size-3.5" />
                Balas
              </button>
            </div>
          </div>
        </div>
      )}

      {lightboxItem && lightboxItem.attachment?.url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Penampil media"
          onClick={() => {
            setLightboxMessageId(null);
            setLightboxZoom(1);
          }}
          className="fixed inset-0 z-50 flex flex-col bg-black/92 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex items-center justify-between gap-3 pb-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">
                {lightboxItem.sender_name || 'Media WhatsApp'}
              </p>
              <p className="font-mono text-[10px] text-white/60">
                {formatDateLong(lightboxItem.created_at)} · {messageClock(lightboxItem.created_at)}
                {mediaItems.length > 1 ? ` · ${lightboxIndex + 1}/${mediaItems.length}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {lightboxItem.attachment.mime.startsWith('image/') && (
                <>
                  <button
                    type="button"
                    onClick={() => setLightboxZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                    aria-label="Perkecil"
                    className="inline-flex size-9 items-center justify-center rounded-full bg-[rgba(255,255,255,0.1)] text-white hover:bg-[rgba(255,255,255,0.2)]"
                  >
                    <ZoomOut aria-hidden="true" className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxZoom(1)}
                    className="rounded-full bg-[rgba(255,255,255,0.1)] px-2.5 py-1 font-mono text-[10px] text-white hover:bg-[rgba(255,255,255,0.2)]"
                  >
                    {Math.round(lightboxZoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                    aria-label="Perbesar"
                    className="inline-flex size-9 items-center justify-center rounded-full bg-[rgba(255,255,255,0.1)] text-white hover:bg-[rgba(255,255,255,0.2)]"
                  >
                    <ZoomIn aria-hidden="true" className="size-4" />
                  </button>
                </>
              )}
              <a
                href={lightboxItem.attachment.url}
                download={lightboxItem.attachment.name || 'media'}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Unduh media"
                className="inline-flex size-9 items-center justify-center rounded-full bg-[rgba(255,255,255,0.1)] text-white hover:bg-[rgba(255,255,255,0.2)]"
              >
                <Download aria-hidden="true" className="size-4" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setLightboxMessageId(null);
                  setLightboxZoom(1);
                }}
                aria-label="Tutup penampil media"
                className="inline-flex size-9 items-center justify-center rounded-full bg-[rgba(255,255,255,0.1)] text-white hover:bg-[rgba(255,255,255,0.2)]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>

          <div
            onClick={() => {
              setLightboxMessageId(null);
              setLightboxZoom(1);
            }}
            onWheel={(event) => {
              if (!lightboxItem.attachment?.mime.startsWith('image/')) return;
              const delta = event.deltaY < 0 ? 0.15 : -0.15;
              setLightboxZoom((z) => Math.max(0.5, Math.min(3, Number((z + delta).toFixed(2)))));
            }}
            className="relative grid min-h-0 flex-1 place-items-center overflow-auto p-6 sm:p-10"
          >
            {mediaItems.length > 1 && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  const prev = (lightboxIndex - 1 + mediaItems.length) % mediaItems.length;
                  setLightboxMessageId(mediaItems[prev].id);
                  setLightboxZoom(1);
                }}
                aria-label="Media sebelumnya"
                className="absolute left-3 top-1/2 z-10 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-[rgba(255,255,255,0.15)] text-white hover:bg-[rgba(255,255,255,0.25)]"
              >
                <ChevronLeft aria-hidden="true" className="size-5" />
              </button>
            )}
            {lightboxItem.attachment.mime.startsWith('video/') ? (
              <video
                src={lightboxItem.attachment.url}
                controls
                autoPlay
                onClick={(event) => event.stopPropagation()}
                className="max-h-[70vh] max-w-[min(780px,80vw)] rounded-[8px] shadow-[var(--v2-elevation-floating)]"
              />
            ) : (
              <img
                src={lightboxItem.attachment.url}
                alt={lightboxItem.body || lightboxItem.attachment.name || 'Gambar'}
                onClick={(event) => event.stopPropagation()}
                style={{ transform: `scale(${lightboxZoom})` }}
                className="max-h-[70vh] max-w-[min(780px,80vw)] rounded-[8px] object-contain shadow-[var(--v2-elevation-floating)] transition-transform duration-150"
              />
            )}
            {mediaItems.length > 1 && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  const next = (lightboxIndex + 1) % mediaItems.length;
                  setLightboxMessageId(mediaItems[next].id);
                  setLightboxZoom(1);
                }}
                aria-label="Media berikutnya"
                className="absolute right-3 top-1/2 z-10 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-[rgba(255,255,255,0.15)] text-white hover:bg-[rgba(255,255,255,0.25)]"
              >
                <ChevronRight aria-hidden="true" className="size-5" />
              </button>
            )}
          </div>

          {lightboxItem.body && (
            <p
              onClick={(event) => event.stopPropagation()}
              className="mx-auto mt-3 max-w-xl text-center text-sm text-white/90"
            >
              {lightboxItem.body}
            </p>
          )}
        </div>
      )}

      {cameraOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Kamera"
          onClick={stopCamera}
          className="fixed inset-0 z-[70] grid place-items-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-4 shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">Ambil Foto</h3>
              <button type="button" onClick={stopCamera} aria-label="Tutup kamera" className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]">
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            {cameraError ? (
              <p className="py-8 text-center text-xs text-[var(--v2-danger-fg)]">{cameraError}</p>
            ) : (
              <video ref={cameraVideoRef} playsInline muted className="aspect-video w-full rounded-[8px] bg-black object-cover" />
            )}
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={stopCamera} className="inline-flex h-9 items-center rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] px-3 text-xs text-[var(--v2-text-muted)]">
                Batal
              </button>
              {!cameraError && (
                <button type="button" onClick={captureCameraPhoto} className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)]">
                  <Camera aria-hidden="true" className="size-3.5" />
                  Jepret
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {contactModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Kirim kontak"
          onClick={() => setContactModalOpen(false)}
          className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[80%] w-full max-w-sm flex-col rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-4 shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between pb-2">
              <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">Kirim Kontak WA</h3>
              <button type="button" onClick={() => setContactModalOpen(false)} aria-label="Tutup kontak" className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]">
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <input
              type="search"
              value={contactPickQuery}
              onChange={(event) => setContactPickQuery(event.target.value)}
              placeholder="Cari nama atau nomor…"
              className="mb-2 h-9 w-full rounded-full border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
            />
            <ul className="min-h-0 flex-1 divide-y divide-[var(--v2-border-muted)]/60 overflow-y-auto">
              {waContacts
                .filter((c) => {
                  const q = contactPickQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (c.display_name || '').toLowerCase().includes(q) || c.wa.includes(q.replace(/\D/g, '') || q);
                })
                .slice(0, 50)
                .map((c) => {
                  const label = c.display_name || formatWaDisplay(c.wa);
                  return (
                    <li key={c.wa}>
                      <button
                        type="button"
                        disabled={sendingRich}
                        onClick={() => void handleSendWaContact(c)}
                        className="flex w-full items-center gap-2.5 px-2 py-2 text-left hover:bg-[var(--v2-row-hover)] disabled:opacity-50"
                      >
                        <WaAvatar name={label} src={c.avatar_url} sizeClass="size-8" textClass="text-[10px]" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium text-[var(--v2-text-base)]">{label}</span>
                          <span className="block truncate font-mono text-[10px] text-[var(--v2-text-faint)]">{formatWaDisplay(c.wa)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
            </ul>
          </div>
        </div>
      )}

      {pollModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Buat polling WhatsApp"
          onClick={() => setPollModalOpen(false)}
          className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(event) => void handleSendWaPoll(event)}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-4 shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">Buat Polling</h3>
              <button type="button" onClick={() => setPollModalOpen(false)} aria-label="Tutup polling" className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]">
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={pollQuestion}
              onChange={(event) => setPollQuestion(event.target.value)}
              placeholder="Pertanyaan polling…"
              className="h-9 w-full rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
            />
            <div className="mt-2.5 space-y-1.5">
              {pollOptions.map((opt, idx) => (
                <input
                  key={idx}
                  type="text"
                  value={opt}
                  onChange={(event) =>
                    setPollOptions((prev) => prev.map((v, i) => (i === idx ? event.target.value : v)))
                  }
                  placeholder={`Opsi ${idx + 1}`}
                  className="h-9 w-full rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
                />
              ))}
              {pollOptions.length < 6 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((prev) => [...prev, ''])}
                  className="text-[11px] font-medium text-[var(--v2-text-accent)] hover:underline"
                >
                  + Tambah opsi
                </button>
              )}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[var(--v2-text-muted)]">
              <label htmlFor="poll-max">Maks. jawaban</label>
              <input
                id="poll-max"
                type="number"
                min={1}
                max={Math.max(1, pollOptions.length)}
                value={pollMaxAnswer}
                onChange={(event) => setPollMaxAnswer(Number(event.target.value) || 1)}
                className="h-8 w-16 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2 text-center font-mono text-xs text-[var(--v2-text-base)]"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setPollModalOpen(false)} className="inline-flex h-9 items-center rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] px-3 text-xs text-[var(--v2-text-muted)]">
                Batal
              </button>
              <button type="submit" disabled={sendingRich || !pollQuestion.trim() || pollOptions.filter((o) => o.trim()).length < 2} className="inline-flex h-9 items-center rounded-[var(--radius-md)] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-40">
                Kirim Polling
              </button>
            </div>
          </form>
        </div>
      )}

      {eventModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Buat acara"
          onClick={() => setEventModalOpen(false)}
          className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(event) => void handleSendEvent(event)}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-4 shadow-[var(--v2-elevation-floating)]"
          >
            <h3 className="pb-3 text-sm font-semibold text-[var(--v2-text-base)]">Buat Acara</h3>
            <div className="space-y-2">
              <input type="text" required value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="Judul acara / pengambilan" className="h-9 w-full rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]" />
              <input type="text" value={eventDate} onChange={(e) => setEventDate(e.target.value)} placeholder="Tanggal & jam (mis. Kamis 14:00)" className="h-9 w-full rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]" />
              <input type="text" value={eventLocation} onChange={(e) => setEventLocation(e.target.value)} placeholder="Lokasi / tautan (opsional)" className="h-9 w-full rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]" />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setEventModalOpen(false)} className="inline-flex h-9 items-center rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] px-3 text-xs text-[var(--v2-text-muted)]">
                Batal
              </button>
              <button type="submit" className="inline-flex h-9 items-center rounded-[var(--radius-md)] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)]">
                Masukkan ke Pesan
              </button>
            </div>
          </form>
        </div>
      )}

      {profilePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Foto profil"
          onClick={() => {
            setProfilePhoto(null);
            setProfilePhotoZoom(1);
          }}
          className="fixed inset-0 z-[70] flex flex-col bg-black/95 text-white"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex items-center justify-between border-b border-white/10 px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{profilePhoto.name}</p>
              {profilePhoto.wa && (
                <p className="truncate font-mono text-[11px] text-white/60">
                  {formatWaDisplay(profilePhoto.wa)}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {profilePhoto.avatarUrl && !profilePhotoFailed && (
                <>
                  <button
                    type="button"
                    onClick={() => setProfilePhotoZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                    aria-label="Perkecil foto profil"
                    className="inline-flex size-9 items-center justify-center rounded-full text-white/80 hover:bg-[rgba(255,255,255,0.1)] hover:text-white"
                  >
                    <ZoomOut aria-hidden="true" className="size-4" />
                  </button>
                  <span className="w-11 text-center font-mono text-[11px] tabular-nums text-white/75">
                    {Math.round(profilePhotoZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setProfilePhotoZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                    aria-label="Perbesar foto profil"
                    className="inline-flex size-9 items-center justify-center rounded-full text-white/80 hover:bg-[rgba(255,255,255,0.1)] hover:text-white"
                  >
                    <ZoomIn aria-hidden="true" className="size-4" />
                  </button>
                  <a
                    href={fullAvatarUrl(profilePhoto.avatarUrl)}
                    download={`profil-${profilePhoto.wa || 'kontak'}.jpg`}
                    aria-label="Unduh foto profil"
                    className="inline-flex size-9 items-center justify-center rounded-full text-white/80 hover:bg-[rgba(255,255,255,0.1)] hover:text-white"
                  >
                    <Download aria-hidden="true" className="size-4" />
                  </a>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setProfilePhoto(null);
                  setProfilePhotoZoom(1);
                }}
                aria-label="Tutup foto profil"
                className="inline-flex size-9 items-center justify-center rounded-full text-white/80 hover:bg-[rgba(255,255,255,0.1)] hover:text-white"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
          </div>
          <div
            onWheel={(event) => {
              if (!profilePhoto.avatarUrl || profilePhotoFailed) return;
              const delta = event.deltaY < 0 ? 0.15 : -0.15;
              setProfilePhotoZoom((z) => Math.max(0.5, Math.min(3, Number((z + delta).toFixed(2)))));
            }}
            className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-6 sm:p-10"
          >
            {profilePhoto.avatarUrl && !profilePhotoFailed ? (
              <img
                src={fullAvatarUrl(profilePhoto.avatarUrl)}
                alt={`Foto profil ${profilePhoto.name}`}
                onClick={(event) => event.stopPropagation()}
                onError={() => setProfilePhotoFailed(true)}
                style={{ transform: `scale(${profilePhotoZoom})` }}
                className="max-h-[65vh] max-w-[min(480px,78vw)] rounded-[8px] object-contain shadow-[var(--v2-elevation-floating)] transition-transform duration-150"
              />
            ) : (
              <div
                onClick={(event) => event.stopPropagation()}
                className="flex flex-col items-center gap-4 text-center"
              >
                <span
                  className={`grid size-44 place-items-center rounded-full border text-5xl font-mono font-semibold ${avatarToneClass(profilePhoto.name)}`}
                >
                  {initials(profilePhoto.name)}
                </span>
                <p className="max-w-xs text-xs leading-relaxed text-white/65">
                  Foto profil tidak tersedia atau disembunyikan oleh pengaturan privasi kontak ini.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {createStatusOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Buat Snap WhatsApp"
          onClick={() => setCreateStatusOpen(false)}
          className="fixed inset-0 z-[65] grid place-items-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(event) => void handlePublishStatus(event)}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between border-b-[0.5px] border-[var(--v2-border-muted)] px-4 py-3">
              <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">
                Buat Snap WhatsApp (24 jam)
              </h3>
              <button
                type="button"
                onClick={() => setCreateStatusOpen(false)}
                aria-label="Tutup"
                className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 border-b-[0.5px] border-[var(--v2-border-muted)]">
              <button
                type="button"
                onClick={() => setCreateStatusTab('text')}
                className={`h-9 border-b-2 text-xs font-medium ${
                  createStatusTab === 'text'
                    ? 'border-[var(--v2-text-base)] text-[var(--v2-text-base)]'
                    : 'border-transparent text-[var(--v2-text-muted)]'
                }`}
              >
                Snap Teks
              </button>
              <button
                type="button"
                onClick={() => setCreateStatusTab('media')}
                className={`h-9 border-b-2 text-xs font-medium ${
                  createStatusTab === 'media'
                    ? 'border-[var(--v2-text-base)] text-[var(--v2-text-base)]'
                    : 'border-transparent text-[var(--v2-text-muted)]'
                }`}
              >
                Foto / Video
              </button>
            </div>
            <div className="p-4">
              {createStatusTab === 'text' ? (
                <>
                  <div
                    style={{ backgroundColor: statusBg }}
                    className="grid min-h-[210px] place-items-center rounded-[8px] p-5"
                  >
                    <textarea
                      value={statusText}
                      onChange={(event) => setStatusText(event.target.value.slice(0, 700))}
                      placeholder="Tulis update status studio…"
                      rows={4}
                      className="w-full resize-none bg-transparent text-center text-lg font-semibold leading-snug text-white placeholder:text-white/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
                    />
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                      Warna
                    </span>
                    {SNAP_BG_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Pilih warna ${hex}`}
                        onClick={() => setStatusBg(hex)}
                        style={{ backgroundColor: hex }}
                        className={`size-6 rounded-full border transition-transform ${
                          statusBg === hex ? 'scale-110 border-white ring-1 ring-white/60' : 'border-white/25'
                        }`}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <input
                    ref={statusFileInputRef}
                    type="file"
                    accept="image/*,video/*,audio/*"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      event.target.value = '';
                      void handleStatusFileSelect(file);
                    }}
                  />
                  {statusMediaDraft ? (
                    <div className="space-y-3">
                      <div className="relative overflow-hidden rounded-[8px] bg-black">
                        {statusMediaDraft.kind === 'video' ? (
                          <video src={statusMediaDraft.previewUrl} controls className="max-h-56 w-full object-contain" />
                        ) : statusMediaDraft.kind === 'audio' ? (
                          <div className="p-6 text-center">
                            <audio src={statusMediaDraft.previewUrl} controls className="mx-auto w-full" />
                          </div>
                        ) : (
                          <img src={statusMediaDraft.previewUrl} alt="Pratinjau Snap" className="max-h-56 w-full object-contain" />
                        )}
                        <button
                          type="button"
                          onClick={clearStatusMediaDraft}
                          aria-label="Hapus media Snap"
                          className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-black/70 text-white"
                        >
                          <X aria-hidden="true" className="size-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={statusMediaDraft.caption}
                        onChange={(event) =>
                          setStatusMediaDraft((prev) =>
                            prev ? { ...prev, caption: event.target.value.slice(0, 700) } : null,
                          )
                        }
                        placeholder="Tambah caption (opsional)…"
                        className="h-9 w-full rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => statusFileInputRef.current?.click()}
                      className="flex min-h-[180px] w-full flex-col items-center justify-center gap-2 rounded-[8px] border border-dashed border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-01)] text-xs text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]"
                    >
                      <ImageIcon aria-hidden="true" className="size-7 text-[var(--v2-text-faint)]" />
                      <span>Pilih foto, video, atau audio (maks. 3,2 MB)</span>
                    </button>
                  )}
                </>
              )}
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateStatusOpen(false)}
                  className="inline-flex h-9 items-center rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] px-3 text-xs text-[var(--v2-text-muted)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    publishingStatus ||
                    (createStatusTab === 'text' ? !statusText.trim() : !statusMediaDraft)
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-40"
                >
                  {publishingStatus && <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />}
                  Terbitkan Snap
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {statusViewer && statusViewer.items[statusViewer.index] && (() => {
        const currentSnap = statusViewer.items[statusViewer.index];
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Penampil Snap WhatsApp"
            className="fixed inset-0 z-[68] flex flex-col bg-[#0a0f12] text-white"
          >
            <div className="mx-auto flex w-full max-w-xl flex-col gap-2 px-4 pt-3">
              <div className="flex gap-1">
                {statusViewer.items.map((item, idx) => (
                  <span key={item.id} className="h-1 flex-1 overflow-hidden rounded-full bg-[rgba(255,255,255,0.25)]">
                    <span
                      style={{
                        width:
                          idx < statusViewer.index
                            ? '100%'
                            : idx === statusViewer.index
                              ? `${currentSnap.media_kind === 'video' ? 100 : statusProgress}%`
                              : '0%',
                      }}
                      className="block h-full bg-[rgba(255,255,255,1)] transition-[width] duration-100"
                    />
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!currentSnap.is_own) {
                      openProfilePhoto({
                        name: currentSnap.author_name,
                        wa: currentSnap.author_wa,
                        avatarUrl: currentSnap.author_avatar_url,
                      });
                    }
                  }}
                  className="shrink-0 rounded-full"
                >
                  <WaAvatar
                    name={currentSnap.author_name}
                    src={currentSnap.author_avatar_url}
                    sizeClass="size-9"
                    textClass="text-[10px]"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{currentSnap.author_name}</p>
                  <p className="truncate font-mono text-[10px] text-white/60">
                    {relativeTimeLabel(currentSnap.created_at)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setStatusViewer((prev) => (prev ? { ...prev, paused: !prev.paused } : null))
                  }
                  aria-label={statusViewer.paused ? 'Putar Snap' : 'Jeda Snap'}
                  className="inline-flex size-9 items-center justify-center rounded-full text-white/80 hover:bg-[rgba(255,255,255,0.1)]"
                >
                  {statusViewer.paused ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
                </button>
                {currentSnap.is_own && (
                  <button
                    type="button"
                    disabled={deletingStatusId === currentSnap.id}
                    onClick={() => void handleDeleteStatus(currentSnap)}
                    aria-label="Hapus Snap"
                    className="inline-flex size-9 items-center justify-center rounded-full text-[var(--v2-danger-fg)] hover:bg-[rgba(255,255,255,0.1)] disabled:opacity-40"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStatusViewer(null)}
                  aria-label="Tutup penampil Snap"
                  className="inline-flex size-9 items-center justify-center rounded-full text-white/80 hover:bg-[rgba(255,255,255,0.1)]"
                >
                  <X aria-hidden="true" className="size-5" />
                </button>
              </div>
            </div>

            <div className="relative flex min-h-0 flex-1 items-center justify-center p-4">
              {statusViewer.index > 0 && (
                <button
                  type="button"
                  aria-label="Snap sebelumnya"
                  onClick={() => {
                    setStatusProgress(0);
                    setStatusViewer((prev) =>
                      prev ? { ...prev, index: Math.max(0, prev.index - 1), showViewers: false } : null,
                    );
                  }}
                  className="absolute left-3 top-1/2 z-10 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-[rgba(255,255,255,0.1)] text-white hover:bg-[rgba(255,255,255,0.2)]"
                >
                  <ChevronLeft aria-hidden="true" className="size-5" />
                </button>
              )}
              {statusViewer.index + 1 < statusViewer.items.length && (
                <button
                  type="button"
                  aria-label="Snap berikutnya"
                  onClick={() => {
                    setStatusProgress(0);
                    setStatusViewer((prev) =>
                      prev
                        ? { ...prev, index: Math.min(prev.items.length - 1, prev.index + 1), showViewers: false }
                        : null,
                    );
                  }}
                  className="absolute right-3 top-1/2 z-10 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-[rgba(255,255,255,0.1)] text-white hover:bg-[rgba(255,255,255,0.2)]"
                >
                  <ChevronRight aria-hidden="true" className="size-5" />
                </button>
              )}

              {currentSnap.media_kind === 'text' ? (
                <div
                  style={{ backgroundColor: currentSnap.bg_color, color: currentSnap.text_color }}
                  className="grid h-full max-h-[68vh] w-full max-w-md place-items-center rounded-[8px] p-8 text-center shadow-[var(--v2-elevation-floating)]"
                >
                  <p className="whitespace-pre-wrap break-words text-2xl font-semibold leading-snug">
                    {currentSnap.body}
                  </p>
                </div>
              ) : currentSnap.media_kind === 'video' ? (
                <div className="flex max-h-full w-full max-w-lg flex-col items-center gap-3">
                  {currentSnap.media_url ? (
                    <video
                      src={currentSnap.media_url}
                      controls
                      autoPlay
                      onEnded={() =>
                        setStatusViewer((prev) => {
                          if (!prev) return null;
                          if (prev.index + 1 >= prev.items.length) return null;
                          return { ...prev, index: prev.index + 1, showViewers: false };
                        })
                      }
                      className="max-h-[62vh] w-full rounded-[8px] bg-black object-contain"
                    />
                  ) : (
                    <p className="text-xs text-white/65">Pratinjau video Snap tidak tersedia.</p>
                  )}
                  {currentSnap.body && <p className="max-w-md text-center text-sm text-white/90">{currentSnap.body}</p>}
                </div>
              ) : currentSnap.media_kind === 'audio' ? (
                <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-[8px] bg-[rgba(255,255,255,0.1)] p-6">
                  {currentSnap.media_url ? (
                    <audio src={currentSnap.media_url} controls className="w-full" />
                  ) : (
                    <p className="text-xs text-white/65">Pratinjau audio Snap tidak tersedia.</p>
                  )}
                  {currentSnap.body && <p className="text-center text-sm">{currentSnap.body}</p>}
                </div>
              ) : (
                <div className="flex max-h-full w-full max-w-lg flex-col items-center gap-3">
                  {currentSnap.media_url ? (
                    <img
                      src={currentSnap.media_url}
                      alt={currentSnap.body || 'Snap WhatsApp'}
                      className="max-h-[64vh] w-full rounded-[8px] object-contain shadow-[var(--v2-elevation-floating)]"
                    />
                  ) : (
                    <p className="text-xs text-white/65">Pratinjau gambar Snap tidak tersedia.</p>
                  )}
                  {currentSnap.body && <p className="max-w-md text-center text-sm text-white/90">{currentSnap.body}</p>}
                </div>
              )}
            </div>

            <div className="mx-auto w-full max-w-md px-4 pb-5">
              {currentSnap.is_own ? (
                <div className="overflow-hidden rounded-[8px] border border-white/15 bg-[rgba(255,255,255,0.05)]">
                  <button
                    type="button"
                    onClick={() =>
                      setStatusViewer((prev) => (prev ? { ...prev, showViewers: !prev.showViewers } : null))
                    }
                    className="flex w-full items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white/90 hover:bg-[rgba(255,255,255,0.1)]"
                  >
                    <Eye aria-hidden="true" className="size-4" />
                    Dilihat oleh {currentSnap.viewers.length} orang
                  </button>
                  {statusViewer.showViewers && (
                    <ul className="max-h-40 divide-y divide-white/10 overflow-y-auto border-t border-white/10 px-3 py-1">
                      {currentSnap.viewers.length === 0 ? (
                        <li className="py-3 text-center text-[11px] text-white/55">
                          Belum ada penonton tercatat dari webhook message.ack GoWA.
                        </li>
                      ) : (
                        currentSnap.viewers.map((v) => (
                          <li key={v.wa} className="flex items-center gap-2.5 py-2">
                            <WaAvatar name={v.name} src={v.avatar_url} sizeClass="size-7" textClass="text-[9px]" />
                            <span className="min-w-0 flex-1 truncate text-xs">{v.name}</span>
                            <span className="font-mono text-[10px] text-white/55">
                              {relativeTimeLabel(v.viewed_at)}
                            </span>
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={(event) => void handleReplyToStatus(event, currentSnap)}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={statusReplyDraft}
                    onChange={(event) => setStatusReplyDraft(event.target.value)}
                    placeholder={`Balas Snap ${currentSnap.author_name}…`}
                    className="h-10 min-w-0 flex-1 rounded-full border border-white/20 bg-[rgba(255,255,255,0.1)] px-4 text-xs text-white placeholder:text-white/55 focus:border-white/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
                  />
                  <button
                    type="submit"
                    disabled={sendingStatusReply || !statusReplyDraft.trim()}
                    aria-label="Kirim balasan Snap"
                    className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--v2-success-fg)] text-[#080808] disabled:opacity-40"
                  >
                    <ArrowUp aria-hidden="true" className="size-4" />
                  </button>
                </form>
              )}
            </div>
          </div>
        );
      })()}

      {videoNoteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rekam pesan video singkat"
          onClick={closeVideoNote}
          className="fixed inset-0 z-[66] grid place-items-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex w-full max-w-sm flex-col items-center rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-5 text-center shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex w-full items-center justify-between pb-3">
              <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">
                Pesan Video Singkat
              </h3>
              <button
                type="button"
                onClick={closeVideoNote}
                aria-label="Tutup perekam video singkat"
                className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            {videoNoteError ? (
              <p className="py-10 text-xs text-[var(--v2-danger-fg)]">{videoNoteError}</p>
            ) : (
              <div className="relative grid size-64 place-items-center">
                <svg viewBox="0 0 120 120" className="pointer-events-none absolute inset-0 size-full -rotate-90">
                  <circle cx="60" cy="60" r="56" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
                  <circle
                    cx="60"
                    cy="60"
                    r="56"
                    fill="none"
                    stroke="var(--v2-success-fg)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 56}
                    strokeDashoffset={
                      2 * Math.PI * 56 * (1 - Math.min(1, videoNoteSeconds / 60))
                    }
                    className="transition-[stroke-dashoffset] duration-300"
                  />
                </svg>
                <div className="size-[228px] overflow-hidden rounded-full bg-black shadow-[var(--v2-elevation-floating)]">
                  {videoNoteStatus === 'preview' && videoNotePreviewUrl ? (
                    <video
                      src={videoNotePreviewUrl}
                      controls
                      autoPlay
                      loop
                      playsInline
                      className="size-full object-cover"
                    />
                  ) : (
                    <video
                      ref={videoNoteLiveRef}
                      playsInline
                      muted
                      className="size-full -scale-x-100 object-cover"
                    />
                  )}
                </div>
              </div>
            )}
            <p className="mt-3 font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">
              {videoNoteStatus === 'recording' ? (
                <span className="inline-flex items-center gap-1.5 text-[var(--v2-danger-fg)]">
                  <span className="size-2 animate-pulse rounded-full bg-[var(--v2-danger-fg)]" />
                  Merekam {formatDuration(videoNoteSeconds)} / 1:00
                </span>
              ) : videoNoteStatus === 'preview' ? (
                `Pratinjau (${formatDuration(videoNoteSeconds)})`
              ) : (
                'Siap merekam (maks. 60 dtk / 3,2 MB)'
              )}
            </p>
            <div className="mt-4 flex w-full justify-center gap-2">
              {videoNoteStatus === 'idle' && !videoNoteError && (
                <button
                  type="button"
                  onClick={startVideoNoteRecording}
                  className="inline-flex h-10 items-center gap-2 rounded-full border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-5 text-xs font-semibold text-[var(--v2-danger-fg)] hover:brightness-110"
                >
                  <VideoMsg aria-hidden="true" className="size-4" />
                  Mulai Rekam
                </button>
              )}
              {videoNoteStatus === 'recording' && (
                <button
                  type="button"
                  onClick={stopVideoNoteRecording}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--v2-bg-button-contrast)] px-5 text-xs font-semibold text-[var(--v2-text-inverse)]"
                >
                  <StopCircle aria-hidden="true" className="size-4" />
                  Stop &amp; Pratinjau
                </button>
              )}
              {videoNoteStatus === 'preview' && (
                <>
                  <button
                    type="button"
                    onClick={() => void openVideoNote()}
                    className="inline-flex h-10 items-center rounded-full border-[0.5px] border-[var(--v2-border-base)] px-4 text-xs text-[var(--v2-text-muted)]"
                  >
                    Ulangi
                  </button>
                  <button
                    type="button"
                    disabled={sendingVideoNote}
                    onClick={() => void sendVideoNote()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--v2-success-fg)] px-5 text-xs font-semibold text-[#080808] disabled:opacity-40"
                  >
                    {sendingVideoNote && <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />}
                    Kirim Video
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {locationModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Kirim lokasi"
          onClick={() => setLocationModalOpen(false)}
          className="fixed inset-0 z-[65] grid place-items-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(event) => void handleSendLocation(event)}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-4 shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">Kirim Pin Lokasi</h3>
              <button
                type="button"
                onClick={() => setLocationModalOpen(false)}
                aria-label="Tutup modal lokasi"
                className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={useCurrentLocation}
              disabled={locBusy}
              className="mb-3 flex h-9 w-full items-center justify-center gap-2 rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] text-xs font-medium text-[var(--v2-text-base)] hover:bg-[var(--v2-row-hover)] disabled:opacity-50"
            >
              {locBusy ? (
                <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
              ) : (
                <MapPin aria-hidden="true" className="size-3.5 text-[#22c55e]" />
              )}
              Gunakan lokasi saya saat ini
            </button>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={locLat}
                onChange={(e) => setLocLat(e.target.value)}
                placeholder="Latitude (mis. -0.502)"
                className="h-9 rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2.5 font-mono text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
              />
              <input
                type="text"
                required
                value={locLng}
                onChange={(e) => setLocLng(e.target.value)}
                placeholder="Longitude (mis. 117.153)"
                className="h-9 rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2.5 font-mono text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
              />
            </div>
            <div className="mt-2 space-y-2">
              <input
                type="text"
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
                placeholder="Nama tempat (opsional)"
                className="h-9 w-full rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
              />
              <input
                type="text"
                value={locAddress}
                onChange={(e) => setLocAddress(e.target.value)}
                placeholder="Alamat lengkap (opsional)"
                className="h-9 w-full rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLocationModalOpen(false)}
                className="inline-flex h-9 items-center rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] px-3 text-xs text-[var(--v2-text-muted)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={sendingRich || !locLat.trim() || !locLng.trim()}
                className="inline-flex h-9 items-center rounded-[var(--radius-md)] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-40"
              >
                Kirim Lokasi
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmChatAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            confirmChatAction.kind === 'clear' ? 'Bersihkan obrolan' : 'Hapus obrolan'
          }
          onClick={() => setConfirmChatAction(null)}
          className="fixed inset-0 z-[72] grid place-items-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-4 shadow-[var(--v2-elevation-floating)]"
          >
            <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">
              {confirmChatAction.kind === 'clear'
                ? `Bersihkan pesan ${displayConversationName(confirmChatAction.conversation, mode)}?`
                : `Hapus obrolan ${displayConversationName(confirmChatAction.conversation, mode)}?`}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
              {confirmChatAction.kind === 'clear'
                ? 'Seluruh riwayat pesan di inbox untuk obrolan ini akan dikosongkan, namun kontak tetap ada di daftar.'
                : 'Obrolan beserta riwayatnya di inbox lokal akan dihapus. Jika pelanggan chat lagi di WhatsApp, obrolan baru akan muncul otomatis.'}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmChatAction(null)}
                className="inline-flex h-9 items-center rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] px-3 text-xs text-[var(--v2-text-muted)]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={runningChatAction}
                onClick={() => void runConfirmChatAction()}
                className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-4 text-xs font-semibold text-[var(--v2-danger-fg)] hover:brightness-110 disabled:opacity-40"
              >
                {runningChatAction && <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />}
                {confirmChatAction.kind === 'clear' ? 'Bersihkan' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {shortcutsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pintasan keyboard"
          onClick={() => setShortcutsOpen(false)}
          className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="oc-chat-scrollbar max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-4 shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between border-b-[0.5px] border-[var(--v2-border-muted)] pb-3">
              <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">
                Pintasan Keyboard WhatsApp
              </h3>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Tutup pintasan"
                className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <dl className="mt-2 divide-y divide-[var(--v2-border-muted)]/60 text-xs">
              {[
                ['Esc', 'Tutup menu / cari / obrolan aktif'],
                [`${shortcutHint} / Ctrl + Alt + /`, 'Cari daftar obrolan'],
                ['Ctrl + Shift + F', 'Cari di dalam obrolan'],
                ['Ctrl + Shift + U', 'Saring belum dibaca'],
                ['Alt + ↑ / ↓ · Ctrl + Alt + [ / ]', 'Pindah obrolan'],
                ['Ctrl + Alt + N', 'Mulai chat nomor baru'],
                ['Ctrl + Alt + P', 'Sematkan / lepas obrolan'],
                ['Ctrl + Alt + I', 'Buka / tutup info kontak'],
                ['Ctrl + Alt + E', 'Tutup / buka kembali status'],
                ['Ctrl + Alt + S', 'Sinkron kontak & chat WA'],
                ['Ctrl + Alt + M', 'Maksimalkan / normal layar'],
                ['↑ (saat input kosong)', 'Edit pesan terakhir Anda'],
                ['Enter / Shift + Enter', 'Kirim / baris baru'],
                ['*tebal* _miring_ ~coret~ ```mono```', 'Format teks WhatsApp'],
                ['?', 'Tampilkan daftar pintasan ini'],
              ].map(([keys, desc]) => (
                <div key={keys} className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-[var(--v2-text-muted)]">{desc}</dt>
                  <dd className="shrink-0 rounded-[var(--radius-xs)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--v2-text-base)]">
                    {keys}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}

      {infoMessage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Info pesan"
          onClick={() => setInfoMessage(null)}
          className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="oc-chat-scrollbar max-h-[85dvh] w-full max-w-sm overflow-y-auto rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-4 shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b-[0.5px] border-[var(--v2-border-muted)]">
              <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">Info pesan</h3>
              <button
                type="button"
                onClick={() => setInfoMessage(null)}
                aria-label="Tutup info pesan"
                className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <div className="mt-3 rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] p-3 text-[13px] text-[var(--v2-text-base)]">
              <p className="whitespace-pre-wrap break-words">
                {infoMessage.body ? (
                  <FormattedText text={infoMessage.body} query="" />
                ) : (
                  infoMessage.attachment?.name || 'Lampiran'
                )}
              </p>
            </div>
            <dl className="mt-3 divide-y divide-[var(--v2-border-muted)] text-[12px]">
              <div className="flex items-center justify-between py-2">
                <dt className="text-[var(--v2-text-faint)]">Pengirim</dt>
                <dd className="font-medium text-[var(--v2-text-base)]">
                  {infoMessage.sender_name || (infoMessage.sender === 'studio' ? 'Studio' : 'Pelanggan')}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[var(--v2-text-faint)]">Status</dt>
                <dd className="inline-flex items-center gap-1.5 font-medium text-[var(--v2-text-base)]">
                  {(() => {
                    const r = resolveMessageReceipt(infoMessage, activeConversation?.peer_last_read_at);
                    if (r === 'read') return <><CheckCheck aria-hidden="true" className="size-3.5 text-[#53bdeb]" /> Dibaca</>;
                    if (r === 'delivered') return <><CheckCheck aria-hidden="true" className="size-3.5 text-[var(--v2-text-muted)]" /> Diterima</>;
                    return <><Check aria-hidden="true" className="size-3.5 text-[var(--v2-text-muted)]" /> Terkirim</>;
                  })()}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[var(--v2-text-faint)]">Dikirim</dt>
                <dd className="font-mono text-[11px] tabular-nums text-[var(--v2-text-base)]">
                  {formatDateLong(infoMessage.created_at)} · {messageClock(infoMessage.created_at)}
                </dd>
              </div>
              {infoMessage.receipt_at && (
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[var(--v2-text-faint)]">Tanda terima WA</dt>
                  <dd className="font-mono text-[11px] tabular-nums text-[var(--v2-text-base)]">
                    {messageClock(infoMessage.receipt_at)}
                  </dd>
                </div>
              )}
              {infoMessage.edited_at && (
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[var(--v2-text-faint)]">Diedit</dt>
                  <dd className="font-mono text-[11px] tabular-nums text-[var(--v2-text-base)]">
                    {messageClock(infoMessage.edited_at)}
                  </dd>
                </div>
              )}
              {waMessageIdFromClientId(infoMessage.client_message_id) && (
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-[var(--v2-text-faint)]">ID WhatsApp</dt>
                  <dd className="max-w-44 truncate font-mono text-[10px] text-[var(--v2-text-muted)]">
                    {waMessageIdFromClientId(infoMessage.client_message_id)}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}

      {editingMessage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit pesan"
          onClick={() => setEditingMessage(null)}
          className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(event) => void handleSaveEdit(event)}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-4 shadow-[var(--v2-elevation-floating)]"
          >
            <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">Edit pesan</h3>
            <textarea
              autoFocus
              rows={3}
              value={editBody}
              onChange={(event) => setEditBody(event.target.value)}
              maxLength={MESSAGE_BODY_MAX}
              className="mt-3 w-full resize-none rounded-[8px] border-[0.5px] border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-01)] p-3 text-sm text-[var(--v2-text-base)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMessage(null)}
                className="inline-flex h-9 items-center rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] px-3 text-xs text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit || editBody.trim().length < 2}
                className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-40"
              >
                {savingEdit ? <Loader2 aria-hidden="true" className="size-3.5 animate-spin" /> : null}
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {viewOnceModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={viewOnceModal.info.label}
          onClick={() => setViewOnceModal(null)}
          className="fixed inset-0 z-[70] flex flex-col bg-[#080808]/95 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 border-b-[0.5px] border-[var(--v2-border-base)] pb-3"
          >
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-full bg-[var(--v2-info-bg)] text-[var(--v2-text-accent)]">
                <ViewOnceGlyph className="size-4" />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-[var(--v2-text-base)]">
                  {viewOnceModal.info.label}
                </p>
                <p className="font-mono text-[10px] text-[var(--v2-text-faint)]">
                  {viewOnceModal.message.sender_name || 'WhatsApp'} · {messageClock(viewOnceModal.message.created_at)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setViewOnceModal(null)}
              aria-label="Tutup media sekali lihat"
              className="inline-flex size-9 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          <div
            onClick={() => setViewOnceModal(null)}
            className="grid min-h-0 flex-1 place-items-center p-4"
          >
            {viewOnceModal.message.attachment?.url ? (
              viewOnceModal.info.kind === 'video' ||
              viewOnceModal.message.attachment.mime.startsWith('video/') ? (
                <video
                  src={viewOnceModal.message.attachment.url}
                  controls
                  autoPlay
                  playsInline
                  onError={() => {
                    markViewOnceUnavailable(viewOnceModal.message.id);
                    showToast('WhatsApp membatasi unduhan video sekali lihat ini di perangkat tertaut.', 'info');
                  }}
                  onClick={(event) => event.stopPropagation()}
                  className="max-h-[72vh] max-w-[min(760px,90vw)] rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-black"
                />
              ) : viewOnceModal.info.kind === 'audio' ||
                viewOnceModal.message.attachment.mime.startsWith('audio/') ? (
                <div
                  onClick={(event) => event.stopPropagation()}
                  className="w-full max-w-md rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-4"
                >
                  <WaAudioPlayer
                    url={viewOnceModal.message.attachment.url}
                    seed={viewOnceModal.message.id}
                    label={viewOnceModal.info.label}
                    size={viewOnceModal.message.attachment.size}
                    onError={() => {
                      markViewOnceUnavailable(viewOnceModal.message.id);
                      showToast('WhatsApp membatasi unduhan pesan suara sekali lihat ini di perangkat tertaut.', 'info');
                    }}
                  />
                </div>
              ) : (
                <img
                  src={viewOnceModal.message.attachment.url}
                  alt={viewOnceModal.info.caption || viewOnceModal.info.label}
                  onError={() => {
                    markViewOnceUnavailable(viewOnceModal.message.id);
                    showToast('WhatsApp membatasi unduhan foto sekali lihat ini di perangkat tertaut.', 'info');
                  }}
                  onClick={(event) => event.stopPropagation()}
                  className="max-h-[72vh] max-w-[min(760px,90vw)] rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] object-contain"
                />
              )
            ) : null}
          </div>
          {viewOnceModal.info.caption && (
            <p
              onClick={(event) => event.stopPropagation()}
              className="mx-auto max-w-xl pb-2 text-center text-[13px] text-[var(--v2-text-base)]"
            >
              {viewOnceModal.info.caption}
            </p>
          )}
        </div>
      )}

      {forwardMessage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Teruskan pesan"
          onClick={() => setForwardMessage(null)}
          className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[80%] w-full max-w-sm flex-col rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-4 shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-center justify-between gap-2 pb-2">
              <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">Teruskan pesan</h3>
              <button
                type="button"
                onClick={() => setForwardMessage(null)}
                aria-label="Tutup teruskan"
                className="inline-flex size-8 items-center justify-center rounded-full text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <input
              type="search"
              value={forwardQuery}
              onChange={(event) => setForwardQuery(event.target.value)}
              placeholder="Cari obrolan tujuan…"
              className="mb-2 h-9 w-full rounded-full border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs text-[var(--v2-text-base)] focus:border-[var(--v2-border-focus)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
            />
            <ul className="min-h-0 flex-1 divide-y divide-[var(--v2-border-muted)]/60 overflow-y-auto">
              {forwardTargets.map((target) => {
                const tName = displayConversationName(target, mode);
                return (
                  <li key={target.id}>
                    <button
                      type="button"
                      disabled={Boolean(forwardingToId)}
                      onClick={() => void handleForwardTo(target.id)}
                      className="flex w-full items-center gap-2.5 px-2 py-2 text-left hover:bg-[var(--v2-row-hover)] disabled:opacity-50"
                    >
                      <WaAvatar name={tName} src={target.avatar_url} sizeClass="size-8" textClass="text-[10px]" />
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--v2-text-base)]">
                        {tName}
                      </span>
                      <ForwardGlyph className="size-4 shrink-0 text-[var(--v2-text-faint)]" />
                    </button>
                  </li>
                );
              })}
              {forwardTargets.length === 0 && (
                <li className="py-6 text-center text-xs text-[var(--v2-text-faint)]">
                  Tidak ada obrolan tujuan lain.
                </li>
              )}
            </ul>
          </div>
        </div>
      )}
    </section>
    </>
  );
}
