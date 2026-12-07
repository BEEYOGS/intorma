<script setup lang="ts">
/** Sakelar on/off berbentuk pil; dipakai untuk pembayaran, push, dan preferensi. */
const props = withDefaults(defineProps<{ id?: string; label?: string; disabled?: boolean }>(), {});
const model = defineModel<boolean>({ default: false });
</script>

<template>
  <button
    :id="id"
    type="button"
    role="switch"
    :aria-checked="model"
    :aria-label="label || undefined"
    :disabled="disabled"
    class="switch"
    :class="{ on: model }"
    @click="model = !model"
  >
    <span class="switch-knob" />
  </button>
</template>

<style scoped>
.switch {
  position: relative;
  width: 38px;
  height: 22px;
  flex-shrink: 0;
  border-radius: 9999px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  cursor: pointer;
  transition:
    background-color 180ms ease,
    border-color 180ms ease;
}

.switch.on {
  background: var(--text-primary);
  border-color: var(--text-primary);
}

.switch:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.switch-knob {
  position: absolute;
  top: 50%;
  left: 3px;
  width: 14px;
  height: 14px;
  border-radius: 9999px;
  background: var(--text-muted);
  transform: translateY(-50%);
  transition:
    left 200ms var(--motion-ease),
    background-color 180ms ease;
}

.switch.on .switch-knob {
  left: 19px;
  background: var(--bg);
}
</style>
