import { useEffect, useState } from 'react';
import { ArrowUp } from './d2-icons';
import { useApp } from '../../lib/router';

export function ScrollToTopButton() {
  const { location } = useApp();
  const [visible, setVisible] = useState(false);
  const path = location.pathname || '/';
  const hasStickyBar =
    path === '/order' ||
    path.startsWith('/order/') ||
    path === '/kalkulator';

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 420);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label="Kembali ke atas"
      title="Kembali ke atas"
      className={`no-print comfort-target fixed right-3 z-30 inline-flex size-9 cursor-pointer items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)]/95 text-[var(--v2-text-muted)] shadow-[var(--v2-elevation-raised)] backdrop-blur-md transition-colors before:absolute before:-inset-1 before:content-[''] hover:bg-[var(--v2-bg-layer-03)] hover:text-[var(--v2-text-base)] md:bottom-4 md:right-4 ${
        hasStickyBar
          ? 'bottom-[calc(9.5rem+env(safe-area-inset-bottom,0px))]'
          : 'bottom-[calc(5rem+env(safe-area-inset-bottom,0px))]'
      }`}
    >
      <ArrowUp aria-hidden="true" className="size-4" />
    </button>
  );
}
