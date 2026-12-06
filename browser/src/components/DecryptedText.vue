<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({
  text: { type: String, required: true },
  speed: { type: Number, default: 34 },
  animate: { type: Boolean, default: true },
  reveal: { type: String, default: 'center' }
});

const CHARS = 'ABCDEFGHIJKLMNOPQRTSUVWXYZ0123456789#/\\<>[]{}*+=';
const display = ref(props.text);
const done = ref(false);
let timer = null;
let raf = 0;
let observer = null;

function scramble() {
  clearInterval(timer);
  done.value = false;
  const target = props.text;
  const total = target.length;
  const startAt = performance.now();
  const revealAt = (index) => {
    if (props.reveal === 'start') return index * 18;
    if (props.reveal === 'end') return (total - index) * 18;
    return Math.abs(index - total / 2) * 33;
  };
  timer = setInterval(() => {
    const elapsed = performance.now() - startAt;
    let out = '';
    let settled = 0;
    for (let i = 0; i < total; i++) {
      const char = target[i];
      if (char === ' ') { out += ' '; settled += 1; continue; }
      if (elapsed > revealAt(i) + 260) { out += char; settled += 1; }
      else out += CHARS[Math.floor(Math.random() * CHARS.length)];
    }
    display.value = out;
    if (settled >= total) {
      clearInterval(timer);
      timer = null;
      display.value = target;
      done.value = true;
    }
  }, props.speed);
}

function calm() {
  return document.documentElement.dataset.motion === 'calm' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function start() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(scramble);
}

onMounted(() => {
  if (!props.animate || calm()) {
    display.value = props.text;
    return;
  }
  observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) start();
  }, { threshold: 0.4 });
  const host = document.getElementById('decrypt-target');
  if (host) observer.observe(host);
  else start();
});

watch(() => props.text, () => {
  if (props.animate && !calm()) start();
  else display.value = props.text;
});

onBeforeUnmount(() => {
  clearInterval(timer);
  cancelAnimationFrame(raf);
  observer?.disconnect();
});

defineExpose({ replay: start });
</script>

<template>
  <span id="decrypt-target" class="decrypted-text" :class="{ 'is-done': done }" aria-label="text">
    <span aria-hidden="true">{{ display }}</span>
  </span>
</template>


<style scoped>
.decrypted-text { display: inline-block; white-space: pre; }
.decrypted-text span { font-variant-ligatures: none; }
</style>
