import Link from "next/link";
import { PasswordResetForm } from "@/components/PasswordResetForm";
import { TopBar } from "@/components/TopBar";

export const metadata = { title: "Lupa password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <div className="animate-in">
      <TopBar />
      <div data-motion-stagger className="wrap grid gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-center">
        <div data-motion="reveal-left">
          <p data-motion="hero-item" className="eyebrow mb-3">Portal klien</p>
          <h1 data-motion="headline" className="display text-3xl sm:text-4xl">Lupa password? Pulihkan dengan OTP.</h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-[var(--text-2)]">
            Masukkan email akun. Kami kirim kode 6 digit ke nomor WhatsApp yang tersimpan, lalu kamu
            bisa membuat password baru. Kode berlaku 10 menit dan hanya bisa dipakai sekali.
          </p>
          <p className="mt-8 text-sm text-mute">
            Ingat password?{" "}
            <Link href="/masuk" className="inline-flex min-h-12 items-center gap-1 text-[var(--text)] underline underline-offset-4 hover:text-[var(--accent)]">
              Masuk ke portal
            </Link>
          </p>
        </div>
        <div data-motion="reveal-right" className="card p-5 sm:p-6">
          <PasswordResetForm />
        </div>
      </div>
    </div>
  );
}
