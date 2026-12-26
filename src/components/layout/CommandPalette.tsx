import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search } from '../ui/d2-icons';
import { useApp } from '../../lib/router';
import { filterCommands, nextCommandIndex, type CommandEntry } from '../../lib/command';
import { ADMIN_NAV } from './admin-nav';
import { canAccessNavKey, getEffectiveWorkspaceRole } from '../../lib/workspace-session';

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { navigate, theme, toggleTheme } = useApp();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const deferredQuery = useDeferredValue(query);

  const commands = useMemo<CommandEntry[]>(() => {
    const workspaceRole = getEffectiveWorkspaceRole();
    const navCommands: CommandEntry[] = ADMIN_NAV.filter((item) => canAccessNavKey(workspaceRole, item.key)).map((item) => ({
      id: `nav-${item.key}`,
      label: item.label,
      group: item.group,
      href: item.href,
      keywords: item.keywords,
    }));
    return [
      ...navCommands,
      {
        id: 'action-theme',
        label: theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap',
        group: 'Aksi',
        action: 'toggle-theme',
        keywords: ['tema', 'theme', 'mode', 'gelap', 'terang'],
      },
      {
        id: 'action-store',
        label: 'Lihat toko',
        group: 'Aksi',
        href: '/',
        keywords: ['beranda', 'store', 'home'],
      },
    ];
  }, [theme]);

  const results = useMemo(
    () => filterCommands(commands, deferredQuery, 20),
    [commands, deferredQuery],
  );

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    inputRef.current?.focus();
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [deferredQuery]);

  if (!open) return null;

  const run = (entry: CommandEntry | undefined) => {
    if (!entry) return;
    onClose();
    if (entry.action === 'toggle-theme') {
      toggleTheme();
      return;
    }
    if (entry.href) navigate(entry.href);
  };

  const handleInputKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((current) => nextCommandIndex(current, 1, results.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((current) => nextCommandIndex(current, -1, results.length));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActive(Math.max(0, results.length - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(results[active]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onCloseRef.current();
    } else if (event.key === 'Tab') {
      // Fokus tetap di input agar dialog tidak bocor ke halaman di belakang.
      event.preventDefault();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[110]">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pencarian perintah admin"
        className="cmdk-panel relative mx-auto mt-[max(1rem,env(safe-area-inset-top))] sm:mt-[10vh] w-[calc(100%-24px)] max-w-lg overflow-hidden rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.1] bg-[var(--bg)] dark:bg-[#0a0a0d] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-3.5 transition-colors focus-within:border-[var(--accent)]">
          <Search aria-hidden="true" className="size-4 shrink-0 text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            autoFocus
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="admin-command-list"
            aria-activedescendant={results[active] ? `admin-command-${results[active].id}` : undefined}
            aria-autocomplete="list"
            placeholder="Cari halaman, alat, atau aksi..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleInputKey}
            className="h-11 w-full border-0 bg-transparent text-base sm:text-sm text-[var(--text-primary)] shadow-none outline-none focus:outline-none focus-visible:outline-none! focus-visible:shadow-none! focus-visible:border-transparent! placeholder:text-[var(--text-muted)]"
          />
          <kbd className="hidden shrink-0 rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] sm:block">
            esc
          </kbd>
        </div>

        <ul id="admin-command-list" role="listbox" aria-label="Perintah" className="max-h-[52vh] overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <li className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
              Tidak ada perintah yang cocok dengan “{query}”.
            </li>
          ) : (
            results.map((entry, index) => {
              const selected = index === active;
              return (
                <li key={entry.id} role="option" aria-selected={selected} id={`admin-command-${entry.id}`}>
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => run(entry)}
                    className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-md rounded-bl-none px-2.5 py-2 text-left text-sm transition-colors ${
                      selected
                        ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <span className="truncate">{entry.label}</span>
                    <span className="shrink-0 font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                      {entry.group}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-3.5 py-2 text-[11px] text-[var(--text-muted)]">
          <span>↑↓ pilih · ↵ buka</span>
          <span className="font-mono">in.torma console</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
