<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({
  spacing: { type: Number, default: 26 },
  radius: { type: Number, default: 150 },
  dotSize: { type: Number, default: 1.4 }
});

const host = ref(null);
const canvas = ref(null);
let ctx = null;
let frame = 0;
let raf = 0;
let width = 0;
let height = 0;
let dpr = 1;
let observer = null;
const pointer = { x: -9999, y: -9999, active: false };

function draw() {
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  const color = getComputedStyle(document.documentElement).getPropertyValue('--dot-color').trim() || '#6a6a72';
  const glow = getComputedStyle(document.documentElement).getPropertyValue('--dot-glow').trim() || '#f4f4f5';
  const step = props.spacing;
  for (let y = step / 2; y < height; y += step) {
    for (let x = step / 2; x < width; x += step) {
      let alpha = 0.5;
      let size = props.dotSize;
      if (pointer.active) {
        const dx = x - pointer.x;
        const dy = y - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist < props.radius) {
          const t = 1 - dist / props.radius;
          alpha = 0.5 + t * 0.5;
          size = props.dotSize + t * 1.6;
          ctx.fillStyle = glow;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(x, y, size, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
      }
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function loop() {
  draw();
  frame += 1;
  if (pointer.active && frame % 2 === 0) raf = requestAnimationFrame(loop);
  else raf = 0;
}

function schedule() {
  if (raf) return;
  raf = requestAnimationFrame(loop);
}

function resize() {
  const element = host.value;
  const surface = canvas.value;
  if (!element || !surface) return;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  width = element.clientWidth;
  height = element.clientHeight;
  surface.width = Math.floor(width * dpr);
  surface.height = Math.floor(height * dpr);
  ctx = surface.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

function onMove(event) {
  const element = host.value;
  if (!element) return;
  const rect = element.getBoundingClientRect();
  pointer.x = event.clientX - rect.left;
  pointer.y = event.clientY - rect.top;
  pointer.active = true;
  schedule();
}

function onLeave() {
  pointer.active = false;
  pointer.x = -9999;
  pointer.y = -9999;
  schedule();
}

onMounted(() => {
  resize();
  observer = new ResizeObserver(resize);
  if (host.value) observer.observe(host.value);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerleave', onLeave);
  window.addEventListener('blur', onLeave);
});

onBeforeUnmount(() => {
  if (raf) cancelAnimationFrame(raf);
  observer?.disconnect();
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerleave', onLeave);
  window.removeEventListener('blur', onLeave);
});
</script>

<template>
  <div ref="host" class="dot-grid" aria-hidden="true">
    <canvas ref="canvas"></canvas>
  </div>
</template>


<style scoped>
.dot-grid { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.dot-grid canvas { width: 100%; height: 100%; display: block; }
</style>
