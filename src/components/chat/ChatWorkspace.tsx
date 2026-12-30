import {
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
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileText,
  History,
  Info,
  Loader2,
  MessageCircle,
  MessageSquare,
  MessageSquareQuote,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sticker,
  Star,
  Users,
  X,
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
  WaContact,
} from '../../lib/types';
import {
  CHAT_FILTERS,
  chatPrefsScope,
  conversationFilterCounts,
  conversationPreview,
  displayConversationName,
  fileKindLabel,
  filterAndSortConversations,
  formatFileSize,
  formatReplyQuote,
  getBrowserStorage,
  groupMessagesByDay,
  highlightSegments,
  initials,
  isPlaceholderName,
  loadChatDrafts,
  loadPinnedConversationIds,
  mergeMessages,
  messageClock,
  messageMatchesQuery,
  parseReplyQuote,
  quoteSnippet,
  saveChatDrafts,
  savePinnedConversationIds,
  syncStatusLabel,
  togglePinnedId,
  waMessageIdFromClientId,
  withChatDraft,
  type ChatDraftMap,
  type ChatFilter,
  type ChatMode,
  type StorageLike,
} from '../../lib/chat-inbox';
import { ErrorState, LoadingSkeleton } from '../ui/EmptyState';
import { useToast } from '../ui/Toast';

type Mode = ChatMode;

interface ChatWorkspaceProps {
  mode: Mode;
  customerWa?: string;
  initialConversationId?: string;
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
const POLL_INTERVAL_MS = 10_000;
const TEXTAREA_MAX_HEIGHT = 160;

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

const WA_QUICK_REACTIONS = ['❤️', '👍', '😂', '😮', '🙏'];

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
        highlighted
          ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
          : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)]'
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

/** Kartu lampiran pada bubble pesan: pratinjau gambar + tautan unduh. */
function MessageAttachmentCard({ attachment }: { attachment: ChatMessageAttachment }) {
  // Pratinjau bisa gagal: berkasnya belum ada di Drive (Drive belum
  // dikonfigurasi), sesinya kedaluwarsa, atau Drive membalas 5xx. Dulu <img>
  // tetap dirender sehingga alt "Pratinjau <nama>" muncul sebagai teks rusak
  // dengan garis cookie berwarna aksen — sudah terlihat di render 390px.
  // Sekarang pratinjau disembunyikan dan hanya tautan unduh yang tampil.
  const [previewBroken, setPreviewBroken] = useState(false);
  useEffect(() => setPreviewBroken(false), [attachment.url]);
  const isImage = Boolean(attachment.url) && attachment.mime.startsWith('image/');
  return (
    <div className="mt-1.5 first:mt-0">
      {isImage && !previewBroken && (
        <img
          src={attachment.url}
          alt={`Pratinjau ${attachment.name}`}
          loading="lazy"
          onError={() => setPreviewBroken(true)}
          className="max-h-48 w-auto max-w-full rounded-[var(--radius-md)] border border-[var(--border)] object-contain"
        />
      )}
      {isImage && previewBroken && (
        <p className="mb-1 text-[11px] text-[var(--text-muted)]">
          Pratinjau tidak tersedia — buka berkasnya untuk melihat.
        </p>
      )}
      <a
        href={attachment.url || undefined}
        target="_blank"
        rel="noopener noreferrer"
        className="relative mt-1.5 inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
        title={`Unduh ${attachment.name}`}
      >
        <Download aria-hidden="true" className="size-3.5 shrink-0 text-[var(--text-muted)]" />
        <span className="max-w-40 truncate text-[11px] font-medium">{attachment.name}</span>
        <span className="shrink-0 font-mono text-[9px] text-[var(--text-muted)]">
          {formatFileSize(attachment.size)}
        </span>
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

function shortenQuickReply(template: string): string {
  return template.length > 28 ? `${template.slice(0, 27)}…` : template;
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
  const [drafts, setDrafts] = useState<ChatDraftMap>(() => loadChatDrafts(storage, scope));
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialConversationId ?? null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [viewerName, setViewerName] = useState(mode === 'admin' ? 'Studio' : 'Anda');
  const [loadingList, setLoadingList] = useState(true);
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
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncFailed, setSyncFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'contacts'>('chats');
  const [waContacts, setWaContacts] = useState<WaContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [syncingWa, setSyncingWa] = useState(false);
  const [syncingThreadWa, setSyncingThreadWa] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [reactionsByMessageId, setReactionsByMessageId] = useState<Record<string, string>>({});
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

  const visibleConversations = useMemo(
    () => filterAndSortConversations(conversations, { query, filter, pinnedIds }),
    [conversations, query, filter, pinnedIds],
  );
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
    return mergeMessages(messages, failedMessages);
  }, [messages, activeOutbox]);
  const timeline = useMemo(() => groupMessagesByDay(timelineMessages), [timelineMessages]);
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
    setConversations(result.conversations);
    setLastSyncedAt(Date.now());
    setSyncFailed(false);
    return result.conversations;
  }, [authWa]);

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
        setCursor(page.next_cursor);
        setHasMore(page.has_more);
        setViewerName(page.viewer.name);
        setLastSyncedAt(Date.now());
        setSyncFailed(false);
        stickToBottom.current = true;
        setAtBottom(true);
        await api.chatMarkRead(id, authWa).catch(() => undefined);
        if (seq !== openSeqRef.current) return;
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === id ? { ...conversation, unread_count: 0 } : conversation,
          ),
        );
        announceNotificationsChanged();
        requestAnimationFrame(() => {
          const element = scrollRef.current;
          if (element) element.scrollTop = element.scrollHeight;
        });
      } catch (error) {
        if (seq !== openSeqRef.current) return;
        setThreadError(error instanceof Error ? error.message : 'Gagal memuat percakapan.');
      } finally {
        if (seq === openSeqRef.current) setLoadingThread(false);
      }
    },
    [authWa],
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

  const handleAttachFile = async (file: File | null) => {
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
    const waId = waMessageIdFromClientId(message.client_message_id);
    if (!waId || !activeIdRef.current) return;
    setReactionsByMessageId((prev) => ({ ...prev, [message.id]: emoji }));
    setActionMessageId(null);
    try {
      await api.chatWaReact(activeIdRef.current, waId, emoji);
      showToast(`Reaksi ${emoji} terkirim ke WhatsApp.`, 'success');
    } catch (error) {
      setReactionsByMessageId((prev) => {
        const next = { ...prev };
        delete next[message.id];
        return next;
      });
      showToast(error instanceof Error ? error.message : 'Gagal mengirim reaksi WA.', 'error');
    }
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
          void api
            .chatWaSync(false)
            .then(() => loadConversations())
            .catch(() => undefined);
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

  useEffect(() => {
    if (!activeId) return;
    let active = true;
    let cycle = 0;
    let ticking = false;
    const tick = async () => {
      if (document.visibilityState !== 'visible' || ticking) return;
      const id = activeIdRef.current;
      if (!id) return;
      ticking = true;
      try {
        const updates = await api.chatUpdates(id, authWa);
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
                  last_message: updates.conversation.last_message,
                  last_sender: updates.conversation.last_sender,
                  last_message_at: updates.conversation.last_message_at,
                }
              : conversation,
          ),
        );
        setLastSyncedAt(Date.now());
        setSyncFailed(false);
        await api.chatMarkRead(id, authWa).catch(() => undefined);
        cycle += 1;
        // Segerakkan daftar percakapan (unread & urutan) tiap beberapa siklus saja.
        if (cycle % 3 === 0) await loadConversations().catch(() => undefined);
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
      if (event.key === 'Escape') {
        // Dialog modal (mis. palet perintah) menutup dirinya sendiri lebih dulu.
        if (document.querySelector('[aria-modal="true"]')) return;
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
        if (query) {
          setQuery('');
          return;
        }
        if (actionMessageId) setActionMessageId(null);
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
    emojiOpen,
    replyTarget,
    detailsOpen,
    threadSearchOpen,
    query,
    actionMessageId,
    mobileThread,
    visibleConversations,
    openConversation,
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
    <section
      aria-label="Percakapan"
      className={`relative overflow-hidden rounded-[var(--radius-lg)] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)] ${className}`}
    >
      <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[364px_minmax(0,1fr)]">
        <aside
          aria-label="Daftar percakapan"
          className={`flex min-h-0 min-w-0 flex-col border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] lg:border-r-[0.5px] ${
            mobileThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="shrink-0 bg-[var(--v2-bg-base)]">
            <div className="flex h-14 items-center justify-between gap-2 px-3">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate font-display text-[17px] font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
                  {mode === 'admin'
                    ? sidebarTab === 'contacts'
                      ? 'Kontak WA'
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
                      : 'Cari nama, nomor, atau pesan…'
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
                className="grid grid-cols-2 border-b-[0.5px] border-[var(--v2-border-muted)] px-3"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'chats'}
                  onClick={() => setSidebarTab('chats')}
                  className={`inline-flex h-9 items-center justify-center gap-1.5 border-b-2 text-[12px] font-medium transition-colors ${
                    sidebarTab === 'chats'
                      ? 'border-[var(--v2-text-base)] text-[var(--v2-text-base)]'
                      : 'border-transparent text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                  }`}
                >
                  <MessageCircle aria-hidden="true" className="size-3.5" />
                  Obrolan
                  <span className="font-mono text-[10px] text-[var(--v2-text-faint)]">
                    {conversations.length}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'contacts'}
                  onClick={() => setSidebarTab('contacts')}
                  className={`inline-flex h-9 items-center justify-center gap-1.5 border-b-2 text-[12px] font-medium transition-colors ${
                    sidebarTab === 'contacts'
                      ? 'border-[var(--v2-text-base)] text-[var(--v2-text-base)]'
                      : 'border-transparent text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                  }`}
                >
                  <Users aria-hidden="true" className="size-3.5" />
                  Kontak WA
                  {waContacts.length > 0 && (
                    <span className="font-mono text-[10px] text-[var(--v2-text-faint)]">
                      {waContacts.length}
                    </span>
                  )}
                </button>
              </div>
            )}

            {(mode !== 'admin' || sidebarTab === 'chats') && (
              <div
                role="group"
                aria-label="Saring percakapan"
                className="flex items-center gap-1.5 overflow-x-auto border-b-[0.5px] border-[var(--v2-border-muted)] px-3 py-2"
              >
                {CHAT_FILTERS.map((item) => {
                  const active = filter === item.key;
                  const count = filterCounts[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(item.key)}
                      className={`relative inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border-[0.5px] px-2.5 text-[11px] font-medium transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] ${
                        active
                          ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)]'
                          : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span
                        className={`font-mono text-[9px] tabular-nums ${
                          active ? 'text-[var(--v2-text-inverse)]/75' : 'text-[var(--v2-text-faint)]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {mode === 'admin' && sidebarTab === 'contacts' ? (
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
                  const pinned = pinnedSet.has(conversation.id);
                  const draftBody = drafts[conversation.id]?.body?.trim() ?? '';
                  const preview = draftBody
                    ? `Draft: ${quoteSnippet(draftBody, 64)}`
                    : conversationPreview(conversation);
                  const ownLast =
                    (mode === 'admin' && conversation.last_sender === 'studio') ||
                    (mode === 'customer' && conversation.last_sender === 'customer');
                  return (
                    <li key={conversation.id} className="group relative">
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2 left-0 z-10 w-[2.5px] rounded-r-full bg-[var(--v2-text-base)]"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => void openConversation(conversation.id)}
                        aria-current={active ? 'true' : undefined}
                        className={`flex min-h-[66px] w-full items-center gap-3 px-3 py-2.5 pr-11 text-left transition-colors ${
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
                          highlighted={active || conversation.unread_count > 0}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span
                              className={`min-w-0 flex-1 truncate text-[13.5px] tracking-[-0.01em] text-[var(--v2-text-base)] ${
                                conversation.unread_count > 0 || active
                                  ? 'font-semibold'
                                  : 'font-medium'
                              }`}
                            >
                              {name}
                            </span>
                            <span
                              className={`shrink-0 font-mono text-[10px] tabular-nums ${
                                conversation.unread_count > 0
                                  ? 'font-semibold text-[var(--v2-text-base)]'
                                  : 'text-[var(--v2-text-faint)]'
                              }`}
                            >
                              {relativeTimeLabel(conversation.last_message_at)}
                            </span>
                          </span>
                          <span className="mt-1 flex items-center gap-2">
                            <span
                              className={`flex min-w-0 flex-1 items-center gap-1 text-[12px] ${
                                draftBody
                                  ? 'text-[var(--v2-warning-fg)]'
                                  : conversation.unread_count > 0
                                    ? 'font-medium text-[var(--v2-text-base)]/90'
                                    : 'text-[var(--v2-text-muted)]'
                              }`}
                            >
                              {!draftBody && ownLast && conversation.last_message && (
                                <CheckCheck
                                  aria-hidden="true"
                                  className="size-3.5 shrink-0 text-[var(--v2-text-accent)]"
                                />
                              )}
                              <span className="truncate">{preview}</span>
                            </span>
                            {conversation.status === 'closed' && (
                              <span className="shrink-0 rounded-[var(--radius-xs)] bg-[var(--v2-bg-layer-01)] px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                                Tutup
                              </span>
                            )}
                            {conversation.unread_count > 0 && (
                              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--v2-bg-button-contrast)] px-1.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--v2-text-inverse)]">
                                {conversation.unread_count > 99
                                  ? '99+'
                                  : conversation.unread_count}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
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
                <header className="flex h-14 shrink-0 items-center gap-2 border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2 sm:gap-2.5 sm:px-3.5">
                  <button
                    type="button"
                    onClick={() => setMobileThread(false)}
                    aria-label="Kembali ke daftar percakapan"
                    title="Kembali ke daftar percakapan"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)] lg:hidden"
                  >
                    <ArrowLeft aria-hidden="true" className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailsOpen((open) => !open)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[var(--radius-md)] px-1 py-1 text-left transition-colors hover:bg-[var(--v2-row-hover)]"
                  >
                    <WaAvatar
                      name={displayConversationName(activeConversation, mode)}
                      src={mode === 'admin' ? activeConversation.avatar_url : undefined}
                      sizeClass="size-9"
                      textClass="text-[10px]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold tracking-[-0.015em] text-[var(--v2-text-base)]">
                        {displayConversationName(activeConversation, mode)}
                      </span>
                      <span className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] text-[var(--v2-text-faint)]">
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
                          <span className="truncate">
                            {formatWaDisplay(activeConversation.customer_wa)}
                          </span>
                        )}
                        <span aria-hidden="true" className="hidden sm:inline">
                          ·
                        </span>
                        <span className="hidden truncate sm:inline">
                          {syncStatusLabel(lastSyncedAt, Date.now(), syncFailed)}
                        </span>
                      </span>
                    </span>
                  </button>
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
                </header>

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
                    style={{
                      backgroundImage:
                        'radial-gradient(rgba(255,255,255,0.032) 1px, transparent 1px)',
                      backgroundSize: '18px 18px',
                    }}
                    className="h-full min-h-0 overflow-y-auto overscroll-contain bg-[var(--v2-bg-deep)] px-3 py-4 sm:px-5"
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
                              <div className="sticky top-0 z-10 -mx-3 mb-2 flex items-center gap-3 bg-[var(--v2-bg-deep)]/95 px-3 py-2 backdrop-blur-sm sm:-mx-5 sm:px-5">
                                <span
                                  aria-hidden="true"
                                  className="h-px flex-1 bg-[var(--v2-border-muted)]"
                                />
                                <span className="rounded-full border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--v2-text-muted)]">
                                  {day.label}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className="h-px flex-1 bg-[var(--v2-border-muted)]"
                                />
                              </div>
                              <ol className="space-y-1">
                                {day.items.map((item) => {
                                  const message = item.message;
                                  const own =
                                    (mode === 'customer' && message.sender === 'customer') ||
                                    (mode === 'admin' && message.sender === 'studio');
                                  const pending = message.id.startsWith('local-');
                                  const failed = outboxByMessageId.get(message.id) ?? null;
                                  const parsedQuote = message.body
                                    ? parseReplyQuote(message.body)
                                    : null;
                                  const displayBody = parsedQuote
                                    ? parsedQuote.body
                                    : message.body;
                                  const searching = Boolean(threadQuery.trim());
                                  const matched = searching
                                    ? messageMatchesQuery(message, threadQuery)
                                    : true;
                                  const activeMatch = activeMatchId === message.id;
                                  const actionsVisible = actionMessageId === message.id;
                                  const retrying = failed
                                    ? retryingIds.includes(failed.clientMessageId)
                                    : false;
                                  return (
                                    <li
                                      key={message.id}
                                      data-message-id={message.id}
                                      className={`group flex flex-col ${
                                        own ? 'items-end' : 'items-start'
                                      } ${item.firstInGroup ? 'pt-2.5 first:pt-0' : ''} ${
                                        searching && !matched ? 'opacity-35' : ''
                                      }`}
                                    >
                                      <div
                                        className={`relative flex w-fit max-w-[88%] flex-col sm:max-w-[74%] ${
                                          own ? 'items-end' : 'items-start'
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
                                          onClick={(event) =>
                                            handleBubbleClick(event, message.id)
                                          }
                                          className={`relative max-w-full rounded-[var(--radius-lg)] border-[0.5px] px-3 py-2 ${
                                            own
                                              ? `border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] ${item.firstInGroup ? 'rounded-tr-[4px]' : ''}`
                                              : `border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] ${item.firstInGroup ? 'rounded-tl-[4px]' : ''}`
                                          } ${
                                            failed
                                              ? 'border-[var(--v2-danger-border)]'
                                              : ''
                                          } ${
                                            activeMatch
                                              ? 'ring-2 ring-[var(--v2-border-focus)]'
                                              : ''
                                          }`}
                                        >
                                          {parsedQuote && (
                                            <div className="mb-1.5 rounded-[var(--radius-sm)] border-l-2 border-[var(--v2-border-strong)] bg-[var(--v2-bg-deep)] px-2 py-1.5">
                                              <p className="truncate text-[10px] font-semibold text-[var(--v2-text-muted)]">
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
                                          {displayBody && (
                                            <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--v2-text-base)]">
                                              <HighlightedText
                                                text={displayBody}
                                                query={threadQuery}
                                              />
                                            </p>
                                          )}
                                          {message.attachment && (
                                            <MessageAttachmentCard
                                              attachment={message.attachment}
                                            />
                                          )}
                                          <div
                                            className={`mt-1 flex items-center justify-end gap-1 font-mono text-[9px] ${
                                              failed
                                                ? 'text-[var(--v2-danger-fg)]'
                                                : 'text-[var(--v2-text-faint)]'
                                            }`}
                                          >
                                            {failed && (
                                              <AlertCircle
                                                aria-hidden="true"
                                                className="size-3"
                                              />
                                            )}
                                            {own &&
                                              (pending ? (
                                                <Loader2
                                                  aria-label="Mengirim"
                                                  className="size-2.5 animate-spin"
                                                />
                                              ) : (
                                                <CheckCheck
                                                  aria-label="Terkirim"
                                                  className="size-3 text-[var(--v2-text-accent)]"
                                                />
                                              ))}
                                            <span>{messageClock(message.created_at)}</span>
                                          </div>
                                          {reactionsByMessageId[message.id] && (
                                            <span
                                              aria-label={`Reaksi ${reactionsByMessageId[message.id]}`}
                                              className={`absolute -bottom-2.5 inline-flex h-5 items-center rounded-full border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-03)] px-1.5 text-[11px] leading-none shadow-sm ${
                                                own ? 'left-2' : 'right-2'
                                              }`}
                                            >
                                              {reactionsByMessageId[message.id]}
                                            </span>
                                          )}
                                        </div>

                                        {!failed && (
                                          <div
                                            role="group"
                                            aria-label="Aksi pesan"
                                            className={`z-20 mt-1.5 items-center gap-3 rounded-full border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-03)] px-0.5 py-0.5 shadow-[var(--v2-elevation-floating)] transition-opacity sm:absolute sm:top-1/2 sm:mt-0 sm:-translate-y-1/2 ${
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
                                            {mode === 'admin' &&
                                              waMessageIdFromClientId(message.client_message_id) && (
                                                <div className="flex items-center gap-0.5 border-l-[0.5px] border-[var(--v2-border-muted)] pl-1">
                                                  {WA_QUICK_REACTIONS.map((emoji) => (
                                                    <button
                                                      key={emoji}
                                                      type="button"
                                                      onClick={() => void sendWaReaction(message, emoji)}
                                                      aria-label={`Reaksi ${emoji}`}
                                                      title={`Reaksi ${emoji} di WhatsApp`}
                                                      className="inline-flex size-7 items-center justify-center rounded-full text-xs leading-none transition-transform hover:scale-110 hover:bg-[var(--v2-row-hover)]"
                                                    >
                                                      {emoji}
                                                    </button>
                                                  ))}
                                                </div>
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
                                    </li>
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
                  {activeConversation.status === 'closed' ? (
                    <div className="flex items-center justify-center gap-2 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-3 py-2.5 text-center text-xs text-[var(--v2-text-muted)]">
                      <Info aria-hidden="true" className="size-3.5 shrink-0" />
                      Percakapan ditutup. Hubungi studio melalui WhatsApp untuk topik baru.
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
                            <p className="font-mono text-[9px] text-[var(--v2-text-faint)]">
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
                          className="mb-2 flex gap-1.5 overflow-x-auto pb-1"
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
                        className="relative flex items-end gap-1.5 rounded-[18px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-1.5 shadow-[var(--v2-elevation-input)] transition-colors focus-within:border-[var(--v2-border-focus)]"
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
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={attaching || attachingHere}
                          aria-label="Lampirkan berkas"
                          title="Lampirkan berkas (maks 200 MB)"
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-03)] hover:text-[var(--v2-text-base)] disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          {attachingHere ? (
                            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                          ) : (
                            <Paperclip aria-hidden="true" className="size-4" />
                          )}
                        </button>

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

                        <button
                          type="submit"
                          disabled={(!composer.trim() && !attachment) || attaching || attachingHere}
                          aria-label="Kirim pesan"
                          title="Kirim pesan (Enter)"
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)] transition-colors hover:bg-[var(--v2-bg-button-contrast-hover)] disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <ArrowUp aria-hidden="true" className="size-4" />
                        </button>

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
                    className="absolute inset-y-0 right-0 z-30 flex w-[min(320px,100%)] flex-col border-l-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] shadow-[var(--v2-elevation-floating)] xl:static xl:z-auto xl:w-[300px] xl:shrink-0 xl:shadow-none"
                  >
                    <div className="flex h-16 shrink-0 items-center justify-between border-b-[0.5px] border-[var(--v2-border-muted)] px-4">
                      <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">
                        Detail percakapan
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
                    <div className="min-h-0 flex-1 overflow-y-auto p-4">
                      <div className="flex flex-col items-center text-center">
                        <WaAvatar
                          name={displayConversationName(activeConversation, mode)}
                          src={mode === 'admin' ? activeConversation.avatar_url : undefined}
                          sizeClass="size-16"
                          textClass="text-base"
                          highlighted
                        />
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
                              className="h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border-[0.5px] border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-01)] px-2.5 text-xs text-[var(--v2-text-base)] focus:outline-none"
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
                                className="inline-flex size-7 items-center justify-center rounded-full text-[var(--v2-text-faint)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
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
                        <div className="mt-4 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => void copyNumber(activeConversation.customer_wa)}
                            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2 text-[11px] font-medium text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-02)]"
                          >
                            <Copy aria-hidden="true" className="size-3.5" />
                            Salin nomor
                          </button>
                          {waLink ? (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2 text-[11px] font-medium text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-bg-layer-02)]"
                            >
                              <ExternalLink aria-hidden="true" className="size-3.5" />
                              WhatsApp
                            </a>
                          ) : (
                            <span
                              aria-disabled="true"
                              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-md)] border-[0.5px] border-[var(--v2-border-muted)] px-2 text-[11px] font-medium text-[var(--v2-text-faint)] opacity-50"
                            >
                              <ExternalLink aria-hidden="true" className="size-3.5" />
                              WhatsApp
                            </span>
                          )}
                        </div>
                      )}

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
                            <dd className="text-right font-mono text-[var(--v2-text-base)]">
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
                          <dd className="text-right font-medium text-[var(--v2-text-base)]">
                            {messages.length}
                            {hasMore ? '+' : ''}
                          </dd>
                        </div>
                      </dl>

                      <p className="mt-3 text-[10px] leading-relaxed text-[var(--v2-text-faint)]">
                        {mode === 'admin'
                          ? 'Sematan dan draf tersimpan di peramban ini saja. Pesan tetap tersimpan di server studio.'
                          : 'Sematan dan draf tersimpan di peramban ini saja. Balasan studio juga dikirim ke WhatsApp Anda bila nomor terdaftar.'}
                      </p>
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
              style={{
                backgroundImage:
                  'radial-gradient(rgba(255,255,255,0.032) 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
              className="flex h-full min-h-80 flex-col items-center justify-center bg-[var(--v2-bg-deep)] px-6 text-center"
            >
              <img
                src="/int.svg"
                alt="in.torma"
                className="h-7 w-auto opacity-80"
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
                    Enter
                  </kbd>
                  Kirim
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
