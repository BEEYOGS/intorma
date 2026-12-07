import { onBeforeUnmount, ref } from 'vue';

export const THEME_STORAGE_KEY = 'intorma-theme';
export const COMFORT_STORAGE_KEY = 'intorma-comfort';

const isDark = ref(false);
const isComfort = ref(false);
const reducedMotion = ref(false);

let observer: MutationObserver | null = null;
let motionQuery: MediaQueryList | null = null;
let subscribers = 0;

function syncFromDom(): void {
  const root = document.documentElement;
  isDark.value = root.classList.contains('dark');
  isComfort.value = root.getAttribute('data-comfort') === '1';
  reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function stopSync(): void {
  observer?.disconnect();
  observer = null;
  motionQuery?.removeEventListener('change', syncFromDom);
  motionQuery = null;
}

/** Preferensi tampilan global (tema, teks besar, gerak) yang dibagi seluruh halaman Vue. */
export function usePreferences() {
  syncFromDom();

  if (subscribers === 0) {
    observer = new MutationObserver(syncFromDom);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-comfort'],
    });
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    motionQuery.addEventListener('change', syncFromDom);
  }
  subscribers += 1;

  onBeforeUnmount(() => {
    subscribers = Math.max(0, subscribers - 1);
    if (subscribers === 0) stopSync();
  });

  return { isDark, isComfort, reducedMotion };
}

export function toggleTheme(): void {
  const next = isDark.value ? 'light' : 'dark';
  document.documentElement.classList.toggle('dark', next === 'dark');
  isDark.value = next === 'dark';
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {}
}

export function toggleComfort(): void {
  const next = !isComfort.value;
  if (next) {
    document.documentElement.setAttribute('data-comfort', '1');
  } else {
    document.documentElement.removeAttribute('data-comfort');
  }
  isComfort.value = next;
  try {
    window.localStorage.setItem(COMFORT_STORAGE_KEY, next ? '1' : '0');
  } catch {}
}
