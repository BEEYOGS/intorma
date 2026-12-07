"use client";

import { useActionState, useState } from "react";
import {
  changeCustomerPassword,
  logoutCustomerEverywhere,
  type ActionResult,
} from "@/app/actions";
import { PasswordField } from "@/components/PasswordField";

export function SecurityForm() {
  const [newPassword, setNewPassword] = useState("");
  const [passwordState, passwordAction, passwordPending] = useActionState<ActionResult, FormData>(
    changeCustomerPassword,
    null,
  );
  const [sessionState, sessionAction, sessionPending] = useActionState<ActionResult, FormData>(
    logoutCustomerEverywhere,
    null,
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
      <form action={passwordAction} className="grid gap-4">
        <div>
          <p className="eyebrow mb-1">Kata sandi</p>
          <p className="text-sm text-mute">Minimal 8 karakter. Sesi di perangkat lain akan dicabut.</p>
        </div>
        <label className="block">
          <span className="label">Password saat ini</span>
          <PasswordField name="current" autoComplete="current-password" required maxLength={128} className="input mt-1.5" />
        </label>
        <label className="block">
          <span className="label">Password baru</span>
          <PasswordField
            name="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            showStrength
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            className="input mt-1.5"
          />
        </label>
        <label className="block">
          <span className="label">Ulangi password baru</span>
          <PasswordField
            name="confirm"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            className="input mt-1.5"
          />
        </label>
        {passwordState?.error && <p role="alert" className="text-xs text-danger">{passwordState.error}</p>}
        <div>
          <button type="submit" disabled={passwordPending} className="btn btn-primary min-h-12 px-4 text-sm">
            {passwordPending ? "Menyimpan…" : "Ubah password"}
          </button>
        </div>
      </form>

      <form action={sessionAction} className="grid gap-4 lg:border-l lg:border-[var(--border)] lg:pl-8">
        <div>
          <p className="eyebrow mb-1">Perangkat</p>
          <p className="text-sm text-mute">
            Cabut semua sesi aktif, termasuk perangkat yang pernah menyimpan kode masuk portal.
          </p>
        </div>
        <label className="block">
          <span className="label">Password saat ini</span>
          <PasswordField name="current" autoComplete="current-password" required maxLength={128} className="input mt-1.5" />
        </label>
        {sessionState?.error && <p role="alert" className="text-xs text-danger">{sessionState.error}</p>}
        <div>
          <button type="submit" disabled={sessionPending} className="btn btn-outline min-h-12 px-4 text-sm text-danger">
            {sessionPending ? "Mencabut…" : "Keluar dari semua perangkat"}
          </button>
        </div>
        <p className="text-xs leading-5 text-[var(--text-3)]">
          Tindakan ini tidak menghapus akun atau pesanan. Masuk lagi dengan password yang masih berlaku.
        </p>
      </form>
    </div>
  );
}
