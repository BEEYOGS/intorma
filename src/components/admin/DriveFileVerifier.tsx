import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  FileSearch,
  Folder,
  Hash,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from '../ui/d2-icons';
import { api } from '../../lib/api';
import { useToast } from '../ui/Toast';
import type { DriveVerifyResult, Order } from '../../lib/types';

interface DriveFileVerifierProps {
  order: Order;
}

type VerifyState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; result: DriveVerifyResult };

function toneClasses(tone: 'ok' | 'warn' | 'bad'): string {
  if (tone === 'ok') {
    return 'border-[var(--v2-success-border)] bg-[var(--v2-success-fg)]/[0.07] text-[var(--v2-success-fg)]';
  }
  if (tone === 'warn') {
    return 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-fg)]/[0.07] text-[var(--v2-warning-fg)]';
  }
  return 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-fg)]/[0.07] text-[var(--v2-danger-fg)]';
}

function toneIcon(tone: 'ok' | 'warn' | 'bad'): React.ReactNode {
  if (tone === 'ok') return <CheckCircle2 className="size-3.5 shrink-0" />;
  if (tone === 'warn') return <AlertTriangle className="size-3.5 shrink-0" />;
  return <XCircle className="size-3.5 shrink-0" />;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
}

function shortId(id: string): string {
  if (!id) return '—';
  return id.length > 14 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
}

export function DriveFileVerifier({ order }: DriveFileVerifierProps) {
  const { showToast } = useToast();
  const [state, setState] = useState<VerifyState>({ kind: 'idle' });
  const [urlInput, setUrlInput] = useState('');

  const canVerify = Boolean(order.file_link || order.file_name);

  const runVerify = async (overrideUrl?: string) => {
    const url = (overrideUrl ?? urlInput).trim() || order.file_link || '';
    if (!url) {
      showToast('Pesanan belum memiliki tautan Drive untuk diverifikasi.', 'error');
      return;
    }
    setState({ kind: 'loading' });
    try {
      const res = await api.adminVerifyDriveFile({
        url,
        orderCode: order.code,
      });
      setState({ kind: 'ok', result: res });
      showToast(`Verifikasi selesai untuk ${res.file.name}.`, 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memverifikasi file.';
      setState({ kind: 'error', message });
    }
  };

  return (
    <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-4 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--v2-text-muted)]">
            Verifikasi File Drive
          </p>
          <p className="mt-0.5 text-sm font-medium text-[var(--v2-text-base)]">
            Cek metadata langsung di Google Drive
          </p>
        </div>
        {order.file_link ? (
          <a
            href={order.file_link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-[var(--v2-text-accent)] hover:underline"
          >
            Buka URL
          </a>
        ) : null}
      </div>

      <div className="space-y-2">
        <label
          htmlFor={`drive-verify-url-${order.code}`}
          className="font-mono text-[10px] uppercase tracking-wider text-[var(--v2-text-muted)]"
        >
          URL atau ID file
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={`drive-verify-url-${order.code}`}
            type="text"
            value={urlInput || order.file_link}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://drive.google.com/file/d/…/view"
            className="comfort-target w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 py-2 font-mono text-xs text-[var(--v2-text-base)] placeholder:font-sans placeholder:text-[var(--v2-text-muted)] focus:border-[var(--v2-border-focus)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)]"
          />
          <button
            type="button"
            onClick={() => runVerify()}
            disabled={!canVerify || state.kind === 'loading'}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[var(--v2-bg-button-contrast)] px-3.5 py-2 text-xs font-semibold text-[var(--v2-text-inverse)] transition-colors hover:bg-[var(--v2-bg-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer "
          >
            {state.kind === 'loading' ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <FileSearch className="size-3.5" />
            )}
            <span>Verifikasi Sekarang</span>
          </button>
        </div>
        {order.file_name && (
          <p className="font-mono text-[11px] text-[var(--v2-text-muted)]">
            Catatan nama pesanan: <span className="text-[var(--v2-text-base)]">{order.file_name}</span>
          </p>
        )}
      </div>

      {state.kind === 'error' && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-fg)]/[0.07] p-3 text-xs text-[var(--v2-danger-fg)]"
        >
          <XCircle className="size-3.5 shrink-0 mt-0.5" />
          <span>{state.message}</span>
        </div>
      )}

      {state.kind === 'ok' && (
        <div className="space-y-3">
          <div
            className={`flex items-start gap-2 rounded-md border p-3 text-xs ${
              state.result.checks.some((c) => c.tone === 'bad')
                ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-fg)]/[0.07] text-[var(--v2-danger-fg)]'
                : state.result.checks.every((c) => c.tone === 'ok')
                ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-fg)]/[0.07] text-[var(--v2-success-fg)]'
                : 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-fg)]/[0.07] text-[var(--v2-warning-fg)]'
            }`}
          >
            {state.result.checks.some((c) => c.tone === 'bad') ? (
              <XCircle className="size-3.5 shrink-0 mt-0.5" />
            ) : state.result.checks.every((c) => c.tone === 'ok') ? (
              <ShieldCheck className="size-3.5 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="size-3.5 shrink-0 mt-0.5" />
            )}
            <span>{state.result.summary}</span>
          </div>

          <dl className="space-y-1.5 font-mono text-[11px]">
            <div className="flex items-start gap-2">
              <Hash className="size-3 mt-1 shrink-0 text-[var(--v2-text-muted)]" />
              <div className="min-w-0 flex-1">
                <dt className="text-[var(--v2-text-muted)]">Nama file</dt>
                <dd className="truncate font-medium text-[var(--v2-text-base)]">{state.result.file.name}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Cloud className="size-3 mt-1 shrink-0 text-[var(--v2-text-muted)]" />
              <div className="min-w-0 flex-1">
                <dt className="text-[var(--v2-text-muted)]">Tipe MIME</dt>
                <dd className="text-[var(--v2-text-base)]">{state.result.file.mimeType || '—'}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Folder className="size-3 mt-1 shrink-0 text-[var(--v2-text-muted)]" />
              <div className="min-w-0 flex-1">
                <dt className="text-[var(--v2-text-muted)]">Ukuran</dt>
                <dd className="text-[var(--v2-text-base)]">
                  {state.result.file.sizeLabel}
                  {state.result.file.md5Checksum ? (
                    <span className="ml-2 text-[var(--v2-text-muted)]">
                      md5 {shortId(state.result.file.md5Checksum)}
                    </span>
                  ) : null}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Folder className="size-3 mt-1 shrink-0 text-[var(--v2-text-muted)]" />
              <div className="min-w-0 flex-1">
                <dt className="text-[var(--v2-text-muted)]">Lokasi folder</dt>
                <dd
                  className={
                    state.result.file.inStudioFolder
                      ? 'text-[var(--v2-success-fg)]'
                      : 'text-[var(--v2-warning-fg)]'
                  }
                >
                  {state.result.file.inStudioFolder
                    ? 'Folder studio · ID cocok'
                    : state.result.file.parents.length > 0
                    ? `Luar folder studio (${shortId(state.result.file.parents[0])})`
                    : 'Tidak terlacak pada folder Drive'}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <RefreshCw className="size-3 mt-1 shrink-0 text-[var(--v2-text-muted)]" />
              <div className="min-w-0 flex-1">
                <dt className="text-[var(--v2-text-muted)]">Waktu Drive</dt>
                <dd className="text-[var(--v2-text-base)]">
                  Dibuat {formatDateTime(state.result.file.createdTime)}
                  {state.result.file.modifiedTime &&
                  state.result.file.modifiedTime !== state.result.file.createdTime ? (
                    <> · Diubah {formatDateTime(state.result.file.modifiedTime)}</>
                  ) : null}
                </dd>
              </div>
            </div>
            {state.result.file.owners.length > 0 && (
              <div className="flex items-start gap-2">
                <ShieldCheck className="size-3 mt-1 shrink-0 text-[var(--v2-text-muted)]" />
                <div className="min-w-0 flex-1">
                  <dt className="text-[var(--v2-text-muted)]">Pemilik</dt>
                  <dd className="text-[var(--v2-text-base)]">
                    {state.result.file.owners
                      .map((o) => o.displayName || o.emailAddress || '—')
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </dd>
                </div>
              </div>
            )}
          </dl>

          {state.result.checks.length > 0 && (
            <ul className="space-y-1.5 text-[11px]">
              {state.result.checks.map((check) => (
                <li
                  key={check.key}
                  className={`flex items-start gap-2 rounded-md border px-2.5 py-1.5 ${toneClasses(check.tone)}`}
                >
                  {toneIcon(check.tone)}
                  <span className="leading-snug">{check.message}</span>
                </li>
              ))}
            </ul>
          )}

          {state.result.file.webViewLink && (
            <a
              href={state.result.file.webViewLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--v2-text-accent)] hover:underline"
            >
              Lihat pratinjau di Google Drive →
            </a>
          )}
        </div>
      )}
    </div>
  );
}
