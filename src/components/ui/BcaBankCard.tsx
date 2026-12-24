import { copyText, copyFailureMessage } from '../../lib/clipboard';
import { formatAccountGroups } from '../../lib/account-format';
import { BCA_CARD_WIDTH_PX } from '../../lib/bca-card-size';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowUpRight, Check, Copy, RotateCw, ShieldCheck } from 'lucide-react';
import { AppLink } from '../../lib/router';
import { setupMotion } from '../../lib/motion';
import { BankLogo } from './BankLogo';
import { BrandLogo } from './BrandLogo';
import { useToast } from './Toast';

interface BcaBankCardProps {
  bankName: string;
  bankAccount: string;
  bankHolder: string;
  /** Dipertahankan agar pemanggil lama tetap kompatibel; ukuran kartu selalu sama. */
  compact?: boolean;
  className?: string;
}

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// Rentang sudut tilt (derajat) saat pointer berada di tepi kartu.
const TILT_RANGE_X = 18;
const TILT_RANGE_Y = 22;
// Parameter fisika spring: kekakuan dan redaman (ζ < 1 memberi sedikit pantulan).
const TILT_STIFFNESS = 170;
const TILT_DAMPING = 14;
const FLIP_STIFFNESS = 120;
const FLIP_DAMPING = 13;
const SUBSTEPS = 4;

interface Spring {
  value: number;
  velocity: number;
  target: number;
}

const newSpring = (): Spring => ({ value: 0, velocity: 0, target: 0 });

// Integrasi Euler semi-implisit: F = -k(x - target) - c·v
function stepSpring(s: Spring, stiffness: number, damping: number, h: number) {
  const acceleration = -stiffness * (s.value - s.target) - damping * s.velocity;
  s.velocity += acceleration * h;
  s.value += s.velocity * h;
}

function isResting(s: Spring) {
  return Math.abs(s.value - s.target) < 0.02 && Math.abs(s.velocity) < 0.02;
}

// formatAccountGroups ada di src/lib/account-format.ts agar aturan format
// nomor rekening dapat diuji tanpa merender React.

export function BcaBankCard({
  bankName,
  bankAccount,
  bankHolder,
  className = '',
}: BcaBankCardProps) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [scale, setScale] = useState(1);

  const slotRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const flipperRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);

  const springsRef = useRef({ rotX: newSpring(), rotY: newSpring(), flip: newSpring() });
  const runningRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});

  const isBca = bankName.toLowerCase().includes('bca');
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const chipGradientId = `bca-chip-${uid}`;
  const waveGradientId = `bca-wave-${uid}`;

  // Fallback hanya untuk layar yang secara fisik lebih sempit dari kartu
  // (mis. 320px). Di 360px ke atas slot sudah selebar 8,7 cm sehingga skala 1.
  useIsoLayoutEffect(() => {
    const slot = slotRef.current;
    if (!slot) return;
    const measure = () => {
      const width = slot.getBoundingClientRect().width;
      const next = width > 0 ? Math.min(1, width / BCA_CARD_WIDTH_PX) : 1;
      setScale((prev) => (Math.abs(prev - next) > 0.0005 ? next : prev));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(slot);
    return () => observer.disconnect();
  }, []);

  useIsoLayoutEffect(() => {
    setupMotion();
    const stage = stageRef.current;
    const flipper = flipperRef.current;
    const shadow = shadowRef.current;
    const s = springsRef.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const render = () => {
      if (stage) stage.style.transform = `rotateX(${s.rotX.value}deg) rotateY(${s.rotY.value}deg)`;
      if (flipper) flipper.style.transform = `rotateY(${s.flip.value}deg)`;
      if (shadow) {
        shadow.style.transform = `translateX(${-s.rotY.value * 1.4}px) scaleX(${1 - Math.abs(s.rotY.value) * 0.008})`;
        shadow.style.opacity = String(0.6 - Math.min(0.2, Math.abs(s.rotX.value) * 0.02));
      }
    };

    const tick = (_time: number, deltaMs: number) => {
      const h = Math.min(deltaMs, 50) / 1000 / SUBSTEPS;
      for (let i = 0; i < SUBSTEPS; i++) {
        stepSpring(s.rotX, TILT_STIFFNESS, TILT_DAMPING, h);
        stepSpring(s.rotY, TILT_STIFFNESS, TILT_DAMPING, h);
        stepSpring(s.flip, FLIP_STIFFNESS, FLIP_DAMPING, h);
      }
      render();
      if (isResting(s.rotX) && isResting(s.rotY) && isResting(s.flip)) {
        for (const spring of [s.rotX, s.rotY, s.flip]) {
          spring.value = spring.target;
          spring.velocity = 0;
        }
        render();
        gsap.ticker.remove(tick);
        runningRef.current = false;
      }
    };

    wakeRef.current = () => {
      if (reduced) {
        for (const spring of [s.rotX, s.rotY, s.flip]) {
          spring.value = spring.target;
          spring.velocity = 0;
        }
        render();
        return;
      }
      if (!runningRef.current) {
        runningRef.current = true;
        gsap.ticker.add(tick);
      }
    };

    render();

    return () => {
      gsap.ticker.remove(tick);
      runningRef.current = false;
      wakeRef.current = () => {};
    };
  }, []);

  useIsoLayoutEffect(() => {
    springsRef.current.flip.target = flipped ? 180 : 0;
    wakeRef.current();
  }, [flipped]);

  const handleCopy = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const result = await copyText(bankAccount);
    if (result.ok) {
      setCopied(true);
      showToast(`Nomor rekening ${bankAccount} disalin.`, 'success');
      setTimeout(() => setCopied(false), 2000);
    } else {
      showToast(copyFailureMessage('nomor rekening', result), 'error');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    const s = springsRef.current;
    s.rotX.target = (0.5 - py) * TILT_RANGE_X;
    s.rotY.target = (px - 0.5) * TILT_RANGE_Y;
    wakeRef.current();

    if (sheenRef.current) {
      sheenRef.current.style.opacity = '1';
      sheenRef.current.style.background =
        `radial-gradient(380px circle at ${px * 100}% ${py * 100}%, rgba(255,255,255,0.16), rgba(254,80,13,0.08) 38%, transparent 72%)`;
    }
  };

  const handlePointerLeave = () => {
    const s = springsRef.current;
    s.rotX.target = 0;
    s.rotY.target = 0;
    wakeRef.current();
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '0';
    }
  };

  const toggleFlip = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFlipped((prev) => !prev);
  };

  const copyLabel = copied
    ? `Disalin: nomor rekening ${bankName} ${bankAccount}`
    : `Salin nomor rekening ${bankName} ${bankAccount}`;

  return (
    <div
      ref={slotRef}
      data-testid="bca-bank-card"
      data-flipped={flipped ? 'true' : 'false'}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ '--bca-scale': scale } as React.CSSProperties}
      className={`bca-card-slot select-none ${className}`}
    >
      <div
        className="bca-card-frame"
        style={scale < 1 ? { transform: `scale(${scale})` } : undefined}
      >
        <div
          ref={shadowRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 bottom-[-6px] h-6 rounded-[50%] bg-black blur-xl"
        />
        <div
          ref={stageRef}
          className="relative h-full w-full will-change-transform [transform-style:preserve-3d]"
        >
          <div
            ref={flipperRef}
            className="relative h-full w-full [transform-style:preserve-3d]"
          >
            {/* FRONT FACE */}
            <div
              data-bca-face="front"
              aria-hidden={flipped}
              inert={flipped}
              className={`bca-face bca-face-front justify-between px-4 py-3 ${
                flipped ? 'pointer-events-none' : 'pointer-events-auto'
              }`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#fe500d]/70 to-white/60"
              />
              <div
                ref={sheenRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200"
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 460 250"
                fill="none"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-80"
              >
                <defs>
                  <linearGradient id={waveGradientId} x1="0" y1="210" x2="460" y2="85" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#fe500d" stopOpacity="0.1" />
                    <stop offset="45%" stopColor="#f4f4f5" stopOpacity="0.45" />
                    <stop offset="75%" stopColor="#fe500d" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="#e4e4e7" stopOpacity="0.12" />
                  </linearGradient>
                </defs>
                <circle cx="400" cy="44" r="76" stroke="rgba(255,255,255,0.12)" strokeWidth="0.9" />
                <circle cx="400" cy="44" r="126" stroke="rgba(254,80,13,0.16)" strokeWidth="0.85" strokeDasharray="3 6" />
                <circle cx="400" cy="44" r="176" stroke="rgba(255,255,255,0.06)" strokeWidth="0.75" />
                <path
                  d="M-12 204 C 88 150, 198 238, 312 162 C 378 120, 424 134, 474 106"
                  stroke={`url(#${waveGradientId})`}
                  strokeWidth="1.25"
                />
                <path
                  d="M-12 222 C 98 168, 210 248, 326 178 C 390 140, 434 152, 474 128"
                  stroke="rgba(255,255,255,0.11)"
                  strokeWidth="0.85"
                />
              </svg>

              {/* Front Top Row */}
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2.5">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 46 34"
                      fill="none"
                      className="h-7 w-9 shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)]"
                    >
                      <defs>
                        <linearGradient id={chipGradientId} x1="0" y1="0" x2="46" y2="34" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor="#f9e6b2" />
                          <stop offset="45%" stopColor="#d4b16a" />
                          <stop offset="100%" stopColor="#9d7b38" />
                        </linearGradient>
                      </defs>
                      <rect
                        x="0.75"
                        y="0.75"
                        width="44.5"
                        height="32.5"
                        rx="6"
                        fill={`url(#${chipGradientId})`}
                        stroke="rgba(255,244,214,0.7)"
                        strokeWidth="0.9"
                      />
                      <path
                        d="M15.5 1V33M30.5 1V33M1 12H15.5M30.5 12H45M1 22H15.5M30.5 22H45M15.5 17H30.5"
                        stroke="#5b4316"
                        strokeOpacity="0.55"
                        strokeWidth="1"
                      />
                    </svg>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="size-4 text-white/65">
                      <path d="M6.5 15.5a6.5 6.5 0 0 0 0-7" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                      <path d="M10 17.5a10 10 0 0 0 0-11" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                      <path d="M13.5 19.5a13.5 13.5 0 0 0 0-15" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                    </svg>
                  </div>

                  <p className="mt-2 flex items-center gap-1.5 font-mono text-[10px] leading-none text-white/65">
                    <ShieldCheck aria-hidden="true" className="size-3 shrink-0 text-[var(--success)]" />
                    <span>Terverifikasi</span>
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span>BI-FAST · IDR</span>
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end">
                  <div className="inline-flex h-7 items-center rounded-md bg-white px-2.5 shadow-[0_4px_14px_rgba(0,0,0,0.35)] ring-1 ring-white/40">
                    <BankLogo bank={bankName} className="h-4 w-auto" />
                    {!isBca && (
                      <span className="ml-1.5 font-display text-[10px] font-bold text-zinc-900">
                        {bankName}
                      </span>
                    )}
                  </div>
                  {isBca && (
                    <span className="mt-1.5 font-mono text-[10px] leading-none tracking-[0.08em] text-white/55">
                      KODE 014
                    </span>
                  )}
                </div>
              </div>

              {/* Front Center: Account Number + Copy */}
              <div className="relative z-10">
                <p className="font-mono text-[10px] uppercase leading-none tracking-[0.16em] text-white/50">
                  Nomor Rekening {bankName}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="bca-account-number whitespace-nowrap bg-gradient-to-b from-white via-[#f4f4f5] to-[#a1a1aa] bg-clip-text font-mono text-[21px] font-semibold leading-none tracking-[0.07em] text-transparent drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)] tabular-nums">
                    {formatAccountGroups(bankAccount)}
                  </p>

                  <button
                    type="button"
                    tabIndex={flipped ? -1 : 0}
                    onClick={handleCopy}
                    aria-label={copyLabel}
                    className={`inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-xs font-medium backdrop-blur-md transition-all ${
                      copied
                        ? 'border-[var(--success)]/55 bg-[var(--success)]/20 text-[var(--success-fg)]'
                        : 'border-white/20 bg-white/10 text-white hover:border-[#fe500d]/60 hover:bg-white/15'
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check aria-hidden="true" className="size-3.5 text-[var(--success-fg)]" />
                        <span>Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden="true" className="size-3.5" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Front Bottom: Holder + Brand Logo + Flip Trigger */}
              <div className="relative z-10 flex items-center justify-between gap-2 border-t border-white/12 pt-2.5">
                <div className="min-w-0">
                  <p className="font-mono text-[9px] uppercase leading-none tracking-[0.16em] text-white/45">
                    Pemilik Rekening
                  </p>
                  <p className="mt-1 truncate font-display text-[13px] font-semibold uppercase leading-tight tracking-[0.08em] text-white">
                    {bankHolder}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  <BrandLogo variant="dark" className="h-3.5 w-auto opacity-85" />
                  <button
                    type="button"
                    tabIndex={flipped ? -1 : 0}
                    onClick={toggleFlip}
                    aria-label="Balik kartu, lihat sisi belakang"
                    className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/18 bg-black/50 px-3.5 font-mono text-[10px] text-white/80 backdrop-blur-md transition-all hover:border-white/40 hover:bg-white/12 hover:text-white"
                  >
                    <RotateCw aria-hidden="true" className="size-3" />
                    <span>Balik</span>
                  </button>
                </div>
              </div>
            </div>

            {/* BACK FACE */}
            <div
              data-bca-face="back"
              aria-hidden={!flipped}
              inert={!flipped}
              className={`bca-face bca-face-back ${
                flipped ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              {/* Magnetic Security Stripe */}
              <div className="mt-3">
                <div className="flex h-8 w-full items-center justify-between border-y border-[var(--bca-line)] bg-gradient-to-r from-[#17140d] via-[#262013] to-[#14110b] px-4">
                  <span className="font-mono text-[10px] tracking-[0.14em] text-[var(--bca-ink-muted)]">
                    OFFICIAL STUDIO ACCOUNT
                  </span>
                  <span className="font-mono text-[10px] text-[var(--bca-ink-soft)]">
                    {isBca ? 'BCA · 014' : bankName}
                  </span>
                </div>
              </div>

              {/* Center Verification & Signature Panel */}
              <div className="flex min-h-0 flex-1 flex-col justify-center gap-1.5 px-4 py-2">
                <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--bca-line)] bg-black/45 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[10px] leading-none text-[var(--bca-ink-muted)]">
                      a.n. {bankHolder}
                    </p>
                    <p className="mt-1 font-mono text-[13px] font-semibold leading-none tracking-[0.06em] text-[var(--bca-ink)] tabular-nums">
                      {formatAccountGroups(bankAccount)}
                    </p>
                  </div>
                  <BrandLogo variant="dark" className="h-3 w-auto shrink-0" />
                </div>
                <p className="text-[10px] leading-[1.4] text-[var(--bca-ink-soft)]">
                  Pastikan nama penerima{' '}
                  <strong className="font-semibold text-[var(--bca-ink)]">{bankHolder}</strong> sesuai
                  sebelum konfirmasi transfer di halaman Lacak.
                </p>
              </div>

              {/* Back Bottom Interactive Actions */}
              <div className="flex items-center justify-between gap-2 border-t border-[var(--bca-line)] px-4 py-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={flipped ? 0 : -1}
                    onClick={handleCopy}
                    aria-label={copyLabel}
                    className="inline-flex h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--bca-line)] bg-white/10 px-2.5 text-[11px] font-medium text-[var(--bca-ink)] transition-colors hover:border-[var(--bca-line-strong)] hover:bg-white/15"
                  >
                    {copied ? (
                      <Check aria-hidden="true" className="size-3 text-[var(--success-fg)]" />
                    ) : (
                      <Copy aria-hidden="true" className="size-3" />
                    )}
                    <span>{copied ? 'Disalin' : 'Salin'}</span>
                  </button>
                  <AppLink
                    href="/lacak"
                    tabIndex={flipped ? 0 : -1}
                    className="inline-flex h-11 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--bca-line)] bg-white/10 px-2.5 text-[11px] font-medium text-[var(--bca-ink)] transition-colors hover:border-[var(--bca-line-strong)] hover:bg-white/15"
                  >
                    <span>Konfirmasi</span>
                    <ArrowUpRight aria-hidden="true" className="size-3" />
                  </AppLink>
                </div>

                <button
                  type="button"
                  tabIndex={flipped ? 0 : -1}
                  onClick={toggleFlip}
                  aria-label="Depan kartu, kembali ke sisi depan"
                  className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-[var(--bca-line)] bg-black/45 px-2.5 font-mono text-[10px] text-[var(--bca-ink-soft)] transition-colors hover:border-[var(--bca-line-strong)] hover:bg-white/10"
                >
                  <RotateCw aria-hidden="true" className="size-3" />
                  <span>Depan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
