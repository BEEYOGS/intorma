/**
 * Preferensi tampilan yang bertahan di localStorage: tema gelap/terang,
 * mode nyaman baca, dan animasi dekoratif. Perubahan langsung dipantulkan ke
 * <html> supaya CSS bisa bereaksi tanpa memaksa render ulang.
 */
import { readonly, ref } from 'vue';

const THEME_KEY = 'intorma-theme';
const COMFORT_KEY = 'intorma-comfort';
const MOTION_KEY = 'intorma-motion';

function readFlag(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : raw === '1';
  } catch {
    return fallback;
  }
}

const theme = ref<'dark' | 'light'>(
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light',
);
const comfort = ref<boolean>(false);
const motion = ref<boolean>(true);

export const currentTheme = readonly(theme);
export const comfortMode = readonly(comfort);
export const motionEnabled = readonly(motion);

function applyTheme(next: 'dark' | 'light') {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', next === 'dark');
  const meta = document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', next === 'dark' ? '#000000' : '#ffffff');
}

function applyComfort(next: boolean) {
  if (typeof document === 'undefined') return;
  if (next) document.documentElement.setAttribute('data-comfort', '1');
  else document.documentElement.removeAttribute('data-comfort');
}

function applyMotion(next: boolean) {
  if (typeof document === 'undefined') return;
  if (next) document.documentElement.removeAttribute('data-reduce-motion');
  else document.documentElement.setAttribute('data-reduce-motion', '1');
}

export function initTheme(): void {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') theme.value = stored;
  } catch {
    // Pakai nilai yang sudah diterapkan <head>.
  }
  comfort.value = readFlag(COMFORT_KEY, false);
  motion.value = readFlag(MOTION_KEY, true);
  applyTheme(theme.value);
  applyComfort(comfort.value);
  applyMotion(motion.value);
}

export function toggleTheme(): void {
  theme.value = theme.value === 'dark' ? 'light' : 'dark';
  applyTheme(theme.value);
  try {
    window.localStorage.setItem(THEME_KEY, theme.value);
  } catch {
    // Abaikan storage yang diblokir.
  }
}

export function toggleComfort(): void {
  comfort.value = !comfort.value;
  applyComfort(comfort.value);
  try {
    window.localStorage.setItem(COMFORT_KEY, comfort.value ? '1' : '0');
  } catch {
    // Abaikan.
  }
}

export function toggleMotion(): void {
  motion.value = !motion.value;
  applyMotion(motion.value);
  try {
    window.localStorage.setItem(MOTION_KEY, motion.value ? '1' : '0');
  } catch {
    // Abaikan.
  }
}
