<script setup lang="ts">
/**
 * Percakapan pesanan antara pelanggan dan studio.
 *
 * Semua pesan disimpan di server dan sudah memiliki penanda baca dua arah,
 * jadi percakapan bisa berlanjut dari perangkat berbeda.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Send } from '@lucide/vue';
import Button from '../ui/Button.vue';
import Textarea from '../ui/Textarea.vue';
import EmptyState from '../ui/EmptyState.vue';
import Skeleton from '../ui/Skeleton.vue';
import { api } from '../../lib/api';
import { errorMessage } from '../../stores/toast';
import { messageBodyError, messageTime, normalizeMessageBody, quickRepliesFor, type MessageViewer } from '../../lib/messages';
import type { OrderConversation } from '../../lib/types';

const props = withDefaults(
  defineProps<{
    code: string;
    viewer: MessageViewer;
    customerWa?: string;
    pollMs?: number;
  }>(),
  { pollMs: 45_000 },
);

const conversation = ref<OrderConversation | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);
const draft = ref('');
const sending = ref(false);
const composeError = ref<string | null>(null);

const quickReplies = computed(() => quickRepliesFor(props.viewer));
const unreadForMe = computed(() => {
  const unread = conversation.value?.unread;
  if (!unread) return 0;
  return props.viewer === 'customer' ? unread.customer : unread.studio;
});

async function load(markRead = true) {
  try {
    const next = await api.getOrderMessages(props.code, props.customerWa);
    conversation.value = next;
    error.value = null;
    const pending = props.viewer === 'customer' ? next.unread.customer : next.unread.studio;
    if (markRead && pending > 0) {
      await api.markOrderMessagesRead(props.code, props.customerWa);
      conversation.value = { messages: next.messages, unread: { customer: 0, studio: 0 } };
    }
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}

let timer: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  void load();
  if (props.pollMs > 0) timer = setInterval(() => void load(), props.pollMs);
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});

watch(() => props.code, () => void load());

async function send() {
  const problem = messageBodyError(draft.value);
  if (problem) {
    composeError.value = problem;
    return;
  }
  sending.value = true;
  composeError.value = null;
  try {
    await api.sendOrderMessage(props.code, normalizeMessageBody(draft.value), props.customerWa);
    draft.value = '';
    await load(false);
  } catch (cause) {
    composeError.value = errorMessage(cause);
  } finally {
    sending.value = false;
  }
}

function useQuickReply(text: string) {
  draft.value = draft.value ? draft.value + ' ' + text : text;
}

const messages = computed(() => conversation.value?.messages ?? []);
</script>
<template>
  <section class="chat">
    <header class="chat-head">
      <h2 class="chat-title">Percakapan</h2>
      <span v-if="unreadForMe > 0" class="chat-unread">{{ unreadForMe }} baru</span>
    </header>

    <div v-if="loading" class="chat-loading">
      <Skeleton :height="44" />
    </div>

    <p v-else-if="error" class="chat-error" role="alert">{{ error }}</p>

    <EmptyState
      v-else-if="!messages.length"
      title="Belum ada pesan"
      description="Gunakan ruang ini untuk bertanya soal desain, tenggat, atau berkas yang perlu dikirim."
    />

    <ul v-else class="chat-list">
      <li v-for="message in messages" :key="message.id" class="bubble" :class="message.sender">
        <div class="bubble-head">
          <span class="bubble-who">{{ message.sender === 'studio' ? 'Studio' : 'Anda' }}</span>
          <span class="bubble-time">{{ messageTime(message.created_at) }}</span>
        </div>
        <p class="bubble-body">{{ message.body }}</p>
      </li>
    </ul>

    <div class="composer">
      <div class="quick">
        <button v-for="reply in quickReplies" :key="reply" type="button" class="quick-chip" @click="useQuickReply(reply)">
          {{ reply }}
        </button>
      </div>
      <Textarea v-model="draft" :rows="3" placeholder="Tulis pesan untuk studio..." />
      <div class="composer-foot">
        <span v-if="composeError" class="compose-error">{{ composeError }}</span>
        <span v-else class="compose-hint">Dibalas pada jam kerja 09.00 sampai 18.00 WIB.</span>
        <Button variant="primary" size="sm" :icon-left="Send" :loading="sending" @click="send">Kirim</Button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.chat {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  padding: 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.chat-title {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.chat-unread {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  padding: 0.0625rem 0.3125rem;
  border-radius: 9999px;
  background: color-mix(in oklab, var(--accent) 12%, transparent);
  color: var(--accent);
}

.chat-error,
.compose-error {
  font-size: 0.6875rem;
  color: var(--danger);
}

.chat-loading {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.chat-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  max-height: 340px;
  overflow-y: auto;
  padding-right: 0.125rem;
}

.bubble {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  max-width: 88%;
  padding: 0.4375rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.bubble.studio {
  align-self: flex-start;
  border-color: color-mix(in oklab, var(--accent) 22%, var(--border));
  background: color-mix(in oklab, var(--accent) 5%, var(--bg));
}

.bubble.customer {
  align-self: flex-end;
}

.bubble-head {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.5625rem;
  color: var(--text-muted);
}

.bubble-who {
  font-weight: 500;
  color: var(--text-secondary);
}

.bubble-time {
  font-family: var(--font-mono);
}

.bubble-body {
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
}

.composer {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.quick {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.quick-chip {
  height: 24px;
  padding-inline: 0.5rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: transparent;
  font-size: 0.625rem;
  color: var(--text-muted);
  cursor: pointer;
}

.quick-chip:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.compose-hint {
  font-size: 0.625rem;
  color: var(--text-muted);
}
</style>
