import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { normalizePath, VUE_ROUTES } from './home/lib/routes';
import './index.css';

// Rute publik dimiliki shell Vue; hentikan navigasi klien React agar dokumen
// dimuat ulang dan shell yang tepat mengambil alih #root.
document.addEventListener(
  'click',
  (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    const target = event.target;
    const anchor = target instanceof Element ? target.closest('a[href]') : null;
    if (!(anchor instanceof HTMLAnchorElement) || (anchor.target && anchor.target !== '_self')) return;
    if (anchor.hasAttribute('download')) return;
    const url = new URL(anchor.href, window.location.href);
    if (url.origin !== window.location.origin || !VUE_ROUTES.has(normalizePath(url.pathname))) return;
    event.preventDefault();
    event.stopPropagation();
    window.location.assign(url.href);
  },
  true,
);

createRoot(document.getElementById('root')!).render(<App />);
