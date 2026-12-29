import { useEffect, useState } from 'react';
import { ArrowUp } from './d2-icons';

export function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);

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
      className="no-print comfort-target fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] z-30 inline-flex size-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg)]/95 text-[var(--text-primary)] shadow-[var(--v2-elevation-raised)] backdrop-blur-md transition-all hover:border-[var(--accent)] hover:text-[var(--accent-on-soft)] active:scale-95 md:bottom-6 md:right-6 cursor-pointer"
    >
      <ArrowUp aria-hidden="true" className="size-4" />
    </button>
  );
}
