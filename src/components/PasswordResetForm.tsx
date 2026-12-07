"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import {
  confirmCustomerPasswordReset,
  requestCustomerPasswordReset,
  type ResetState,
} from "@/app/actions";
import { PasswordField } from "@/components/PasswordField";

export function PasswordResetForm() {
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [requestState, requestAction, requestPending] = useActionState<ResetState, FormData>(
    requestCustomerPasswordReset,
    null,
  );
  const [confirmState, confirmAction, confirmPending] = useActionState<ResetState, FormData>(
    confirmCustomerPasswordReset,
    null,
  );

  useEffect(() => {
    if (requestState?.ok) setStep("confirm");
  }, [requestState?.ok]);

  if (step === "request") {
    return (
      <form action={requestAction} className="grid gap-4">
        <div>
          <p className="eyebrow mb-1">Pulihkan akun</p>
          <p className="text-sm text-mute">Kode OTP dikirim ke WhatsApp yang terdaftar.</p>
        </div>
        <label className="block">
          <span className="label">Email akun</span>
          <input
            name="email"
            type="email"
            autoComplete="email"
            className="input"
            required
            placeholder="nama@email.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        {requestState?.error && (
          <p role="alert" className="text-xs text-danger">{requestState.error}</p>
        )}
        {requestState?.ok && (
          <p role="status" className="text-xs text-[var(--text-2)]">{requestState.ok}</p>
        )}
        <button type="submit" disabled={requestPending} className="btn btn-primary !h-12 text-sm">
          {requestPending ? "Mengirim kode…" : "Kirim kode OTP"}
        </button>
        <Link href="/masuk" className="inline-flex min-h-12 items-center text-sm text-mute underline underline-offset-4 hover:text-[var(--accent)]">
          Kembali ke masuk
        </Link>
      </form>
    );
  }

  return (
    <form action={confirmAction} className="grid gap-4">
      <input type="hidden" name="email" value={email} />
      <div>
        <p className="eyebrow mb-1">Verifikasi kode</p>
        <p className="text-sm text-mute">
          Masukkan kode 6 digit yang dikirim ke WhatsApp, lalu buat password baru.
        </p>
      </div>
      <label className="block">
        <span className="label">Kode OTP</span>
        <input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          className="input"
          required
          placeholder="000000"
        />
      </label>
      <label className="block">
        <span className="label">Password baru</span>
        <PasswordField
          name="password"
          autoComplete="new-password"
          required
          minLength={8}
          placeholder="Minimal 8 karakter"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          showStrength
        />
      </label>
      <label className="block">
        <span className="label">Konfirmasi password</span>
        <PasswordField
          name="confirm"
          autoComplete="new-password"
          required
          minLength={8}
          placeholder="Ulangi password baru"
        />
      </label>
      {confirmState?.error && (
        <p role="alert" className="text-xs text-danger">{confirmState.error}</p>
      )}
      <button type="submit" disabled={confirmPending} className="btn btn-primary !h-12 text-sm">
        {confirmPending ? "Memverifikasi…" : "Simpan password baru"}
      </button>
      <button
        type="button"
        onClick={() => setStep("request")}
        className="min-h-12 text-sm text-mute underline underline-offset-4 hover:text-[var(--accent)]"
      >
        Minta kode baru
      </button>
    </form>
  );
}
