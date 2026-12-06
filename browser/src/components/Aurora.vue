<script setup>
defineProps({
  intensity: { type: Number, default: 1 },
  blur: { type: Number, default: 70 }
});
</script>

<template>
  <div class="aurora" aria-hidden="true" :style="{ '--aurora-strength': intensity, '--aurora-blur': blur + 'px' }">
    <span class="blob blob-a"></span>
    <span class="blob blob-b"></span>
    <span class="blob blob-c"></span>
    <span class="grain"></span>
  </div>
</template>


<style scoped>
.aurora {
  position: absolute;
  inset: -20%;
  overflow: hidden;
  pointer-events: none;
  filter: blur(var(--aurora-blur));
  opacity: var(--aurora-strength);
}
.blob {
  position: absolute;
  display: block;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 50%, var(--aurora-a), transparent 68%);
  animation: drift 26s ease-in-out infinite alternate;
}
.blob-a { width: 62%; height: 54%; left: 2%; top: 6%; }
.blob-b {
  width: 54%; height: 48%; right: 4%; top: 0;
  background: radial-gradient(circle at 50% 50%, var(--aurora-b), transparent 66%);
  animation-duration: 32s;
  animation-delay: -8s;
}
.blob-c {
  width: 70%; height: 46%; left: 16%; bottom: 0;
  background: radial-gradient(circle at 50% 50%, var(--aurora-c), transparent 70%);
  animation-duration: 38s;
  animation-delay: -16s;
}
@keyframes drift {
  0% { transform: translate3d(-4%, -2%, 0) scale(1); }
  50% { transform: translate3d(6%, 4%, 0) scale(1.12); }
  100% { transform: translate3d(-2%, 6%, 0) scale(0.96); }
}
.grain {
  position: absolute;
  inset: 0;
  background-image: var(--noise-url, none);
  opacity: 0.4;
}
</style>
