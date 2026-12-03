import React, { useEffect, useId, useRef, useState } from 'react';
import { CheckCircle2, FileCheck2, Link2, Loader2, UploadCloud, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useApp } from '../../lib/router';
import { Input } from './Input';

interface FileUploadZoneProps {
  fileName: string;
  onFileNameChange: (name: string) => void;
  fileLink: string;
  onFileLinkChange: (link: string) => void;
  requiresFile?: boolean;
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
}: FileUploadZoneProps) {
  const { bootstrap } = useApp();
  const driveEnabled = Boolean(bootstrap.gateways?.driveEnabled);

  const inputId = useId();
  const linkInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [fileSize, setFileSize] = useState<string>('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadState, setUploadState] = useState<'idle' | 'uploading' | 'done' | 'error'>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadNotice, setUploadNotice] = useState('');
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const applyFile = async (file: File) => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    onFileNameChange(file.name);
    setFileSize(formatFileSize(file.size));
    setUploadNotice('');
    if (file.type.startsWith('image/') && file.size <= 5 * 1024 * 1024) {
      setPreviewUrl(URL.createObjectURL(file));
    }

    if (!driveEnabled) {
      setUploadState('idle');
      setUploadProgress(0);
      return;
    }

    setUploadState('uploading');
    setUploadProgress(5);
    try {
      const session = await api.getUploadSession();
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
    }
  };

  const clearFile = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    onFileNameChange('');
    setFileSize('');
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
            className="block text-sm font-medium text-zinc-900 dark:text-zinc-100"
          >
            Unggah File Desain / Aset
          </label>
          <span className="font-mono text-[11px] text-zinc-500">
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
          accept=".pdf,.ai,.cdr,.psd,.eps,.svg,.png,.jpg,.jpeg,.webp,.zip,.rar"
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
            className={`space-y-2.5 rounded-lg border p-4 transition-colors ${
              isDragging
                ? 'border-[#0070f3] bg-[#0070f3]/8'
                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/50'
            }`}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3.5">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={fileName}
                    className="size-12 shrink-0 rounded-md border border-zinc-200 dark:border-zinc-800 object-cover bg-white"
                  />
                ) : (
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-md border border-[#0070f3]/30 bg-[#0070f3]/10 text-[#0070f3]">
                    {uploadState === 'uploading' ? (
                      <Loader2 aria-hidden="true" className="size-5 animate-spin" />
                    ) : uploadState === 'done' ? (
                      <CheckCircle2 aria-hidden="true" className="size-5 text-emerald-500" />
                    ) : (
                      <FileCheck2 aria-hidden="true" className="size-5" />
                    )}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-950 dark:text-zinc-50">
                    {fileName}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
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
                  className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  Ganti
                </button>
                <button
                  type="button"
                  onClick={clearFile}
                  aria-label="Hapus file"
                  className="inline-flex size-8 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-500 hover:text-red-500 hover:border-red-500/40 cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            {uploadState === 'uploading' && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full bg-[#0070f3] transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}

            {uploadNotice && (
              <p className="text-xs text-amber-600 dark:text-amber-400">{uploadNotice}</p>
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
            className={`group flex flex-col items-center justify-center gap-2.5 rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-[#0070f3] bg-[#0070f3]/8'
                : 'border-zinc-300 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 hover:border-[#0070f3]/60 hover:bg-zinc-100/60 dark:hover:bg-zinc-900/60'
            }`}
          >
            <div
              className={`intorma-pill flex size-11 items-center justify-center border transition-colors ${
                isDragging
                  ? 'border-[#0070f3]/40 bg-[#0070f3]/15 text-[#0070f3]'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 group-hover:border-[#0070f3]/40 group-hover:text-[#0070f3]'
              }`}
            >
              <UploadCloud aria-hidden="true" className="size-5" />
            </div>

            <div className="space-y-1">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                {isDragging
                  ? 'Lepaskan file di sini sekarang'
                  : 'Seret & lepas file desain di sini, atau klik untuk memilih'}
              </p>
              <p className="text-xs text-zinc-500">
                Mendukung PDF (CMYK), AI, CDR, PSD, SVG, PNG resolusi tinggi, atau ZIP
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Centered Google Drive Divider */}
      <div className="relative flex items-center justify-center py-1">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 border-t border-zinc-200 dark:border-zinc-800"
        />
        <div className="relative z-10 inline-flex items-center gap-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-1">
          <GoogleDriveLogo className="size-4 shrink-0" />
          <span className="font-mono text-[11px] text-zinc-500">
            {driveEnabled
              ? 'unggah otomatis ke Drive Studio atau tempel tautan manual'
              : 'atau lewat tautan Google Drive (opsional)'}
          </span>
        </div>
      </div>

      {/* Secondary Optional Link Input */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={linkInputId}
            className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Tautan File Cloud (Opsional)
          </label>
          <span className="font-mono text-[11px] text-zinc-500">Drive · Figma · Dropbox</span>
        </div>
        <div className="relative flex items-center">
          <Link2
            aria-hidden="true"
            className="pointer-events-none absolute left-3 size-3.5 text-zinc-400"
          />
          <Input
            id={linkInputId}
            type="url"
            value={fileLink}
            onChange={(e) => onFileLinkChange(e.target.value)}
            placeholder="https://drive.google.com/..."
            className="pl-9 text-xs sm:text-sm"
          />
        </div>
        <p className="text-xs text-zinc-500">
          Isi hanya jika file berukuran besar atau sudah diunggah di cloud.
        </p>
      </div>
    </div>
  );
}
