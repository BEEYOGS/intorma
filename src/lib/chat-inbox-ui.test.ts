/**
 * Penjaga perilaku inbox percakapan interaktif di `ChatWorkspace`.
 *
 * Tes ini mengunci kontrak yang tidak terlihat dari tes murni `chat-inbox.ts`:
 * pencarian & saringan terhubung ke UI, draf tidak bocor antar percakapan,
 * balasan memakai kutipan WhatsApp, pesan gagal punya outbox dengan
 * `clientMessageId` yang sama saat dicoba ulang, polling 10 detik tetap ada,
 * tombol kirim netral (bukan biru), dan panel detail memakai tautan WA aman.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sourcePath = path.join(root, 'src', 'components', 'chat', 'ChatWorkspace.tsx');
const source = fs.readFileSync(sourcePath, 'utf8');

function sliceBetween(startMarker: string, endMarker: string): string {
  const start = source.indexOf(startMarker);
  assert.ok(start >= 0, `penanda awal tidak ditemukan: ${startMarker}`);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.ok(end > start, `penanda akhir tidak ditemukan: ${endMarker}`);
  return source.slice(start, end);
}

test('inbox: pencarian, saringan, dan sematan terhubung ke helper murni', () => {
  assert.match(
    source,
    /filterAndSortConversations\(conversations,\s*\{\s*query,\s*filter,\s*pinnedIds\s*\}\)/,
    'daftar percakapan harus memakai filterAndSortConversations(query, filter, pinnedIds)',
  );
  assert.match(source, /CHAT_FILTERS\.map/, 'chip saringan harus dirender dari CHAT_FILTERS');
  assert.match(source, /conversationFilterCounts\(conversations\)/);
  assert.match(source, /aria-pressed=\{active\}/);
  assert.match(source, /loadPinnedConversationIds\(storage,\s*scope\)/);
  assert.match(source, /savePinnedConversationIds\(storage,\s*scope,\s*next\)/);
  assert.match(source, /togglePinnedId\(pinnedIds,\s*conversationId\)/);
  assert.match(source, /id="chat-search"/);
  assert.match(source, /Draft: \$\{quoteSnippet\(draftBody, 64\)\}/);
});

test('inbox: draf disimpan per percakapan dan dipulihkan saat berpindah', () => {
  const composer = sliceBetween('const handleComposerChange =', 'const clearDraftFor =');
  assert.match(
    composer,
    /persistDrafts\(withChatDraft\(draftsRef\.current,\s*active,\s*clipped\)\)/,
    'setiap ketikan harus memperbarui draf percakapan aktif',
  );
  assert.match(
    source,
    /saveChatDrafts\(storage,\s*scope,\s*next\)/,
    'draf harus ditulis ke localStorage berlingkup mode/nomor',
  );
  const open = sliceBetween('const openConversation = useCallback(', 'const loadOlder = useCallback(');
  assert.match(
    open,
    /const draftBody = draftsRef\.current\[id\]\?\.body \?\? '';/,
    'membuka percakapan harus memuat draf percakapan itu',
  );
  assert.match(open, /composerRef\.current = draftBody;/);
  assert.match(source, /chatPrefsScope\(mode,\s*customerWa\)/);
  assert.match(open, /setComposer\(/);
});

test('inbox: balasan memakai kutipan WhatsApp dan dapat dibatalkan', () => {
  assert.match(
    source,
    /formatReplyQuote\(replyTarget,\s*typedBody \|\| \(pendingAttachment \? 'Lampiran' : ''\)\)/,
    'pengiriman dengan balasan wajib membentuk kutipan > Nama: potongan',
  );
  assert.match(source, /parseReplyQuote\(message\.body\)/, 'gelembung harus mem-parse kutipan');
  assert.match(source, /<HighlightedText\s+text=\{parsedQuote\.text\}/, 'kutipan ikut disorot pencarian');
  assert.match(source, /Membalas \{replyTarget\.author\}/);
  assert.match(source, /aria-label="Batalkan balasan"/);
  assert.match(source, /onClick=\{\(\) => startReply\(message\)\}/);
  const reply = sliceBetween('const startReply = (message: ChatMessage)', 'const copyMessage = async');
  assert.match(
    reply,
    /const quoteOverhead = formatReplyQuote\(target, 'x'\)\.length - 1;/,
    'overhead kutipan harus menyertakan pemisah baris kosong',
  );
  assert.match(reply, /MESSAGE_BODY_MAX - quoteOverhead/, 'sisa karakter memperhitungkan kutipan');
  assert.match(reply, /setReplyTarget\(target\)/);
});

test('inbox: pesan gagal masuk outbox dan coba lagi memakai clientMessageId sama', () => {
  assert.match(
    source,
    /const result = await api\.chatSend\(\s*item\.conversationId,\s*item\.body,\s*item\.clientMessageId,\s*authWa,\s*item\.attachment\?\.code \?\? null,\s*\)/,
    'retry wajib memakai id klien yang sama agar idempoten di server',
  );
  assert.match(source, /Gagal terkirim: \{failed\.error\}/);
  assert.match(source, /onClick=\{\(\) => void retryOutboxItem\(failed\)\}/);
  assert.match(source, /onClick=\{\(\) => dismissOutboxItem\(failed\)\}/);
  assert.match(source, /Coba lagi/);
  const send = sliceBetween('const handleSend = async', 'const retryOutboxItem = async');
  assert.match(send, /clientMessageId,\s*conversationId: targetConversationId,/, 'kegagalan menyimpan id klien');
  assert.match(send, /setOutbox\(\(current\) => \[/, 'kegagalan mengisi outbox, bukan menghilangkan pesan');
  assert.match(send, /id: `local-\$\{clientMessageId\}`/);
  assert.match(send, /crypto\.randomUUID\(\)/);
});

test('inbox: tombol kirim netral dan lampiran-saja tetap bisa dikirim', () => {
  assert.match(
    source,
    /aria-label="Kirim pesan"[\s\S]{0,220}?bg-\[var\(--v2-bg-button-contrast\)\] text-\[var\(--v2-text-inverse\)\]/,
    'tombol kirim wajib memakai kontrol kontras netral, bukan Royal Blue',
  );
  assert.doesNotMatch(source, /gradient-brand/, 'inbox v2 tidak boleh memakai gradien biru lama');
  assert.match(
    source,
    /disabled=\{\(!composer\.trim\(\) && !attachment\) \|\| attaching \|\| attachingHere\}/,
    'lampiran tanpa teks tetap dapat dikirim',
  );
  assert.match(source, /const typedBody = composerRef\.current\.trim\(\)/);
  assert.match(source, /if \(!typedBody && !pendingAttachment\) return;/);
});

test('inbox: balasan cepat, emoji, drag-drop, dan tempel berkas terpasang', () => {
  assert.match(source, /QUICK_REPLIES\[mode\]\.map/);
  assert.match(source, /onClick=\{\(\) => applyQuickReply\(template\)\}/);
  assert.match(source, /EMOJI_SET\.map/);
  assert.match(source, /onClick=\{\(\) => insertEmoji\(emoji\)\}/);
  assert.match(source, /aria-label="Sisipkan emoji"/);
  assert.match(source, /onDragOver=\{handleDragOver\}/);
  assert.match(source, /onDrop=\{handleDrop\}/);
  assert.match(source, /onPaste=\{handlePaste\}/);
  assert.match(source, /Lepaskan berkas untuk melampirkan/);
  assert.match(source, /src=\{attachment\.previewUrl\}/, 'pratinjau gambar lampiran memakai blob lokal');
  assert.match(source, /URL\.revokeObjectURL\(/, 'URL blob wajib dibersihkan');
});

test('inbox: polling 10 detik hanya saat tab terlihat dan menandai dibaca', () => {
  assert.match(source, /const POLL_INTERVAL_MS = 10_000;/);
  assert.match(source, /window\.setInterval\(\(\) => void tick\(\), POLL_INTERVAL_MS\)/);
  assert.match(
    source,
    /if \(document\.visibilityState !== 'visible' \|\| ticking\) return;/,
    'polling wajib berhenti saat tab tersembunyi dan tidak menumpuk',
  );
  assert.match(source, /document\.addEventListener\('visibilitychange', onVisible\)/);
  assert.match(source, /api\.chatUpdates\(id, authWa\)/);
  assert.match(source, /api\.chatMarkRead\(id, authWa\)/);
  assert.match(source, /syncStatusLabel\(lastSyncedAt, Date\.now\(\), syncFailed\)/);
});

test('inbox: pencarian dalam percakapan menyorot dan menggulir ke hasil', () => {
  assert.match(source, /id="chat-thread-search"/);
  assert.match(source, /messageMatchesQuery\(message, threadQuery\)/);
  assert.match(source, /highlightSegments\(text, query\)/);
  assert.match(source, /<mark\s+key=\{index\}/);
  assert.match(source, /data-message-id=\{message\.id\}/);
  assert.match(source, /node\.scrollIntoView\(\{ block: 'center' \}\)/);
  assert.match(source, /event\.key === 'Enter'[\s\S]{0,120}?stepThreadMatch\(event\.shiftKey \? -1 : 1\)/);
});

test('inbox: pintasan papan ketik dibatasi berlapis', () => {
  assert.match(source, /event\.metaKey \|\| event\.ctrlKey\) && !event\.altKey && event\.key\.toLowerCase\(\) === 'k'/);
  assert.match(
    source,
    /if \(document\.querySelector\('\[aria-modal="true"\]'\)\) return;[\s\S]{0,260}?event\.stopImmediatePropagation\(\);/,
    'Ctrl+K harus menghormati dialog terbuka dan mengklaim pintasan dari palet AdminShell',
  );
  assert.match(
    source,
    /window\.addEventListener\('keydown', onKeyDown, true\)/,
    'pintasan inbox wajib di fase capture agar tidak didahului palet perintah AdminShell',
  );
  assert.match(source, /listSearchRef\.current\?\.focus\(\)/);
  assert.match(source, /event\.altKey && \(event\.key === 'ArrowDown' \|\| event\.key === 'ArrowUp'\)/);
  const escape = sliceBetween("if (event.key === 'Escape') {", "if (event.altKey && (event.key === 'ArrowDown'");
  for (const closeCall of [
    'setEmojiOpen(false)',
    'setReplyTarget(null)',
    'setDetailsOpen(false)',
    'setThreadSearchOpen(false)',
    'setQuery(\'\')',
  ]) {
    assert.ok(escape.includes(closeCall), `Escape berlapis harus memanggil ${closeCall}`);
  }
});

test('inbox: panel detail memuat tautan WA aman dan menjadi panel statis di xl', () => {
  assert.match(source, /id="chat-details-panel"/);
  assert.match(source, /normalizeWA\(activeConversation\.customer_wa\)/);
  assert.match(source, /`https:\/\/wa\.me\/\$\{activeWaDigits\}`/);
  assert.match(source, /href=\{waLink\}[\s\S]{0,160}?rel="noopener noreferrer"/);
  assert.match(source, /xl:static/);
  assert.match(source, /onClick=\{\(\) => void copyNumber\(activeConversation\.customer_wa\)\}/);
  assert.match(source, /Salin nomor/);
  assert.match(source, /aria-expanded=\{detailsOpen\}/);
  assert.match(source, /Sematan dan draf tersimpan di peramban ini saja/);
});

test('inbox: ponsel mulai dari daftar dan target sentuh utama >= 44px', () => {
  assert.match(
    source,
    /const \[mobileThread, setMobileThread\] = useState\(Boolean\(initialConversationId\)\)/,
    'di ponsel tanpa tautan ?chat= pengguna harus mulai dari daftar, bukan utas',
  );
  assert.match(
    source,
    /requested \?\? activeIdRef\.current \?\? \(desktop \? \(list\[0\]\?\.id \?\? null\) : null\)/,
    'hanya layar >=1024px yang boleh membuka percakapan pertama otomatis',
  );
  const actionButtons = source.match(
    /relative inline-flex size-8 items-center justify-center rounded-full[^"]*before:-inset-1\.5/g,
  ) ?? [];
  assert.equal(
    actionButtons.length,
    2,
    'dua tombol aksi gelembung wajib size-8 + before:-inset-1.5 (area sentuh 44px)',
  );
  assert.match(
    source,
    /absolute bottom-1 right-1 inline-flex size-9[\s\S]{0,200}?before:-inset-1 before:content-\[''\]/,
    'tombol semat 36px wajib dikompensasi before:-inset-1 menjadi 44px',
  );
  const pill = sliceBetween('onClick={() => scrollToBottom(true)}', '<ArrowDown');
  assert.match(pill, /min-h-11/, 'pil pesan terbaru wajib setinggi minimal 44px');
  const back = sliceBetween('aria-label="Kembali ke daftar percakapan"', 'lg:hidden');
  assert.match(back, /size-11/, 'tombol kembali ponsel wajib 44px');
  const threadSearch = sliceBetween('title="Cari di dalam percakapan"', '<Search');
  assert.match(threadSearch, /size-11/, 'tombol cari utas wajib 44px');
  const details = sliceBetween('title="Detail percakapan"', '<Info');
  assert.match(details, /size-11/, 'tombol detail percakapan wajib 44px');
  const send = sliceBetween('aria-label="Kirim pesan"', '<ArrowUp');
  assert.match(send, /size-11/, 'tombol kirim wajib 44px');
});

test('inbox: gulir otomatis, pil pesan baru, dan muat pesan lama', () => {
  assert.match(source, /if \(element\.scrollTop < 48 && hasMore && !loadingOlderRef\.current\) void loadOlder\(\);/);
  assert.match(source, /const distance = element\.scrollHeight - element\.scrollTop - element\.clientHeight;/);
  assert.match(source, /setUnseenCount\(\(count\) => count \+ freshCount\)/);
  assert.match(source, /unseenCount > 0 \? `\$\{unseenCount\} pesan baru` : 'Pesan terbaru'/);
  assert.match(source, /onClick=\{\(\) => scrollToBottom\(true\)\}/);
  assert.match(source, /Muat pesan lama/);
  assert.match(source, /groupMessagesByDay\(timelineMessages\)/);
  assert.match(source, /day\.label/);
});

test('inbox: teks pesan dirender dengan format WhatsApp dan tautan aman', () => {
  const block = sliceBetween('function FormattedText(', 'function shortenQuickReply(');
  assert.match(block, /parseWaText\(text\)/, 'FormattedText wajib memakai parser murni parseWaText');
  assert.match(block, /highlightSegments\(segment\.text, query\)/, 'penyorotan pencarian tetap bekerja di segmen berformat');
  assert.match(block, /segment\.bold[\s\S]{0,120}<strong/, 'tebal dirender sebagai <strong>');
  assert.match(block, /segment\.italic[\s\S]{0,120}<em/, 'miring dirender sebagai <em>');
  assert.match(block, /segment\.strike[\s\S]{0,120}<s>/, 'coret dirender sebagai <s>');
  assert.match(block, /segment\.mono[\s\S]{0,160}<code/, 'mono dirender sebagai <code>');
  assert.match(
    block,
    /href=\{segment\.href\}[\s\S]{0,260}?target="_blank"[\s\S]{0,120}?rel="noopener noreferrer"/,
    'tautan hanya memakai href dari parser dan membuka tab aman',
  );
  assert.match(
    source,
    /<FormattedText\s+text=\{displayBody\}\s+query=\{threadQuery\}/,
    'gelembung pesan wajib memakai FormattedText pada isi pesan',
  );
  assert.match(
    source,
    /infoMessage\.body \? \(\s*<FormattedText text=\{infoMessage\.body\} query="" \/>/,
    'modal Info pesan juga menampilkan format yang sama',
  );
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/, 'format WhatsApp tidak boleh memakai HTML mentah');
  assert.match(source, /Format teks WhatsApp/, 'daftar pintasan menjelaskan penanda format WhatsApp');
});

test('inbox: pemisah pesan belum dibaca tampil pada batas pesan pertama', () => {
  assert.match(source, /findUnreadDivider\(/, 'ChatWorkspace wajib memakai findUnreadDivider');
  assert.match(
    source,
    /findUnreadDivider\(\s*page\.messages,\s*page\.conversation\.unread_count,/,
    'jumlah belum dibaca diambil dari respons server sebelum ditandai dibaca',
  );
  assert.match(
    source,
    /setUnreadDivider\(divider \? \{ \.\.\.divider, conversationId: id \} : null\)/,
    'pemisah disimpan bersama id percakapan asalnya',
  );
  assert.match(source, /const showUnreadDivider =/, 'pemisah dihitung per pesan');
  assert.match(
    source,
    /role="separator"[\s\S]{0,200}?aria-label=\{`\$\{unreadDivider\.count\} pesan belum dibaca`\}/,
    'pemisah punya label aksesibel jumlah pesan',
  );
  assert.match(source, /\{unreadDivider\.count\} pesan belum dibaca/, 'teks pemisah menampilkan jumlah');
  assert.match(
    source,
    /role="separator"[\s\S]{0,700}?bg-\[var\(--v2-success-bg\)\][\s\S]{0,200}?text-\[var\(--v2-success-fg\)\]/,
    'pemisah memakai token sukses tema gelap/terang',
  );
  assert.match(
    source,
    /setMessages\(\[\]\);\s*messagesRef\.current = \[\];\s*setUnreadDivider\(null\);/,
    'pemisah dibersihkan saat berpindah percakapan',
  );
  assert.match(
    source,
    /setUnseenCount\(0\);\s*setUnreadDivider\(null\);\s*setMessages\(\(current\) => \[\.\.\.current, optimistic\]\)/,
    'pemisah dibersihkan saat pengguna mengirim balasan',
  );
  assert.match(source, /<Fragment key=\{message\.id\}>/, 'pemisah dan gelembung berbagi kunci stabil');
});

test('inbox: panel detail mengekspor obrolan lengkap ke berkas teks aman', () => {
  assert.match(source, /buildChatExport\(/, 'ChatWorkspace wajib memakai buildChatExport');
  assert.match(source, /chatExportFilename\(/, 'nama berkas ekspor memakai helper aman');
  assert.match(
    source,
    /import \{ unduhBlob \} from '\.\.\/\.\.\/lib\/sticker\/zip';/,
    'unduhan memakai helper unduhBlob yang sudah teruji',
  );
  const block = sliceBetween(
    'const exportActiveConversation = async () => {',
    'const openConversation = useCallback(',
  );
  assert.match(
    block,
    /while \(remaining && nextCursor && pages < CHAT_EXPORT_MAX_PAGES\)/,
    'ekspor menarik halaman pesan lama sampai batas aman',
  );
  assert.match(
    block,
    /before: nextCursor[\s\S]{0,80}?limit: CHAT_EXPORT_PAGE_SIZE/,
    'halaman lama diminta dengan kursor berikutnya',
  );
  assert.match(
    block,
    /remaining = page\.has_more;[\s\S]{0,80}?nextCursor = page\.next_cursor;/,
    'status halaman diperbarui dari respons server',
  );
  assert.match(
    block,
    /if \(activeIdRef\.current !== id\) return;/,
    'ekspor batal bila pengguna berpindah percakapan',
  );
  assert.match(
    block,
    /new Blob\(\['\\uFEFF' \+ text\], \{ type: 'text\/plain;charset=utf-8' \}\)/,
    'berkas diekspor sebagai teks UTF-8 dengan BOM',
  );
  assert.match(
    block,
    /unduhBlob\([\s\S]{0,200}?chatExportFilename\(conversation, mode, exportedAt\)/,
    'unduhan memakai nama berkas dari helper',
  );
  assert.match(block, /truncated,[\s\S]{0,250}?showToast\(/, 'pemotongan ekspor dilaporkan jujur');
  const button = sliceBetween('onClick={() => void exportActiveConversation()}', '</button>');
  assert.match(button, /disabled=\{exportingChat \|\| messages\.length === 0\}/, 'tombol ekspor nonaktif saat mengekspor/kosong');
  assert.match(button, /min-h-11/, 'tombol ekspor memenuhi target sentuh 44px');
  assert.match(button, /Ekspor obrolan \(\.txt\)/, 'tombol ekspor berlabel jelas');
  assert.match(button, /Mengekspor…/, 'tombol menampilkan status mengekspor');
});
