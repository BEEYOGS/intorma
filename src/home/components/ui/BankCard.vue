<script setup lang="ts">
import { computed, ref } from 'vue';
import BrandMark from './BrandMark.vue';
import { usePreferences } from '../../lib/preferences';

const props = withDefaults(
  defineProps<{
    bankName: string;
    bankAccount: string;
    bankHolder: string;
    note?: string;
  }>(),
  { note: '' },
);

const { reducedMotion } = usePreferences();
const flipped = ref(false);
const copied = ref(false);
const stage = ref<HTMLElement | null>(null);
const sheen = ref<HTMLElement | null>(null);
let copyTimer: ReturnType<typeof setTimeout> | undefined;

const BANK_LOGOS: Array<{ keys: string[]; src: string; alt: string }> = [
  { keys: ['bca', 'bankcentralasia'], src: '/logos/bca.svg', alt: 'Logo BCA' },
  { keys: ['bni', 'banknegaraindonesia'], src: '/logos/bni.svg', alt: 'Logo BNI' },
  { keys: ['bri', 'bankrakyatindonesia'], src: '/logos/bri.svg', alt: 'Logo BRI' },
  { keys: ['permata', 'permatabank'], src: '/logos/permata.svg', alt: 'Logo PermataBank' },
];

const bankLogo = computed(() => {
  const key = props.bankName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return BANK_LOGOS.find((item) => item.keys.some((part) => key.includes(part))) ?? null;
});

function onPointerMove(event: PointerEvent) {
  if (reducedMotion.value || event.pointerType !== 'mouse' || !stage.value) return;
  const rect = stage.value.getBoundingClientRect();
  const px = (event.clientX - rect.left) / rect.width;
  const py = (event.clientY - rect.top) / rect.height;
  stage.value.style.setProperty('--rx', `${(0.5 - py) * 10}deg`);
  stage.value.style.setProperty('--ry', `${(px - 0.5) * 12}deg`);
  if (sheen.value) {
    sheen.value.style.opacity = '1';
    sheen.value.style.background = `radial-gradient(220px circle at ${px * 100}% ${py * 100}%, rgba(255, 236, 170, 0.2), transparent 65%)`;
  }
}

function resetTilt() {
  if (!stage.value) return;
  stage.value.style.removeProperty('--rx');
  stage.value.style.removeProperty('--ry');
  if (sheen.value) sheen.value.style.opacity = '0';
}

async function copyAccount() {
  try {
    await navigator.clipboard.writeText(props.bankAccount);
    copied.value = true;
    window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => { copied.value = false; }, 2200);
  } catch {
    copied.value = false;
  }
}
</script>

<template>
  <div class="bank-wrap" @pointermove="onPointerMove" @pointerleave="resetTilt">
    <div ref="stage" class="bank-stage" :class="{ 'is-flipped': flipped }">
      <div class="bank-face bank-front" :aria-hidden="flipped" :inert="flipped">
        <span class="bank-sheen" ref="sheen" aria-hidden="true"></span>
        <svg class="bank-lines" viewBox="0 0 460 250" fill="none" aria-hidden="true">
          <circle cx="395" cy="48" r="88" stroke="rgba(243,209,108,0.2)" stroke-width="0.85" />
          <circle cx="395" cy="48" r="142" stroke="rgba(212,175,55,0.12)" stroke-width="0.75" stroke-dasharray="3 5" />
          <path d="M-10 198 C 95 154, 195 232, 305 170 C 375 130, 422 142, 470 118" stroke="rgba(243,209,108,0.55)" stroke-width="1.1" />
        </svg>
        <div class="bank-top">
          <BrandMark :size="17" variant="on-dark" />
          <span class="bank-label">Rekening studio</span>
        </div>
        <div class="bank-middle">
          <div class="bank-chip" aria-hidden="true">
            <span></span><span></span><span></span><span></span>
          </div>
          <img v-if="bankLogo" :src="bankLogo.src" :alt="bankLogo.alt" class="bank-logo" />
          <span v-else class="bank-name">{{ bankName }}</span>
        </div>
        <div class="bank-account">
          <p class="bank-account-label">Nomor rekening</p>
          <p class="bank-account-number">{{ bankAccount }}</p>
          <p class="bank-holder">a.n. {{ bankHolder }}</p>
        </div>
        <div class="bank-bottom">
          <span>{{ bankName }} · {{ bankHolder }}</span>
          <div class="bank-actions">
            <button type="button" class="bank-copy" @click="copyAccount">
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="5" y="5" width="8" height="9" rx="1.5" stroke="currentColor" stroke-width="1.2" />
                <path d="M3.5 11H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v.5" stroke="currentColor" stroke-width="1.2" />
              </svg>
              <span>{{ copied ? 'Disalin' : 'Salin' }}</span>
            </button>
            <button type="button" class="bank-flip" :aria-pressed="flipped" @click="flipped = !flipped">
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M3 6a5 5 0 0 1 9-2M13 10a5 5 0 0 1-9 2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
                <path d="M12 2v4H8M4 14v-4h4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span>{{ flipped ? 'Depan' : 'Balik' }}</span>
            </button>
          </div>
        </div>
        <p class="sr-only" aria-live="polite">{{ copied ? 'Nomor rekening disalin' : '' }}</p>
      </div>
      <div class="bank-face bank-back" :aria-hidden="!flipped" :inert="!flipped">
        <BrandMark :size="16" variant="on-dark" />
        <p class="bank-back-label">Konfirmasi pembayaran</p>
        <p class="bank-back-note">{{ note }}</p>
        <div class="bank-back-actions">
          <a href="/lacak" class="bank-confirm">Lacak / konfirmasi</a>
          <button type="button" class="bank-flip" @click="flipped = false">Kembali</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bank-wrap {
  position: relative;
  width: 100%;
  perspective: 1400px;
}
.bank-stage {
  position: relative;
  width: 100%;
  min-height: 244px;
  transform: rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg));
  transform-style: preserve-3d;
  transition: transform 420ms cubic-bezier(0.16, 1, 0.3, 1);
}
.bank-stage.is-flipped { transform: rotateX(var(--rx, 0deg)) rotateY(calc(180deg + var(--ry, 0deg))); }
.bank-face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(212, 175, 55, 0.45);
  border-radius: 14px;
  background: linear-gradient(135deg, #14110a 0%, #0b0a08 48%, #060606 100%);
  box-shadow: 0 24px 56px -18px rgba(0, 0, 0, 0.85);
  color: #f5f0e2;
  padding: 20px;
  backface-visibility: hidden;
}
.bank-front::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(243, 209, 108, 0.75), transparent);
}
.bank-back { transform: rotateY(180deg); justify-content: space-between; }
.bank-sheen {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity 200ms ease;
  pointer-events: none;
}
.bank-lines { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0.55; pointer-events: none; }
.bank-top, .bank-middle, .bank-account, .bank-bottom, .bank-back > * { position: relative; z-index: 1; }
.bank-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.bank-label { font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.16em; text-transform: uppercase; color: rgba(245, 240, 226, 0.55); }
.bank-middle { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 26px; }
.bank-chip {
  display: grid;
  grid-template-columns: repeat(2, 9px);
  gap: 2px;
  padding: 6px;
  border: 1px solid rgba(212, 175, 55, 0.45);
  border-radius: 4px;
  background: linear-gradient(135deg, #d4af37, #f3d16c);
}
.bank-chip span { height: 8px; border-radius: 1px; background: rgba(34, 28, 12, 0.35); }
.bank-logo { height: 22px; width: auto; filter: brightness(0) invert(1); opacity: 0.9; }
.bank-name { font-family: var(--font-display); font-size: 17px; font-weight: 600; letter-spacing: -0.02em; }
.bank-account { margin-top: 18px; }
.bank-account-label { margin: 0; font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.14em; text-transform: uppercase; color: rgba(245, 240, 226, 0.45); }
.bank-account-number { margin: 4px 0 0; font-family: var(--font-mono); font-size: clamp(20px, 4vw, 25px); letter-spacing: 0.08em; color: #fce8a6; }
.bank-holder { margin: 4px 0 0; font-family: var(--font-mono); font-size: 10px; color: rgba(245, 240, 226, 0.6); }
.bank-bottom { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; margin-top: auto; padding-top: 18px; font-family: var(--font-mono); font-size: 9px; color: rgba(245, 240, 226, 0.4); }
.bank-actions, .bank-back-actions { display: flex; align-items: center; gap: 6px; }
.bank-copy, .bank-flip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid rgba(212, 175, 55, 0.4);
  border-radius: var(--radius-sm);
  padding: 5px 8px;
  background: rgba(212, 175, 55, 0.12);
  color: #fce8a6;
  font-family: var(--font-mono);
  font-size: 9px;
  cursor: pointer;
}
.bank-copy svg, .bank-flip svg { width: 12px; height: 12px; }
.bank-copy:hover, .bank-flip:hover { background: rgba(212, 175, 55, 0.22); }
.bank-back-label { margin: 20px 0 0; font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.14em; text-transform: uppercase; color: rgba(245, 240, 226, 0.5); }
.bank-back-note { margin: 8px 0 0; max-width: 28ch; font-size: 12px; line-height: 1.55; color: rgba(245, 240, 226, 0.8); }
.bank-confirm { color: #fce8a6; font-family: var(--font-mono); font-size: 10px; text-decoration: underline; text-underline-offset: 3px; }
@media (max-width: 420px) {
  .bank-face { padding: 16px; }
  .bank-label, .bank-bottom > span { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .bank-stage { transition: none; }
}
</style>
