<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({
  speed: { type: Number, default: 6 }
});

const root = ref(null);
let observer = null;
let raf = 0;
let angle = 0;
let running = false;

const style = computed(() => ({ '--spin': props.speed + 's' }));

function tick() {
  angle = (angle + 0.12) % 360;
  if (root.value) root.value.style.setProperty('--angle', angle.toFixed(1) + 'deg');
  raf = requestAnimationFrame(tick);
}

function start() {
  if (running) return;
  running = true;
  raf = requestAnimationFrame(tick);
}

function stop() {
  running = false;
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}

onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) start();
    else stop();
  });
  if (root.value) observer.observe(root.value);
});

onBeforeUnmount(() => {
  stop();
  observer?.disconnect();
});
</script>

<template>
  <span ref="root" class="gradient-text" :style="style"><slot /></span>
</template>


<style scoped>
.gradient-text {
  --angle: 0deg;
  background-image: linear-gradient(
    var(--angle),
    var(--text-a) 0%,
    var(--text-b) 32%,
    var(--text-a) 58%,
    var(--text-c) 82%,
    var(--text-a) 100%
  );
  background-size: 100% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  -webkit-text-fill-color: transparent;
}
</style>
