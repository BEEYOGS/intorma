<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { shell, settings, activeTab } from '../lib/store.js';
import { hostOf, initialOf, shortTime, toURL } from '../lib/util.js';
import BitsIcon from './BitsIcon.vue';
import Favicon from './Favicon.vue';
import DotGrid from './vuebits/DotGrid.vue';
import Aurora from './vuebits/Aurora.vue';
import GradientText from './vuebits/GradientText.vue';
import DecryptedText from './vuebits/DecryptedText.vue';
import CountUp from './vuebits/CountUp.vue';
import SpotlightCard from './vuebits/SpotlightCard.vue';
import Magnet from './vuebits/Magnet.vue';
import Noise from './vuebits/Noise.vue';

const emit = defineEmits(['navigate', 'panel']);

const query = ref('');
const searchInput = ref(null);
const now = ref(new Date());
let timer = null;

const history = computed(() => settings.history.slice(0, 5));
const shortcuts = computed(() => settings.shortcuts.slice(0, 8));
const greeting = computed(() => {
  const hour = now.value.getHours();
  if (hour < 5) return 'Masih terjaga?';
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 19) return 'Selamat sore';
  return 'Selamat malam';
});
const clock = computed(() => {
  const hours = String(now.value.getHours()).padStart(2, '0');
  const minutes = String(now.value.getMinutes()).padStart(2, '0');
  return hours + ':' + minutes;
});
const dateLabel = computed(() => new Intl.DateTimeFormat('id-ID', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
}).format(now.value));
const version = computed(() => shell.info?.version || '0.2.0');

const calm = computed(() => settings.motion === 'calm');
const isLight = computed(() => settings.theme === 'light');
const auroraStops = computed(() => (isLight.value
  ? ['#b9b9b2', '#a6a69e', '#d2d2cb', '#c2c2ba']
  : ['#151518', '#34343c', '#5c5c68', '#1d1d22']));
const gradientColors = computed(() => (isLight.value
  ? ['#121214', '#82828a', '#121214']
  : ['#f6f6f7', '#87878f', '#f6f6f7']));
const cardStyle = computed(() => ({
  '--spotlight-card-surface': isLight.value ? 'rgba(250, 250, 249, 0.86)' : 'rgba(13, 13, 15, 0.84)',
  '--spotlight-card-border': 'var(--line)',
  '--spotlight-card-shadow': 'none',
  backdropFilter: 'blur(20px)',
  WebkitBackdropFilter: 'blur(20px)'
}));
const dotBase = computed(() => (isLight.value ? '#9a9a92' : '#4c4c56'));

function go(value) {
  const url = toURL(value, settings.engine);
  if (url) emit('navigate', url);
}

function submitSearch() {
  if (!query.value.trim()) return;
  go(query.value);
  query.value = '';
}

function openPanel(name) {
  emit('panel', name);
}

function focusSearch() {
  searchInput.value?.focus();
  searchInput.value?.select();
}

function tick() {
  now.value = new Date();
}

onMounted(() => {
  timer = setInterval(tick, 20000);
  setTimeout(focusSearch, 120);
});

onBeforeUnmount(() => clearInterval(timer));

defineExpose({ focusSearch });
</script>

<template>
  <section class="start" aria-label="Halaman baru">
    <div class="start-bg" aria-hidden="true">
      <Aurora
        :color-stops="auroraStops"
        :amplitude="1.05"
        :blend="0.55"
        :speed="0.4"
        :height="0.55"
        :glow="0.5"
        :brightness="1"
        :layers="2"
        :opacity="isLight ? 0.5 : 0.6"
        :light-mode="isLight"
        :mouse-interaction="!calm"
        :paused="calm"
        :dpr="1.5"
        style="position: absolute; inset: 0"
      />
      <DotGrid
        :dot-size="2"
        :gap="28"
        :base-color="dotBase"
        :active-color="isLight ? '#121214' : '#ffffff'"
        :proximity="200"
        :strength="0.9"
        :glow="0.35"
        :opacity="0.9"
        :shape="'circle'"
        :fade="0.16"
        :shock-strength="4"
        :shock-radius="260"
        :intro="!calm"
        :mouse-interaction="!calm"
        :click-shock="!calm"
        :paused="calm"
        :dpr="1.5"
        style="position: absolute; inset: 0"
      />
      <Noise
        :opacity="isLight ? 0.04 : 0.05"
        :size="1.1"
        :fps="0"
        :dust="0"
        :scratches="0"
        :blend-mode="'overlay'"
        style="position: absolute; inset: 0"
      />
    </div>

    <div class="start-scroll">
      <div class="start-inner">
        <header class="hero">
          <div class="hero-copy">
            <p class="eyebrow"><span class="eyebrow-dot"></span> {{ greeting }} · int.browser</p>
            <h1>
              <span class="hero-line">Satu jendela</span>
              <span class="hero-line">untuk <GradientText
                :colors="gradientColors"
                variant="linear"
                direction="horizontal"
                :animation-speed="7"
                :glow="0"
                :follow-pointer="!calm"
                :paused="calm"
              >semua web.</GradientText></span>
            </h1>
            <p class="hero-sub">
              <DecryptedText
                text="Cepat, tenang, dan sepenuhnya lokal."
                :speed="28"
                :max-iterations="10"
                reveal-direction="center"
                animate-on="view"
                effect="scramble"
              />
            </p>
          </div>
          <div class="clock-card">
            <div class="clock-head"><span>waktu lokal</span><span class="live"><i></i>live</span></div>
            <time>{{ clock }}</time>
            <p>{{ dateLabel }}</p>
          </div>
        </header>

        <form class="search" role="search" @submit.prevent="submitSearch">
          <span class="search-icon"><BitsIcon name="search" :size="18" /></span>
          <input
            ref="searchInput"
            v-model="query"
            type="text"
            placeholder="Cari di web, atau tempel alamat..."
            spellcheck="false"
            aria-label="Cari di web"
          >
          <span class="search-hint"><kbd>Ctrl</kbd><kbd>K</kbd></span>
          <Magnet
            :magnet-strength="6"
            :max-offset="4"
            :padding="90"
            :scale="1.03"
            :tilt="0"
            :disabled="calm"
            style="display: inline-flex"
          >
            <button type="submit" class="search-go">
              <span>Jelajahi</span>
              <BitsIcon name="arrowUp" :size="13" />
            </button>
          </Magnet>
        </form>

        <div class="start-grid">
          <SpotlightCard
            class="shortcuts-card"
            :theme="isLight ? 'light' : 'dark'"
            :style="cardStyle"
            :intensity="calm ? 0 : 0.2"
            :spotlight-size="300"
            :softness="0.72"
            :border-glow="calm ? 0 : 0.5"
            :proximity="90"
            :grain="0.05"
          >
            <div class="card-inner">
              <header class="card-head">
                <div>
                  <p class="eyebrow">pintasan</p>
                  <h2>Sering dikunjungi</h2>
                </div>
                <button class="text-btn" @click="openPanel('settings')">Kelola</button>
              </header>
              <div v-if="shortcuts.length" class="shortcuts">
                <button
                  v-for="(item, index) in shortcuts"
                  :key="item.url"
                  class="shortcut"
                  :style="{ '--delay': index * 35 + 'ms' }"
                  :title="item.name + ' — ' + hostOf(item.url)"
                  @click="go(item.url)"
                >
                  <span class="tile">{{ item.mark || initialOf(item.name) }}</span>
                  <span class="shortcut-meta"><b>{{ item.name }}</b><small>{{ hostOf(item.url) }}</small></span>
                </button>
              </div>
              <div v-else class="empty-inline">
                <span>Belum ada pintasan.</span>
                <button class="text-btn" @click="openPanel('settings')">Atur</button>
              </div>
            </div>
          </SpotlightCard>

          <SpotlightCard
            class="glance-card"
            :theme="isLight ? 'light' : 'dark'"
            :style="cardStyle"
            :intensity="calm ? 0 : 0.16"
            :spotlight-size="240"
            :softness="0.75"
            :border-glow="calm ? 0 : 0.45"
            :proximity="80"
            :grain="0.05"
          >
            <div class="card-inner">
              <header class="card-head">
                <div><p class="eyebrow">ringkasan</p><h2>Sekilas</h2></div>
                <span class="pulse-dot" aria-hidden="true"></span>
              </header>
              <div class="stats">
                <div><b><CountUp :to="shell.tabs.length" :duration="calm ? 0.001 : 1.1" mode="roll" trigger="view" :replay-on-hover="!calm" /></b><span>tab</span></div>
                <div><b><CountUp :to="settings.history.length" :duration="calm ? 0.001 : 1.1" mode="roll" trigger="view" :replay-on-hover="!calm" /></b><span>riwayat</span></div>
                <div><b><CountUp :to="settings.bookmarks.length" :duration="calm ? 0.001 : 1.1" mode="roll" trigger="view" :replay-on-hover="!calm" /></b><span>bookmark</span></div>
              </div>
              <div class="recent-block">
                <div class="recent-head">
                  <p class="mini-label">Terakhir dikunjungi</p>
                  <button class="text-btn" @click="openPanel('history')">Semua</button>
                </div>
                <div v-if="history.length" class="recent-list">
                  <button v-for="item in history" :key="item.url + item.ts" class="recent-item" :title="item.title" @click="go(item.url)">
                    <Favicon :src="item.favicon" :fallback="initialOf(item.title || hostOf(item.url))" :size="18" />
                    <span class="recent-title">{{ item.title }}</span>
                    <span class="recent-time">{{ shortTime(item.ts) }}</span>
                  </button>
                </div>
                <p v-else class="recent-empty">Belum ada riwayat. Halaman yang kamu buka akan muncul di sini.</p>
              </div>
              <div class="tip-card">
                <BitsIcon name="command" :size="16" />
                <p><b>Langsung ke alamat.</b> Tekan <kbd>Ctrl</kbd><kbd>K</kbd> dari halaman mana pun.</p>
              </div>
            </div>
          </SpotlightCard>
        </div>

        <footer class="start-foot">
          <span class="foot-left"><BitsIcon name="shield" :size="13" /> Data browser tidak dikirim ke mana-mana.</span>
          <span class="foot-right">int.browser <b>v{{ version }}</b></span>
        </footer>
      </div>
    </div>
  </section>
</template>


<style scoped>
.start {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--start-bg);
  z-index: 2;
}
.start-bg { position: absolute; inset: 0; overflow: hidden; }
.start-scroll { position: absolute; inset: 0; overflow-y: auto; overflow-x: hidden; scrollbar-width: none; }
.start-scroll::-webkit-scrollbar { display: none; }
.start-inner {
  position: relative;
  width: min(1060px, 100% - 88px);
  margin: 0 auto;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 42px 0 26px;
  z-index: 1;
}
.hero { display: flex; align-items: flex-end; justify-content: space-between; gap: 36px; }
.hero-copy { max-width: 640px; }
.eyebrow {
  margin: 0;
  font-family: var(--mono);
  font-size: 10.5px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--fg-mute);
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.eyebrow-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--fg); box-shadow: 0 0 0 3px var(--ring); }
.hero h1 {
  margin: 16px 0 14px;
  font-size: clamp(38px, 4.7vw, 62px);
  line-height: 0.98;
  letter-spacing: -0.045em;
  font-weight: 500;
  color: var(--fg);
}
.hero-line { display: block; }
.hero h1 :deep(.gradient-text) { font-weight: 500; }
.hero-sub {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--fg-dim);
}
.clock-card {
  min-width: 200px;
  padding: 16px 18px 14px;
  border-radius: var(--r-lg);
  border: 1px solid var(--line);
  background: var(--surface);
  backdrop-filter: blur(18px);
}
.clock-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--fg-mute);
}
.live { display: inline-flex; align-items: center; gap: 5px; }
.live i { width: 4px; height: 4px; border-radius: 50%; background: var(--fg); animation: blink 2.4s ease-in-out infinite; }
@keyframes blink { 0%, 100% { opacity: 0.25; } 50% { opacity: 1; } }
.clock-card time {
  display: block;
  margin: 10px 0 2px;
  font-family: var(--mono);
  font-size: 38px;
  line-height: 1;
  letter-spacing: -0.03em;
  color: var(--fg);
  font-variant-numeric: tabular-nums;
}
.clock-card p { margin: 0; font-size: 11.5px; color: var(--fg-mute); text-transform: capitalize; }
.search {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 58px;
  margin-top: 30px;
  padding: 0 8px 0 18px;
  border-radius: 14px;
  background: var(--field);
  border: 1px solid var(--line);
  backdrop-filter: blur(20px);
  transition: border-color 180ms ease, background 180ms ease, box-shadow 180ms ease;
}
.search:focus-within {
  border-color: var(--line-focus);
  background: var(--field-focus);
  box-shadow: 0 0 0 4px var(--ring), 0 24px 60px -30px rgba(0, 0, 0, 0.3);
}
.search-icon { color: var(--fg-mute); display: grid; place-items: center; }
.search input {
  flex: 1;
  min-width: 0;
  background: none;
  border: 0;
  outline: none;
  color: var(--fg);
  font-size: 14px;
  letter-spacing: -0.01em;
}
.search input::placeholder { color: var(--fg-mute); }
.search-hint { display: inline-flex; gap: 4px; opacity: 0.8; }
.search-hint kbd, .tip-card kbd {
  font-family: var(--mono);
  font-size: 10px;
  color: var(--fg-mute);
  padding: 3px 6px;
  border-radius: 5px;
  border: 1px solid var(--line);
  background: var(--surface-2);
}
.search-go {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 16px;
  border-radius: 10px;
  background: var(--invert-bg);
  color: var(--invert-fg);
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: -0.01em;
}
.search-go :deep(svg) { transform: rotate(90deg); }
.start-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(280px, 0.9fr);
  gap: 14px;
  margin-top: 28px;
}
.shortcuts-card, .glance-card { padding: 0; border-radius: var(--r-lg); }
.card-inner { padding: 18px 20px 16px; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.card-head h2 { margin: 6px 0 0; font-size: 14px; font-weight: 500; letter-spacing: -0.02em; color: var(--fg); }
.text-btn {
  font-size: 11.5px;
  color: var(--fg-mute);
  padding: 4px 6px;
  border-radius: 6px;
  transition: color 140ms ease, background 140ms ease;
}
.text-btn:hover { color: var(--fg); background: var(--hover); }
.shortcuts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 18px; }
.shortcut {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 12px 11px;
  border-radius: 11px;
  border: 1px solid transparent;
  background: transparent;
  text-align: left;
  transition: background 160ms ease, border-color 160ms ease, transform 160ms ease;
  animation: card-in 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: var(--delay, 0ms);
}
.shortcut:hover { background: var(--hover); border-color: var(--line); transform: translateY(-2px); }
@keyframes card-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.tile {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  font-family: var(--mono);
  font-size: 12px;
  letter-spacing: 0.02em;
  color: var(--tile-fg);
  background: var(--tile-bg);
  border: 1px solid var(--line-strong);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}
.shortcut-meta { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.shortcut-meta b { font-size: 12px; font-weight: 500; color: var(--fg-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.shortcut-meta small { font-family: var(--mono); font-size: 10.5px; color: var(--fg-mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.shortcut:hover .shortcut-meta b { color: var(--fg); }
.pulse-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--fg-mute); box-shadow: 0 0 0 3px var(--ring); }
.stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 18px; }
.stats div { display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border-radius: 9px; background: var(--surface-2); border: 1px solid var(--line); }
.stats b { font-family: var(--mono); font-size: 17px; font-weight: 500; letter-spacing: -0.03em; color: var(--fg); }
.stats span { font-size: 10.5px; color: var(--fg-mute); text-transform: uppercase; letter-spacing: 0.08em; }
.recent-block { margin-top: 16px; }
.recent-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.mini-label { margin: 0; font-family: var(--mono); font-size: 9.5px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--fg-mute); }
.recent-list { display: flex; flex-direction: column; gap: 2px; }
.recent-item {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 30px;
  padding: 0 6px;
  border-radius: 7px;
  text-align: left;
  transition: background 130ms ease;
}
.recent-item:hover { background: var(--hover); }
.recent-title { flex: 1; min-width: 0; font-size: 11.5px; color: var(--fg-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.recent-time { font-family: var(--mono); font-size: 9.5px; color: var(--fg-mute); flex: none; }
.recent-empty { margin: 0; font-size: 11.5px; line-height: 1.5; color: var(--fg-mute); }
.tip-card {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  color: var(--fg-mute);
}
.tip-card p { margin: 0; font-size: 10.5px; line-height: 1.45; }
.tip-card b { color: var(--fg-dim); font-weight: 500; }
.tip-card kbd { padding: 1px 4px; margin: 0 1px; font-size: 9px; }
.start-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 18px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
  color: var(--fg-mute);
  font-family: var(--mono);
  font-size: 9.5px;
  letter-spacing: 0.02em;
}
.foot-left { display: inline-flex; align-items: center; gap: 6px; }
.foot-right b { color: var(--fg-dim); font-weight: 500; }
.empty-inline { display: flex; align-items: center; gap: 10px; margin-top: 18px; color: var(--fg-mute); font-size: 12px; }
@media (max-height: 760px) {
  .start-inner { padding: 26px 0 18px; }
  .hero h1 { font-size: clamp(32px, 4vw, 48px); margin: 10px 0 10px; }
  .search { margin-top: 20px; height: 52px; }
  .start-grid { margin-top: 18px; }
  .clock-card time { font-size: 30px; }
  .tip-card { display: none; }
  .recent-item:nth-child(n + 4) { display: none; }
}
@media (max-width: 860px) {
  .start-grid { grid-template-columns: 1fr; }
  .clock-card { display: none; }
  .start-inner { width: calc(100% - 48px); }
}
</style>
