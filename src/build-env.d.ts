/// <reference types="vite/client" />

declare const __BUILD_TIME__: string;
declare const __BUILD_COMMIT__: string;
declare const __BUILD_VERSION__: string;
declare const __BUILD_NAME__: string;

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
