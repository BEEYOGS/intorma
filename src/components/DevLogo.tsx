/** Logo resmi in.torma.dev untuk navigasi. Teks tidak dirender dua kali. */
export function DevLogo({ className = "" }: { className?: string }) {
  return (
    <picture className={className}>
      <source media="(prefers-color-scheme: light)" srcSet="/brand/intorma-dev-black.svg" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/intorma-dev-white.svg" alt="intorma.dev" className="w-24 max-w-full" />
    </picture>
  );
}
