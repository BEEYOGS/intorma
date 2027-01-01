import { copyText, copyFailureMessage } from '../../lib/clipboard';
import { formatAccountGroups } from '../../lib/account-format';
import { BCA_CARD_WIDTH_PX } from '../../lib/bca-card-size';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowUpRight, Check, Copy, RotateCw, ShieldCheck } from './d2-icons';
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
const TILT_RANGE_X = 12;
const TILT_RANGE_Y = 16;
// Parameter fisika spring: kekakuan dan redaman (ζ < 1 memberi sedikit pantulan).
const TILT_STIFFNESS = 170;
const TILT_DAMPING = 14;
const FLIP_STIFFNESS = 120;
const FLIP_DAMPING = 13;
const SUBSTEPS = 4;

/*
 * Kartu selalu ditata pada ukuran fisik 8,7 x 5,5 cm lalu diskalakan
 * proporsional lewat `zoom` tata letak (bukan transform pada bingkai):
 *   - kartu pembayaran (slot maks 8,7 cm): skala <= 1, mengecil saat kontainer sempit;
 *   - panggung beranda (slot maks 11,6 cm): skala naik maksimal 4/3 = 1,3333.
 * `zoom` merasterisasi ulang teks dan logo pada ukuran akhir sehingga tetap
 * tajam; transform scale pada bingkai 8,7 cm memperbesar bitmap 1x (buram).
 * Peramban lama tanpa `zoom` memakai transform sebagai cadangan di CSS.
 */
const HOME_STAGE_SCALE = 11.6 / 8.7;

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

/**
 * Tanda jaringan Mastercard dekoratif (dua lingkaran + wordmark), mengikuti
 * referensi kartu hitam Mastercard dari pemilik produk.
 */
function MastercardMark() {
  return (
    <svg
      role="img"
      aria-label="Mastercard"
      viewBox="0 0 64 42"
      fill="none"
      className="bca-mastercard shrink-0"
    >
      <circle cx="23" cy="16" r="11" fill="#eb001b" />
      <circle cx="37" cy="16" r="11" fill="#f79e1b" />
      <path d="M30 7.515A11 11 0 0 1 30 24.485A11 11 0 0 1 30 7.515Z" fill="#ff5f00" />
      <text
        x="30"
        y="38.2"
        textAnchor="middle"
        fill="#ffffff"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
        fontSize="10.4"
        fontWeight="700"
        letterSpacing="-0.25"
      >
        mastercard
      </text>
      <text
        x="61"
        y="37.2"
        textAnchor="middle"
        fill="rgba(255,255,255,0.65)"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
        fontSize="3.6"
      >
        ®
      </text>
    </svg>
  );
}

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
  const frontFlipRef = useRef<HTMLButtonElement>(null);
  const backFlipRef = useRef<HTMLButtonElement>(null);
  const flipInteractedRef = useRef(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const springsRef = useRef({ rotX: newSpring(), rotY: newSpring(), flip: newSpring() });
  const runningRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});

  const isBca = bankName.toLowerCase().includes('bca');
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const chipGradientId = `bca-chip-${uid}`;
  const chipAccentId = `bca-chip-accent-${uid}`;

  // Skala = lebar slot / lebar fisik kartu. Kartu pembayaran (slot maks 8,7 cm)
  // tidak pernah diperbesar melewati ukuran fisik (<= 1). Panggung beranda
  // (slot maks 11,6 cm) boleh diperbesar proporsional sampai 4/3.
  useIsoLayoutEffect(() => {
    const slot = slotRef.current;
    if (!slot) return;
    const isHomeStage = !!slot.closest('.bca-home-card');
    const measure = () => {
      const width = slot.getBoundingClientRect().width;
      const next =
        width > 0
          ? isHomeStage
            ? Math.min(HOME_STAGE_SCALE, width / BCA_CARD_WIDTH_PX)
            : Math.min(1, width / BCA_CARD_WIDTH_PX)
          : 1;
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

  // Pindahkan fokus ke tombol balik di sisi yang baru terlihat agar pengguna
  // keyboard tidak kehilangan posisi setelah kartu berputar.
  useEffect(() => {
    if (!flipInteractedRef.current) return;
    const target = flipped ? backFlipRef.current : frontFlipRef.current;
    target?.focus({ preventScroll: true });
  }, [flipped]);

  useEffect(
    () => () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    },
    [],
  );

  const handleCopy = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const result = await copyText(bankAccount);
    if (result.ok) {
      setCopied(true);
      showToast(`Nomor rekening ${bankAccount} disalin.`, 'success');
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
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
        `radial-gradient(340px circle at ${px * 100}% ${py * 100}%, rgba(255,255,255,0.14), rgba(255,255,255,0.04) 40%, transparent 72%)`;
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
    flipInteractedRef.current = true;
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
        style={Math.abs(scale - 1) > 0.0005 ? ({ zoom: scale } as React.CSSProperties) : undefined}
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
              className={`bca-face bca-face-front justify-between ${
                flipped ? 'pointer-events-none' : 'pointer-events-auto'
              }`}
            >
              <div
                ref={sheenRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200"
              />

              {/* Front Top Row: studio mark + bank mark */}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <BrandLogo variant="dark" className="bca-brand-front" />
                <div className="flex shrink-0 items-center gap-2">
                  {!isBca && (
                    <span className="bca-bank-name font-display font-bold text-white">
                      {bankName}
                    </span>
                  )}
                  <BankLogo bank={bankName} className="bca-bank-logo" />
                  {isBca && (
                    <span className="bca-bank-code rounded-[4px] border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono font-medium tracking-[0.1em] text-white/75">
                      KODE 014
                    </span>
                  )}
                </div>
              </div>

              {/* Chip + Contactless + Status */}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 46 34"
                  fill="none"
                  className="bca-chip shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
                >
                  <defs>
                    <linearGradient
                      id={chipGradientId}
                      x1="0"
                      y1="0"
                      x2="46"
                      y2="34"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop offset="0%" stopColor="#ffecad" />
                      <stop offset="48%" stopColor="#f5c542" />
                      <stop offset="100%" stopColor="#c88a12" />
                    </linearGradient>
                    <linearGradient
                      id={chipAccentId}
                      x1="18.5"
                      y1="17"
                      x2="27.5"
                      y2="17"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop offset="0%" stopColor="#eb001b" />
                      <stop offset="100%" stopColor="#f5c542" />
                    </linearGradient>
                  </defs>
                  <rect
                    x="1.5"
                    y="1.5"
                    width="43"
                    height="31"
                    rx="7"
                    fill="#121214"
                    stroke={`url(#${chipGradientId})`}
                    strokeWidth="2.2"
                  />
                  <rect
                    x="7.5"
                    y="8"
                    width="31"
                    height="18"
                    rx="3.5"
                    stroke="#e4e4e7"
                    strokeOpacity="0.9"
                    strokeWidth="1.35"
                  />
                  <rect
                    x="18.5"
                    y="12"
                    width="9"
                    height="10"
                    rx="2"
                    stroke={`url(#${chipAccentId})`}
                    strokeWidth="1.6"
                  />
                  <path
                    d="M7.5 14.5H18.5M7.5 19.5H18.5M27.5 14.5H38.5M27.5 19.5H38.5M13 8V11.5M33 8V11.5M13 22.5V26M33 22.5V26"
                    stroke="#e4e4e7"
                    strokeOpacity="0.9"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                </svg>

                <div className="flex items-center gap-2">
                  <p className="bca-status flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-white/75">
                    <ShieldCheck
                      aria-hidden="true"
                      className="bca-status-icon shrink-0 text-[#6bd586]"
                    />
                    <span>Terverifikasi</span>
                    <span aria-hidden="true" className="text-white/25">
                      ·
                    </span>
                    <span>BI-FAST</span>
                    <span aria-hidden="true" className="text-white/25">
                      ·
                    </span>
                    <span>IDR</span>
                  </p>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    className="bca-contactless text-white/70"
                  >
                    <path
                      d="M6.5 15.5a6.5 6.5 0 0 0 0-7"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                    />
                    <path
                      d="M10 17.5a10 10 0 0 0 0-11"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                    />
                    <path
                      d="M13.5 19.5a13.5 13.5 0 0 0 0-15"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>

              {/* Front Center: Account Number + Copy */}
              <div className="relative z-10">
                <p className="bca-kicker mb-1.5 font-mono uppercase text-white/50">
                  Nomor Rekening {bankName}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <p className="bca-account-number min-w-0 whitespace-nowrap bg-gradient-to-b from-white via-[#f4f4f5] to-[#b8bcc8] bg-clip-text font-mono font-semibold text-transparent drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] tabular-nums">
                    {formatAccountGroups(bankAccount)}
                  </p>

                  <button
                    type="button"
                    tabIndex={flipped ? -1 : 0}
                    onClick={handleCopy}
                    aria-label={copyLabel}
                    className={`bca-copy-button inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[6px] border px-3 text-[11px] font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 ${
                      copied
                        ? 'border-emerald-300/60 bg-emerald-400/20 text-emerald-100'
                        : 'border-white/25 bg-white/[0.12] text-white backdrop-blur-sm hover:border-white/50 hover:bg-white/[0.22]'
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check aria-hidden="true" className="size-3.5 text-[#6bd586]" />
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

              {/* Front Bottom: Holder + Flip + Mastercard mark */}
              <div className="relative z-10 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-2">
                <div className="min-w-0">
                  <p className="bca-owner-label font-mono uppercase text-white/45">
                    Pemilik Rekening
                  </p>
                  <p className="bca-owner-name mt-0.5 truncate font-display font-semibold uppercase text-white">
                    {bankHolder}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  <button
                    ref={frontFlipRef}
                    type="button"
                    tabIndex={flipped ? -1 : 0}
                    onClick={toggleFlip}
                    aria-label="Balik kartu, lihat sisi belakang"
                    className="bca-flip-button inline-flex h-11 cursor-pointer items-center gap-1 rounded-[6px] border border-white/15 bg-white/[0.05] px-2.5 font-mono text-white/80 transition-all duration-200 hover:border-white/35 hover:bg-white/[0.12] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
                  >
                    <RotateCw aria-hidden="true" className="size-3" />
                    <span>Balik</span>
                  </button>
                  <MastercardMark />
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
              {/* Header / magnetic stripe */}
              <div className="bca-back-stripe flex w-full items-center justify-between border-b border-white/10 bg-gradient-to-r from-[#050506] via-[#18181b] to-[#050506]">
                <span className="bca-back-kicker font-mono uppercase tracking-[0.13em] text-white/60">
                  Rekening Resmi Studio
                </span>
                <span className="bca-back-code font-mono tracking-[0.04em] text-white/70">
                  {isBca ? 'BCA · 014' : bankName}
                </span>
              </div>

              {/* Center Verification & Signature Panel */}
              <div className="bca-back-body flex min-h-0 flex-1 flex-col justify-center gap-1.5">
                <div className="bca-back-panel relative flex items-center justify-between gap-2 overflow-hidden rounded-lg border border-white/10 bg-[#0a0a0c]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_26px_-20px_rgba(0,0,0,0.95)]">
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-gradient-to-b from-[#f5c542] via-white/40 to-transparent"
                  />
                  <div className="min-w-0 pl-1">
                    <p className="bca-back-holder truncate font-mono text-white/55">
                      a.n. {bankHolder}
                    </p>
                    <p className="bca-back-account mt-1.5 font-mono font-semibold text-white tabular-nums">
                      {formatAccountGroups(bankAccount)}
                    </p>
                  </div>
                  <BrandLogo variant="dark" className="bca-brand-back shrink-0 opacity-90" />
                </div>
                <p className="bca-hint flex items-start gap-1.5 text-white/60">
                  <ShieldCheck
                    aria-hidden="true"
                    className="bca-hint-icon mt-[1px] shrink-0 text-white/65"
                  />
                  <span>
                    Pastikan nama penerima{' '}
                    <strong className="font-semibold text-white">{bankHolder}</strong> sesuai, lalu
                    konfirmasi di halaman Lacak.
                  </span>
                </p>
              </div>

              {/* Back Bottom Interactive Actions */}
              <div className="bca-back-actions flex items-center justify-between gap-2 border-t border-white/10">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={flipped ? 0 : -1}
                    onClick={handleCopy}
                    aria-label={copyLabel}
                    className="bca-back-action inline-flex h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-white/20 bg-white/[0.06] px-2.5 font-medium text-white/85 transition-colors hover:border-white/40 hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
                  >
                    {copied ? (
                      <Check aria-hidden="true" className="size-3 text-emerald-300" />
                    ) : (
                      <Copy aria-hidden="true" className="size-3" />
                    )}
                    <span>{copied ? 'Disalin' : 'Salin'}</span>
                  </button>
                  <AppLink
                    href="/lacak"
                    tabIndex={flipped ? 0 : -1}
                    className="bca-back-action inline-flex h-11 items-center gap-1 whitespace-nowrap rounded-full border border-white/80 bg-[#f4f4f5] px-3 font-semibold text-[#09090b] shadow-[0_8px_20px_-10px_rgba(0,0,0,0.9)] transition-colors hover:border-white hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
                  >
                    <span>Konfirmasi</span>
                    <ArrowUpRight aria-hidden="true" className="size-3" />
                  </AppLink>
                </div>

                <button
                  ref={backFlipRef}
                  type="button"
                  tabIndex={flipped ? 0 : -1}
                  onClick={toggleFlip}
                  aria-label="Depan kartu, kembali ke sisi depan"
                  className="bca-back-action bca-flip-button inline-flex h-11 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-white/15 bg-black/25 px-2.5 font-mono text-white/70 transition-colors hover:border-white/35 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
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
