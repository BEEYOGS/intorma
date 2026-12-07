/// <reference types="vite/client" />

declare const __BUILD_TIME__: string;
declare const __BUILD_COMMIT__: string;
declare const __BUILD_VERSION__: string;
declare const __BUILD_NAME__: string;

// SFC Vue 3 dipakai oleh beranda (src/home). Bentuk declaration ini cukup
// untuk tsc; vue-tsc dipakai bila pemeriksaan penuh atas .vue diperlukan.
declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>;
  export default component;
}

declare module 'virtual:build-info' {
  const info: {
    name: string;
    version: string;
    commit: string;
    branch: string;
    builtAt: string;
    mode: string;
    node: string;
  };
  export default info;
}
