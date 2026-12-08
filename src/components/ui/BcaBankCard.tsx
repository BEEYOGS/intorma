import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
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

function formatAccountGroups(raw: string): string {
  const digits = raw.replace(/\s+/g, '');
  if (/^\d{10}$/.test(digits)) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8)}`;
  }
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

export function BcaBankCard({
  bankName,
  bankAccount,
  bankHolder,
  compact = false,
  className = '',
}: BcaBankCardProps) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [flipped, setFlipped] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const flipperRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);

  const springsRef = useRef({ rotX: newSpring(), rotY: newSpring(), flip: newSpring() });
  const runningRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});

  const isBca = bankName.toLowerCase().includes('bca');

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
    let ok = false;
    try {
      await navigator.clipboard.writeText(bankAccount);
      ok = true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = bankAccount;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      showToast(`Nomor rekening ${bankAccount} disalin.`, 'success');
      setTimeout(() => setCopied(false), 2000);
    } else {
      showToast('Gagal menyalin nomor rekening.', 'error');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    const s = springsRef.current;
    s.rotX.target = (0.5 - py) * TILT_RANGE_X;
    s.rotY.target = (px - 0.5) * TILT_RANGE_Y;
    wakeRef.current();

    if (sheenRef.current) {
      sheenRef.current.style.opacity = '1';
      sheenRef.current.style.background = `radial-gradient(360px circle at ${px * 100}% ${py * 100}%, rgba(243,209,108,0.18), transparent 70%)`;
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

  const toggleFlip = (e?: React.MouseEvent | React.KeyboardEvent) => {
    e?.stopPropagation();
    setFlipped((prev) => !prev);
  };

  const cardMinH = compact ? 'min-h-[195px]' : 'min-h-[215px] sm:min-h-[230px]';

  return (
    <div
      data-testid="bca-bank-card"
      data-flipped={flipped ? 'true' : 'false'}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative select-none [perspective:1400px] -m-3 p-3 ${className}`}
    >
      {/* Bayangan lantai: bergeser mengikuti tilt. Ada di dalam padding agar tidak terpotong. */}
      <div
        ref={shadowRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 bottom-0 h-6 rounded-[50%] bg-black blur-xl"
      />
      <div
        ref={stageRef}
        className="relative w-full will-change-transform [transform-style:preserve-3d]"
      >
        <div
          ref={flipperRef}
          onClick={() => setFlipped((prev) => !prev)}
          role="region"
          aria-label={`Kartu rekening ${bankName} a.n. ${bankHolder}, klik untuk membalik sisi`}
          className={`relative w-full cursor-pointer [transform-style:preserve-3d] ${cardMinH}`}
        >
          {/* FRONT FACE */}
          <div
            aria-hidden={flipped}
            className={`rounded-xl absolute inset-0 flex flex-col justify-between overflow-hidden border border-[#d4af37]/40 bg-gradient-to-br from-[#14110a] via-[#0b0a08] to-[#060606] text-white shadow-[0_24px_56px_-18px_rgba(0,0,0,0.85)] [backface-visibility:hidden] ${
              flipped ? 'pointer-events-none' : 'pointer-events-auto'
            } ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'}`}
          >
            {/* Top champagne gold hairline */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#f3d16c]/75 to-transparent"
            />
            {/* Dynamic metallic pointer sheen */}
            <div
              ref={sheenRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200"
            />

            {/* Architectural Gold Guilloché SVG */}
            <svg
              aria-hidden="true"
              viewBox="0 0 460 250"
              fill="none"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
            >
              <defs>
                <linearGradient id="goldWaveFront" x1="0" y1="205" x2="460" y2="95" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#9d771c" stopOpacity="0.18" />
                  <stop offset="50%" stopColor="#f3d16c" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#b58b28" stopOpacity="0.2" />
                </linearGradient>
              </defs>
              <circle cx="395" cy="48" r="88" stroke="rgba(243,209,108,0.2)" strokeWidth="0.85" />
              <circle cx="395" cy="48" r="142" stroke="rgba(212,175,55,0.12)" strokeWidth="0.75" strokeDasharray="3 5" />
              <path
                d="M-10 198 C 95 154, 195 232, 305 170 C 375 130, 422 142, 470 118"
                stroke="url(#goldWaveFront)"
                strokeWidth="1.1"
              />
            </svg>

            {/* Front Top Row */}
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 46 34"
                    fill="none"
                    className={compact ? 'h-6 w-8' : 'h-7 w-10'}
                  >
                    <defs>
                      <linearGradient id="emvChipGoldFront" x1="0" y1="0" x2="46" y2="34" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#fff0b5" />
                        <stop offset="45%" stopColor="#e5b941" />
                        <stop offset="100%" stopColor="#8a6210" />
                      </linearGradient>
                    </defs>
                    <rect
                      x="0.75"
                      y="0.75"
                      width="44.5"
                      height="32.5"
                      rx="5.5"
                      fill="url(#emvChipGoldFront)"
                      stroke="rgba(255,243,196,0.65)"
                      strokeWidth="0.9"
                    />
                    <path
                      d="M15.5 1V33M30.5 1V33M1 12H15.5M30.5 12H45M1 22H15.5M30.5 22H45M15.5 17H30.5"
                      stroke="#5c3d06"
                      strokeOpacity="0.6"
                      strokeWidth="1"
                    />
                  </svg>
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="size-4 text-[#e6c35c]/80">
                    <path d="M6.5 15.5a6.5 6.5 0 0 0 0-7" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                    <path d="M10 17.5a10 10 0 0 0 0-11" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                    <path d="M13.5 19.5a13.5 13.5 0 0 0 0-15" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                  </svg>
                </div>

                {/* Unboxed quiet metadata */}
                <p className="flex items-center gap-1.5 font-mono text-[10px] text-[#e8cf7a]/85">
                  <ShieldCheck aria-hidden="true" className="size-3 text-[var(--success)]" />
                  <span>Terverifikasi</span>
                  <span aria-hidden="true" className="opacity-50">·</span>
                  <span>BI-FAST · IDR</span>
                </p>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                <div className="rounded-md inline-flex items-center bg-white px-2.5 py-1 shadow-sm ring-1 ring-[#f3d16c]/50">
                  <BankLogo bank={bankName} className="h-4 w-auto" />
                  {!isBca && (
                    <span className="ml-1.5 font-display text-xs font-bold text-zinc-900">
                      {bankName}
                    </span>
                  )}
                </div>
                {isBca && (
                  <span className="font-mono text-[10px] text-[#f3d16c]/80">
                    Kode 014
                  </span>
                )}
              </div>
            </div>

            {/* Front Center: Account Number + Copy */}
            <div className="relative z-10 space-y-1">
              <p className="font-mono text-[10px] tracking-wider text-[#d4af37]/80">
                Nomor Rekening {bankName}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <p
                  className={`font-mono font-semibold tracking-[0.12em] tabular-nums bg-gradient-to-r from-[#fff8db] via-[#f7e199] to-[#ffffff] bg-clip-text text-transparent ${
                    compact ? 'text-xl sm:text-[1.45rem]' : 'text-xl sm:text-[1.6rem]'
                  }`}
                >
                  {formatAccountGroups(bankAccount)}
                </p>

                <button
                  type="button"
                  tabIndex={flipped ? -1 : 0}
                  onClick={handleCopy}
                  aria-label={`Salin nomor rekening ${bankName} ${bankAccount}`}
                  className={`rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    copied
                      ? 'border-[var(--success)]/55 bg-[var(--success)]/20 text-[var(--success-fg)]'
                      : 'border-[#d4af37]/45 bg-[#d4af37]/14 text-[#fce8a6] hover:bg-[#d4af37]/28 hover:border-[#f3d16c]/75'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check aria-hidden="true" className="size-3.5 text-[var(--success-fg)]" />
                      <span>Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" className="size-3.5 text-[#f3d16c]" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Front Bottom: Holder + Official Brand SVG Logo + Flip Trigger */}
            <div className="relative z-10 flex items-end justify-between gap-3 border-t border-[#d4af37]/20 pt-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] tracking-wider text-[#d4af37]/75">
                  Pemilik Rekening
                </p>
                <p className="mt-0.5 truncate font-display text-sm font-semibold tracking-wide text-[#faf6e8] uppercase">
                  {bankHolder}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <BrandLogo variant="dark" className="h-3.5 w-auto opacity-95" />
                <button
                  type="button"
                  tabIndex={flipped ? -1 : 0}
                  onClick={toggleFlip}
                  aria-label="Lihat sisi belakang kartu"
                  className="rounded-md inline-flex items-center gap-1 border border-[#d4af37]/30 bg-black/45 px-2 py-1 font-mono text-[10px] text-[#f3d16c] hover:border-[#f3d16c]/65 hover:bg-[#d4af37]/15 transition-colors cursor-pointer"
                >
                  <RotateCw aria-hidden="true" className="size-3" />
                  <span>Balik</span>
                </button>
              </div>
            </div>
          </div>

          {/* BACK FACE */}
          <div
            aria-hidden={!flipped}
            className={`rounded-xl absolute inset-0 flex flex-col justify-between overflow-hidden border border-[#d4af37]/45 bg-gradient-to-br from-[#0e0c08] via-[#090806] to-[#050505] text-white shadow-[0_22px_52px_-18px_rgba(0,0,0,0.85)] [backface-visibility:hidden] [transform:rotateY(180deg)] ${
              flipped ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
          >
            {/* Magnetic Security Stripe */}
            <div className="mt-4">
              <div className="h-9 w-full border-y border-[#d4af37]/30 bg-gradient-to-r from-[#17140d] via-[#262013] to-[#14110b] flex items-center justify-between px-5">
                <span className="font-mono text-[10px] tracking-[0.16em] text-[#d4af37]/80">
                  OFFICIAL STUDIO ACCOUNT
                </span>
                <span className="font-mono text-[10px] text-[#f3d16c]/75">
                  {isBca ? 'BCA · 014' : bankName}
                </span>
              </div>
            </div>

            {/* Center Verification & Signature Panel */}
            <div className="px-5 sm:px-6 space-y-2.5">
              <div className="rounded-md flex items-center justify-between gap-3 border border-[#d4af37]/25 bg-black/50 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] text-[#d4af37]/80">
                    a.n. {bankHolder}
                  </p>
                  <p className="font-mono text-sm font-semibold tabular-nums text-[#fff6d6]">
                    {formatAccountGroups(bankAccount)}
                  </p>
                </div>
                <BrandLogo variant="dark" className="h-3.5 w-auto shrink-0 opacity-90" />
              </div>
              <p className="text-[11px] leading-relaxed text-zinc-400">
                Pastikan nama penerima <strong className="text-[#f3d16c]">{bankHolder}</strong> sesuai sebelum konfirmasi transfer di halaman Lacak.
              </p>
            </div>

            {/* Back Bottom Interactive Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#d4af37]/20 px-5 sm:px-6 py-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  tabIndex={flipped ? 0 : -1}
                  onClick={handleCopy}
                  className="rounded-md inline-flex items-center gap-1.5 border border-[#d4af37]/45 bg-[#d4af37]/15 px-3 py-1.5 text-[11px] font-medium text-[#fce8a6] hover:bg-[#d4af37]/28 transition-colors cursor-pointer"
                >
                  {copied ? <Check className="size-3 text-[var(--success-fg)]" /> : <Copy className="size-3" />}
                  <span>{copied ? 'Disalin' : 'Salin Rekening'}</span>
                </button>
                <AppLink
                  href="/lacak"
                  tabIndex={flipped ? 0 : -1}
                  onClick={(e) => e.stopPropagation()}
                  className="rounded-md inline-flex items-center gap-1 border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-medium text-zinc-200 hover:border-zinc-500 hover:text-white transition-colors"
                >
                  <span>Konfirmasi</span>
                  <ArrowUpRight className="size-3" />
                </AppLink>
              </div>

              <button
                type="button"
                tabIndex={flipped ? 0 : -1}
                onClick={toggleFlip}
                aria-label="Kembali ke sisi depan kartu"
                className="rounded-md inline-flex items-center gap-1 border border-[#d4af37]/35 bg-black/55 px-2.5 py-1.5 font-mono text-[10px] text-[#f3d16c] hover:bg-[#d4af37]/15 transition-colors cursor-pointer"
              >
                <RotateCw aria-hidden="true" className="size-3" />
                <span>Depan</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
