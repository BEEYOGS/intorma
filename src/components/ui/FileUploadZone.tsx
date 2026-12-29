import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileCheck2, Info, Link2, Loader2, UploadCloud, X } from './d2-icons';
import { api } from '../../lib/api';
import { analyzePrepressFile, type PrepressReport } from '../../lib/prepress';
import { useApp } from '../../lib/router';
import type { ServiceCategory } from '../../lib/types';
import { Input } from './Input';

interface FileUploadZoneProps {
  fileName: string;
  onFileNameChange: (name: string) => void;
  fileLink: string;
  onFileLinkChange: (link: string) => void;
  requiresFile?: boolean;
  /** Nomor WA pemesan — wajib, karena server hanya memberi sesi upload ke pelanggan terdaftar. */
  customerWa?: string;
  /** Ukuran cetak & kategori layanan untuk pemeriksaan Pre-Press (PPI, rasio, bleed/bangsi). */
  widthCm?: string | number | null;
  heightCm?: string | number | null;
  category?: ServiceCategory;
  serviceId?: string;
  onPrepressChange?: (report: PrepressReport | null) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function uploadFileViaXhr(
  uploadUrl: string,
  file: File,
  onProgress: (pct: number) => void,
): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const json = JSON.parse(xhr.responseText || '{}') as { id?: string };
          if (json.id) {
            resolve({ id: json.id });
            return;
          }
        } catch {}
        reject(new Error('Respons Google Drive tidak menyertakan ID file.'));
      } else {
        reject(new Error(`Unggah Google Drive gagal (${xhr.status}).`));
      }
    };

    xhr.onerror = () => reject(new Error('Koneksi unggah ke Google Drive terputus.'));
    xhr.send(file);
  });
}

function GoogleDriveLogo({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 87.3 78"
      className={className}
    >
      <path
        d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
        fill="#0066da"
      />
      <path
        d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z"
        fill="#00ac47"
      />
      <path
        d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
        fill="#ea4335"
      />
      <path
        d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
        fill="#00832d"
      />
      <path
        d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
        fill="#2684fc"
      />
      <path
        d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
        fill="#ffba00"
      />
    </svg>
  );
}

export function FileUploadZone({
  fileName,
  onFileNameChange,
  fileLink,
  onFileLinkChange,
  requiresFile = false,
  customerWa = '',
  widthCm = null,
  heightCm = null,
  category,
  serviceId,
  onPrepressChange,
}: FileUploadZoneProps) {
  const { bootstrap } = useApp();
  const driveEnabled = Boolean(bootstrap.gateways?.driveEnabled);

  const inputId = useId();
  const linkInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectedFileRef = useRef<File | null>(null);
  const uploadInProgressRef = useRef(false);

  const [isDragging, setIsDragging] = useState(false);
  const [fileSize, setFileSize] = useState<string>('');
  const [fileType, setFileType] = useState<string>('');
  const [imageDims, setImageDims] = useState<{ width: number; height: number } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadState, setUploadState] = useState<'idle' | 'uploading' | 'done' | 'error'>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadNotice, setUploadNotice] = useState('');
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);

  const prepressReport = useMemo(() => {
    if (!fileName) return null;
    return analyzePrepressFile({
      fileName,
      fileType,
      widthPx: imageDims?.width ?? null,
      heightPx: imageDims?.height ?? null,
      widthCm,
      heightCm,
      category,
      serviceId,
    });
  }, [fileName, fileType, imageDims, widthCm, heightCm, category, serviceId]);

  useEffect(() => {
    onPrepressChange?.(prepressReport);
  }, [prepressReport, onPrepressChange]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const probeImageDimensions = (file: File) => {
    if (!file.type.startsWith('image/') || file.size > 50 * 1024 * 1024 || typeof Image === 'undefined') {
      setImageDims(null);
      return;
    }
    const tempUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (selectedFileRef.current === file && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setImageDims({ width: img.naturalWidth, height: img.naturalHeight });
      }
      URL.revokeObjectURL(tempUrl);
    };
    img.onerror = () => {
      if (selectedFileRef.current === file) setImageDims(null);
      URL.revokeObjectURL(tempUrl);
    };
    img.src = tempUrl;
  };

  const applyFile = async (file: File, retry = false) => {
    if (uploadInProgressRef.current || uploadState === 'uploading') return;
    if (!retry) selectedFileRef.current = file;
    if (previewUrl && !retry) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (!retry) {
      onFileNameChange(file.name);
      setFileSize(formatFileSize(file.size));
      setFileType(file.type || '');
      setImageDims(null);
      setUploadNotice('');
      if (generatedLink && fileLink === generatedLink) onFileLinkChange('');
      setGeneratedLink(null);
      if (file.type.startsWith('image/') && file.size <= 5 * 1024 * 1024) {
        setPreviewUrl(URL.createObjectURL(file));
      }
      probeImageDimensions(file);
    }

    if (!driveEnabled) {
      setUploadState('idle');
      setUploadProgress(0);
      return;
    }

    // Server hanya memberi sesi upload ke pemesan terdaftar. Pada pesanan
    // PERTAMA, pelanggan belum punya pesanan apa pun, jadi unggah file besar
    // akan ditolak. Cek di klien lebih dulu supaya pesannya jelas, bukan
    // "Google Drive tidak tersedia" yang menyesatkan.
    if (!customerWa.trim()) {
      setUploadState('idle');
      setUploadProgress(0);
      setUploadNotice('Isi nomor WhatsApp dulu, lalu unggah berkas.');
      return;
    }

    uploadInProgressRef.current = true;
    setUploadState('uploading');
    setUploadProgress(5);
    try {
      const session = await api.getUploadSession(customerWa);
      if (!session.drive || !session.token) {
        throw new Error('Sesi Google Drive tidak tersedia.');
      }
      setUploadProgress(15);
      const init = await api.initDriveUpload(session.token, {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
      });
      const uploaded = await uploadFileViaXhr(init.uploadUrl, file, (pct) => {
        setUploadProgress(Math.max(18, Math.min(94, pct)));
      });
      setUploadProgress(96);
      const finalized = await api.finalizeDriveUpload(session.token, uploaded.id);
      const linkToUse = finalized.proxyUrl || finalized.url;
      setGeneratedLink(linkToUse);
      onFileLinkChange(linkToUse);
      setUploadProgress(100);
      setUploadState('done');
    } catch (err) {
      setUploadState('error');
      setUploadProgress(0);
      setUploadNotice(
        err instanceof Error
          ? `${err.message} File tetap terlampir atau tempel tautan Drive di bawah.`
          : 'Unggah Drive terlewat; file tetap terlampir.',
      );
    } finally {
      uploadInProgressRef.current = false;
    }
  };

  const clearFile = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    selectedFileRef.current = null;
    onFileNameChange('');
    setFileSize('');
    setFileType('');
    setImageDims(null);
    setUploadState('idle');
    setUploadProgress(0);
    setUploadNotice('');
    if (generatedLink && fileLink === generatedLink) {
      onFileLinkChange('');
    }
    setGeneratedLink(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void applyFile(file);
  };

  return (
    <div className="space-y-5">
      {/* Primary Upload Method: Drag & Drop Zone */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={inputId}
            className="block text-sm font-medium text-[var(--text-primary)]"
          >
            Unggah File Desain / Aset
          </label>
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            {driveEnabled
              ? 'Google Drive Aktif · Maks 200 MB'
              : requiresFile
                ? 'Disarankan siap cetak'
                : 'Utama · Drag & Drop'}
          </span>
        </div>

        <input
          ref={fileInputRef}
          id={inputId}
          type="file"
          accept=".pdf,.ai,.cdr,.psd,.eps,.svg,.png,.jpg,.jpeg,.tif,.tiff,.webp,.zip,.rar"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void applyFile(file);
          }}
        />

        {fileName ? (
          <div
            data-testid="dropped-file-card"
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`space-y-2.5 rounded-[6px] border-[0.5px] p-4 transition-colors ${
              isDragging
                ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)]/50'
                : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]'
            }`}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3.5">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={fileName}
                    className="size-12 shrink-0 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] object-cover bg-white"
                  />
                ) : (
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-text-accent)]">
                    {uploadState === 'uploading' ? (
                      <Loader2 aria-hidden="true" className="size-5 animate-spin" />
                    ) : uploadState === 'done' ? (
                      <CheckCircle2 aria-hidden="true" className="size-5 text-[var(--v2-success-fg)]" />
                    ) : (
                      <FileCheck2 aria-hidden="true" className="size-5" />
                    )}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                    {fileName}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                    {fileSize ? `${fileSize} · ` : ''}
                    {uploadState === 'uploading'
                      ? `Mengunggah ke Google Drive (${uploadProgress}%)...`
                      : uploadState === 'done'
                        ? 'Tersimpan di Google Drive Studio'
                        : 'File terlampir · Seret file lain untuk mengganti'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadState === 'uploading'}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  Ganti
                </button>
                <button
                  type="button"
                  onClick={clearFile}
                  aria-label="Hapus file"
                  disabled={uploadState === 'uploading'}
                  className="inline-flex size-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:border-[var(--danger)]/40 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            {uploadState === 'uploading' && (
              <div className="h-1 w-full overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]">
                <div
                  className="h-full bg-[var(--v2-bg-accent)] transition-[width] duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}

            {uploadNotice && (
              <div className="flex flex-wrap items-center justify-between gap-3" role="alert">
                <p className="min-w-0 flex-1 text-xs text-[var(--warning-fg)]">{uploadNotice}</p>
                {uploadState === 'error' && selectedFileRef.current && driveEnabled && (
                  <button
                    type="button"
                    onClick={() => void applyFile(selectedFileRef.current!, true)}
                    className="inline-flex min-h-9 shrink-0 items-center rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                  >
                    Coba unggah lagi
                  </button>
                )}
              </div>
            )}

            {prepressReport && prepressReport.checks.length > 0 && (
              <div
                data-testid="prepress-report"
                className="space-y-1.5 border-t border-[var(--border)] pt-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Cek Pre-Press Otomatis
                  </p>
                  {prepressReport.effectivePpi !== null && (
                    <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                      {prepressReport.effectivePpi} PPI (min. {prepressReport.targetMinPpi})
                    </span>
                  )}
                </div>
                <ul className="space-y-1.5">
                  {prepressReport.checks.map((item) => {
                    const colorClass =
                      item.tone === 'ok'
                        ? 'text-[var(--success-fg)]'
                        : item.tone === 'warn'
                          ? 'text-[var(--warning-fg)]'
                          : item.tone === 'bad'
                            ? 'text-[var(--danger-fg)]'
                            : 'text-[var(--text-secondary)]';
                    const Icon =
                      item.tone === 'ok'
                        ? CheckCircle2
                        : item.tone === 'warn' || item.tone === 'bad'
                          ? AlertTriangle
                          : Info;
                    return (
                      <li key={item.key} className="flex items-start gap-2 text-xs">
                        <Icon aria-hidden="true" className={`mt-0.5 size-3.5 shrink-0 ${colorClass}`} />
                        <div className="min-w-0">
                          <p className={`font-medium ${colorClass}`}>{item.title}</p>
                          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                            {item.detail}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            data-testid="file-dropzone"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`group flex flex-col items-center justify-center gap-2.5 rounded-[6px] border-[0.5px] border-dashed px-5 py-7 text-center transition-colors duration-150 ease-[var(--ease-out-console)] cursor-pointer ${
              isDragging
                ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)]/45'
                : 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] hover:border-[var(--v2-border-focus)]/70 hover:bg-[var(--v2-bg-layer-02)]/40'
            }`}
          >
            <div
              className={`flex size-10 items-center justify-center rounded-[4px] border-[0.5px] transition-colors ${
                isDragging
                  ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-text-accent)]'
                  : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)] group-hover:border-[var(--v2-border-strong)] group-hover:text-[var(--v2-text-base)]'
              }`}
            >
              <UploadCloud aria-hidden="true" className="size-5" />
            </div>

            <div className="space-y-1">
              <p className="text-[13px] font-medium text-[var(--v2-text-base)]">
                {isDragging
                  ? 'Lepaskan file di sini sekarang'
                  : 'Seret & lepas file desain di sini, atau klik untuk memilih'}
              </p>
              <p className="text-xs text-[var(--v2-text-faint)]">
                Mendukung PDF (CMYK), AI, CDR, PSD, TIFF, SVG, PNG resolusi tinggi, atau ZIP
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Inline Google Drive Divider */}
      <div className="flex items-center gap-3 py-1">
        <div aria-hidden="true" className="h-px flex-1 bg-[var(--border)]" />
        <div className="inline-flex items-center gap-2 text-[var(--text-muted)]">
          <GoogleDriveLogo className="size-3.5 shrink-0" />
          <span className="font-mono text-[11px]">
            {driveEnabled
              ? 'unggah otomatis ke Drive Studio atau tempel tautan manual'
              : 'atau lewat tautan Google Drive (opsional)'}
          </span>
        </div>
        <div aria-hidden="true" className="h-px flex-1 bg-[var(--border)]" />
      </div>

      {/* Secondary Optional Link Input */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={linkInputId}
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Tautan File Cloud (Opsional)
          </label>
          <span className="font-mono text-[11px] text-[var(--text-muted)]">Drive · Figma · Dropbox</span>
        </div>
        <div className="relative flex items-center">
          <Link2
            aria-hidden="true"
            className="pointer-events-none absolute left-3 z-10 size-3.5 text-[var(--v2-text-muted)]"
          />
          <Input
            id={linkInputId}
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            aria-describedby="order-file-link-hint"
            value={fileLink}
            onChange={(e) => onFileLinkChange(e.target.value)}
            placeholder="https://drive.google.com/..."
            className="pl-9 text-xs sm:text-sm"
          />
        </div>
        <p id="order-file-link-hint" className="text-xs text-[var(--text-muted)]">
          Isi hanya jika file berukuran besar atau sudah diunggah di cloud.
        </p>
      </div>
    </div>
  );
}