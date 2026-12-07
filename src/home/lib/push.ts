/** Status dan aksi Web Push untuk komponen Vue di area publik. */
import { computed, onMounted, ref } from 'vue';
import {
  disableWebPush,
  enableWebPush,
  readPushStatus,
  sendTestPush,
  syncWebPush,
  type PushStatus,
} from '../../lib/push';

const IDLE: PushStatus = { state: 'checking', message: 'Memeriksa dukungan notifikasi…' };

export function useStudioPush() {
  const status = ref<PushStatus>(IDLE);
  const busy = ref(false);
  const note = ref('Aktifkan untuk kabar produksi dan promo.');

  const subscribed = computed(() => status.value.state === 'subscribed');
  const blocked = computed(() =>
    ['unsupported', 'insecure', 'server-off', 'needs-install'].includes(status.value.state),
  );

  async function refresh(): Promise<void> {
    const next = await readPushStatus();
    status.value = next;
    if (next.state === 'subscribed') {
      note.value = 'Kabar studio aktif di perangkat ini.';
      await syncWebPush();
      return;
    }
    note.value = next.message;
  }

  async function toggle(next: boolean): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    try {
      if (next) {
        const result = await enableWebPush();
        status.value = { state: result.state, message: result.message };
        note.value = result.message;
        if (result.ok) {
          await sendTestPush().catch(() => ({ sent: 0, failed: 0 }));
          await refresh();
        }
      } else {
        const result = await disableWebPush();
        status.value = { state: result.state, message: result.message };
        note.value = result.message;
      }
    } catch {
      note.value = 'Notifikasi gagal diubah. Coba lagi.';
      await refresh();
    } finally {
      busy.value = false;
    }
  }

  onMounted(refresh);

  return { status, subscribed, blocked, busy, note, toggle, refresh };
}
