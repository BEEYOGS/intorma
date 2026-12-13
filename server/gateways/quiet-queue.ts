/**
 * Mengirim ulang notifikasi yang tertahan jam tenang.
 *
 * Kenapa ini ada: `notifyAdmins`/`notifyCustomer` menahan push ketika penerima
 * sedang jam tenang, dan tanpa antrean notifikasi itu **hilang selamanya** —
 * tidak ada yang memberi tahu penerima setelah jam tenang berakhir.
 *
 * Aturan yang dipakai:
 * - Hanya entri yang `next_attempt_at`-nya sudah lewat (jam tenang sudah selesai).
 * - Penerima yang **kembali** masuk jam tenang (mis. mengubah jam tenang, atau
 *   zona waktunya bergeser) tidak dikirimi; `next_attempt_at` dimajukan ke jam
 *   selesai berikutnya alih-alih memaksa kirim.
 * - Kegagalan kirim tidak membuang entri: entri dibiarkan supaya dicoba lagi.
 * - `push_enabled` yang dimatikan penerima membuang entri — ia sudah memilih
 *   untuk tidak menerima push.
 */
import { logger } from '../logger';
import { storeRepo, type QuietPushQueueRecord } from '../store';
import { isWithinQuietHours } from '../../src/lib/quiet-hours';
import { quietHoursEnd } from '../../src/lib/quiet-hours-window';
import { deliverPush, isPushConfigured } from './push';

export interface DrainResult {
  configured: boolean;
  due: number;
  sent: number;
  rescheduled: number;
  dropped: number;
  failed: number;
}

const EMPTY: DrainResult = {
  configured: false,
  due: 0,
  sent: 0,
  rescheduled: 0,
  dropped: 0,
  failed: 0,
};

/** Teks untuk notifikasi gabungan ketika beberapa perubahan tertahan. */
function bodyFor(entry: QuietPushQueueRecord): string {
  if (entry.suppressed_count <= 1) return entry.body;
  return `${entry.body} (+${entry.suppressed_count - 1} pembaruan lain tertahan)`;
}

/**
 * Batas percobaan kirim ulang. Setelah ini entri dibuang: endpoint yang
 * benar-benar mati tidak boleh membuat antrean tumbuh tanpa akhir.
 */
const MAX_ATTEMPTS = 3;

/** Percobaan berikutnya sehari kemudian — cukup lama untuk melewati gangguan sesaat. */
function nextRetryFrom(now: Date): string {
  return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Kirim semua notifikasi tertahan yang sudah jatuh tempo.
 *
 * `now` bisa diberikan supaya tes tidak bergantung pada jam dinding.
 */
export async function drainQuietQueue(now: Date = new Date()): Promise<DrainResult> {
  if (!(await isPushConfigured())) return EMPTY;

  let due: QuietPushQueueRecord[];
  try {
    due = await storeRepo.listDueQuietPush(now);
  } catch (err) {
    logger.warn('push', {
      msg: 'load quiet queue failed',
      fields: { error: err instanceof Error ? err.message.slice(0, 200) : 'unknown' },
    });
    return { ...EMPTY, configured: true };
  }
  if (due.length === 0) return { ...EMPTY, configured: true };

  const result: DrainResult = { ...EMPTY, configured: true, due: due.length };
  const done: QuietPushQueueRecord[] = [];

  for (const entry of due) {
    try {
      const prefs = await storeRepo.getNotificationPreferences(
        entry.recipient_type,
        entry.recipient_ref,
      );

      // Penerima mematikan push: hormati pilihannya, jangan kirim.
      if (!prefs.push_enabled) {
        done.push(entry);
        result.dropped += 1;
        continue;
      }

      // Masih (atau kembali) di jam tenang: tunda, jangan paksa kirim.
      // Pakai `deferQuietPush` — bukan `enqueueQuietPush` — supaya isi dan
      // hitungan tertahan tidak berubah; yang berubah hanya jadwalnya.
      if (isWithinQuietHours(now, prefs)) {
        const end = quietHoursEnd(now, prefs, isWithinQuietHours);
        if (end) {
          await storeRepo.deferQuietPush([entry], end.toISOString());
          result.rescheduled += 1;
          continue;
        }
      }

      const records = await storeRepo.getPushSubscriptions(
        entry.recipient_type,
        entry.recipient_ref,
      );
      if (records.length === 0) {
        // Tidak ada perangkat lagi; menahan entri hanya membuat antrean menumpuk.
        done.push(entry);
        result.dropped += 1;
        continue;
      }

      const delivery = await deliverPush(records, {
        title: entry.title,
        body: bodyFor(entry),
        url: entry.url,
        tag: entry.tag,
        data: { queued: true, suppressed: entry.suppressed_count },
      });
      if (delivery.deadEndpoints?.length) {
        await Promise.all(
          delivery.deadEndpoints.map((endpoint) =>
            storeRepo.deletePushSubscription(endpoint).catch(() => 0),
          ),
        );
      }
      if (delivery.failed > 0 && delivery.sent === 0) {
        // Biarkan entri: percobaan berikutnya masih berguna. Tetapi antrean
        // tidak boleh berputar selamanya ketika endpoint-nya memang mati —
        // setelah MAX_ATTEMPTS entri dibuang agar tidak menumpuk.
        const attempts = (entry.attempts ?? 0) + 1;
        if (attempts >= MAX_ATTEMPTS) {
          done.push(entry);
          result.dropped += 1;
        } else {
          await storeRepo.markQuietPushFailed([entry], nextRetryFrom(now));
        }
        result.failed += 1;
        continue;
      }
      done.push(entry);
      result.sent += delivery.sent;
    } catch (err) {
      result.failed += 1;
      logger.warn('push', {
        msg: 'quiet queue send failed',
        fields: { error: err instanceof Error ? err.message.slice(0, 200) : 'unknown' },
      });
    }
  }

  try {
    await storeRepo.deleteQuietPush(done);
  } catch (err) {
    logger.warn('push', {
      msg: 'clear quiet queue failed',
      fields: { error: err instanceof Error ? err.message.slice(0, 200) : 'unknown' },
    });
  }
  return result;
}
