"use client";

import { useActionState, useState } from "react";
import { loginCustomer, registerCustomer, type CustomerState } from "@/app/actions";
import { PasswordField } from "@/components/PasswordField";
import Link from "next/link";

export function CustomerAuthForm({ next = "/portal" }: { next?: string }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [password, setPassword] = useState("");
  const [loginState, loginAction, loginPending] = useActionState<CustomerState, FormData>(loginCustomer, null);
  const [registerState, registerAction, registerPending] = useActionState<CustomerState, FormData>(registerCustomer, null);

  return (
    <div data-motion="reveal" className="card overflow-hidden">
      <div className="grid grid-cols-2 border-b border-[var(--border)]" role="tablist" aria-label="Akun">
        {([
          ["login", "Masuk"],
          ["register", "Daftar"],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => setMode(value)}
            className={`min-h-12 text-sm font-medium transition-colors ${
              mode === value
                ? "bg-[var(--panel-2)] text-[var(--text)]"
                : "text-[var(--text-3)] hover:text-[var(--text)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="p-5 sm:p-6">
        {mode === "login" ? (
          <form action={loginAction} className="grid gap-4">
            <input type="hidden" name="next" value={next} />
            <div>
              <p className="eyebrow mb-1">Selamat datang kembali</p>
              <p className="text-sm text-mute">Masuk untuk melihat pesanan dan riwayatmu.</p>
            </div>
            <label className="block">
              <span className="label">Email</span>
              <input name="email" type="email" autoComplete="email" className="input" required placeholder="nama@email.com" />
            </label>
            <label className="block">
              <span className="label">Password</span>
              <PasswordField name="password" autoComplete="current-password" required placeholder="Minimal 8 karakter" aria-invalid={Boolean(loginState?.error)} aria-describedby={loginState?.error ? "login-error" : undefined} />
            </label>
            <Link
              href="/lupa-password"
              className="-mt-2 inline-flex min-h-12 items-center text-xs text-[var(--text-2)] underline underline-offset-4 hover:text-[var(--accent)]"
            >
              Lupa password? Pulihkan lewat WhatsApp
            </Link>
            <p className="text-xs leading-5 text-mute">
              Pesanan lama dibuka lewat tautan pribadi dari WhatsApp. Butuh penggabungan akun? Hubungi admin.
            </p>
            {loginState?.error && <p id="login-error" role="alert" className="text-xs text-danger">{loginState.error}</p>}
            <button type="submit" disabled={loginPending} className="btn btn-primary !h-12 text-sm">
              {loginPending ? "Memeriksa…" : "Masuk ke portal"}
            </button>
          </form>
        ) : (
          <form action={registerAction} className="grid gap-4">
            <input type="hidden" name="next" value={next} />
            <div>
              <p className="eyebrow mb-1">Buat akun</p>
              <p className="text-sm text-mute">Akun baru. Pesanan lama dibuka lewat tautan pribadi dari WhatsApp.</p>
            </div>
            <label className="block">
              <span className="label">Nama</span>
              <input name="name" autoComplete="name" className="input" required placeholder="Nama kamu" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">WhatsApp</span>
                <input name="wa" inputMode="tel" autoComplete="tel" className="input" required placeholder="0812 3456 7890" />
              </label>
              <label className="block">
                <span className="label">Email</span>
                <input name="email" type="email" autoComplete="email" className="input" required placeholder="nama@email.com" />
              </label>
            </div>
            <label className="block">
              <span className="label">Password</span>
              <PasswordField
                name="password"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="Minimal 8 karakter"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                showStrength
                aria-invalid={Boolean(registerState?.error)}
                aria-describedby={registerState?.error ? "register-error" : undefined}
              />
            </label>
            <p className="text-xs leading-5 text-mute">
              Pesanan lama tidak dihubungkan otomatis hanya dari nomor WhatsApp. Gunakan tautan pribadi yang kami kirim.
            </p>
            {registerState?.error && <p id="register-error" role="alert" className="text-xs text-danger">{registerState.error}</p>}
            <button type="submit" disabled={registerPending} className="btn btn-primary !h-12 text-sm">
              {registerPending ? "Membuat akun…" : "Daftar & masuk"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
