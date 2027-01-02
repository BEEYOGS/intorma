import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save, ServerCog } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { api } from '../../lib/api';
import { useApp } from '../../lib/router';
import { tanggalJam } from '../../lib/format';
import { maskPhonesInText } from '../../lib/phone-mask';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select, Textarea } from '../../components/ui/Input';
import { ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import { PushNotifications } from '../../components/ui/PushNotifications';
import type { AdminIntegrationsStatus, PaymentSettings } from '../../lib/types';

function GatewayStatusRow({
  label,
  detail,
  badge,
  ok,
}: {
  label: string;
  detail: string;
  badge: string;
  ok: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5 text-xs">
      <div className="min-w-0">
        <p className="font-medium text-[var(--v2-text-base)]">{label}</p>
        <p className="mt-0.5 text-[var(--v2-text-muted)] truncate">{detail}</p>
      </div>
      <span
        className={`shrink-0 font-mono text-[11px] font-medium ${
          ok ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-text-muted)]'
        }`}
      >
        {badge}
      </span>
    </div>
  );
}

/** Ubah kata sandi admin dari dalam aplikasi (spesifikasi §2). */
function AdminPasswordCard({ envManaged }: { envManaged: boolean }) {
  const { showToast } = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (next.length < 8) {
      setError('Password baru minimal 8 karakter.');
      return;
    }
    if (next !== confirm) {
      setError('Konfirmasi password belum sama dengan password baru.');
      return;
    }
    setSaving(true);
    try {
      await api.adminChangePassword(current, next);
      showToast('Kata sandi diperbarui. Pakai password baru saat masuk berikutnya.', 'success');
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah kata sandi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-5">
      <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">Kata Sandi Admin</h2>
      <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
        Minimal 8 karakter. Sesi yang sedang terbuka tetap aktif sampai Anda keluar sendiri.
      </p>
      {envManaged ? (
        <p
          role="status"
          className="mt-3 rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] p-3 text-xs text-[var(--v2-warning-fg)]"
        >
          Password aktif berasal dari variabel <code>ADMIN_PASSWORD</code> di hosting, jadi tidak
          bisa diubah dari sini. Ubah di dashboard hosting lalu deploy ulang, atau hapus variabel
          itu agar aplikasi memakai password akun di database.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-3">
          <FormField id="pwd-current" label="Password saat ini" required>
            <Input
              id="pwd-current"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              required
            />
          </FormField>
          <FormField id="pwd-next" label="Password baru" required>
            <Input
              id="pwd-next"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              required
            />
          </FormField>
          <FormField id="pwd-confirm" label="Ulangi password baru" required>
            <Input
              id="pwd-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </FormField>
          {error && (
            <p role="alert" className="text-xs text-[var(--v2-danger-fg)] sm:col-span-3">
              {error}
            </p>
          )}
          <div className="sm:col-span-3">
            <Button type="submit" variant="secondary" size="sm" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan password baru'}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

function AdminUserRolesCard() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<Array<{ username: string; label: string; active: boolean; roles: string[]; lastLoginAt: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [savingUser, setSavingUser] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newRole, setNewRole] = useState<'ADMIN' | 'DESIGNER' | 'PRODUCTION' | 'INVENTORY_QC' | 'FIELD_TEAM'>('ADMIN');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.adminUsers();
      setUsers(res.users || []);
      setForbidden(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat user admin.';
      setError(msg);
      if (/akses ditolak|forbidden|403/i.test(msg)) setForbidden(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const toggleRole = async (username: string, role: string, currentRoles: string[]) => {
    const has = currentRoles.includes(role);
    const next = has ? currentRoles.filter((r) => r !== role) : [...currentRoles, role];
    setSavingUser(username);
    try {
      await api.adminSetUserRoles(username, next);
      showToast(`Role ${username} diperbarui.`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan role.', 'error');
    } finally {
      setSavingUser(null);
    }
  };


  const createUser = async () => {
    if (!newUsername.trim() || newPassword.length < 8) {
      showToast('Username dan password (min 8 karakter) wajib diisi.', 'error');
      return;
    }
    setCreating(true);
    try {
      await api.adminCreateUser({ username: newUsername.trim(), password: newPassword, label: newLabel.trim(), roles: [newRole] });
      showToast(`Akun ${newUsername.trim()} dibuat.`, 'success');
      setNewUsername('');
      setNewPassword('');
      setNewLabel('');
      setNewRole('ADMIN');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat akun.', 'error');
    } finally {
      setCreating(false);
    }
  };
  const roleOptions = ['OWNER', 'ADMIN', 'DESIGNER', 'PRODUCTION', 'INVENTORY_QC', 'FIELD_TEAM'] as const;

  return (
    <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-5">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--v2-border-base)] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">User & Role Admin</h2>
          <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Akses OWNER. Role menentukan workspace dan izin server-side.</p>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
          Muat Ulang
        </Button>
      </div>
      {forbidden ? (
        <p role="status" className="mt-4 rounded-md border border-[var(--v2-border-base)] p-3 text-xs text-[var(--v2-text-muted)]">
          Hanya OWNER yang dapat mengelola akun dan role admin.
        </p>
      ) : (
      <>
      <div className="mt-4 rounded-md border border-[var(--v2-border-base)] p-3">
        <p className="text-xs font-medium text-[var(--v2-text-base)]">Tambah akun divisi</p>
        <p className="mt-1 text-[11px] text-[var(--v2-text-muted)]">Hanya mode database. Password diisi pemilik, tidak disimpan di repo.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Input aria-label="Label akun" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Label (mis. Desainer)" />
          <Input aria-label="Username" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} placeholder="Username" />
          <Input aria-label="Password akun baru" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} type="password" placeholder="Password (min 8)" />
          <Select aria-label="Role akun" value={newRole} onChange={(e) => setNewRole(e.target.value as typeof newRole)}>
            <option value="ADMIN">ADMIN</option>
            <option value="DESIGNER">DESIGNER</option>
            <option value="PRODUCTION">PRODUCTION</option>
            <option value="INVENTORY_QC">INVENTORY_QC</option>
            <option value="FIELD_TEAM">FIELD_TEAM</option>
          </Select>
        </div>
        <div className="mt-3">
          <Button type="button" variant="secondary" size="sm" onClick={() => void createUser()} disabled={creating}>
            {creating ? 'Membuat...' : 'Buat akun'}
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="py-4 text-xs text-[var(--v2-text-muted)]">Memuat akun admin...</p>
      ) : error ? (
        <p className="py-4 text-xs text-[var(--v2-danger-fg)]">{error}</p>
      ) : users.length === 0 ? (
        <p className="py-4 text-xs text-[var(--v2-text-muted)]">Belum ada akun admin di database (mode lokal/single-admin).</p>
      ) : (
        <div className="mt-3 space-y-3">
          {users.map((user) => (
            <div key={user.username} className="rounded-md border border-[var(--v2-border-base)] p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-[var(--v2-text-base)]">{user.label || user.username}</p>
                  <p className="text-xs text-[var(--v2-text-muted)]">@{user.username}{user.active ? '' : ' · nonaktif'}</p>
                </div>
                {savingUser === user.username ? <span className="text-[11px] text-[var(--v2-text-muted)]">Menyimpan...</span> : null}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {roleOptions.map((role) => {
                  const active = user.roles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      disabled={savingUser === user.username}
                      onClick={() => void toggleRole(user.username, role, user.roles)}
                      className={`rounded-[4px] border-[0.5px] px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-text-accent)]'
                          : 'border-[var(--v2-border-base)] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      </>
      )}
    </section>
  );
}

export function AdminSettingsPage() {
  const { data, loading, error, reload } = useAdminData();
  const { refreshBootstrap } = useApp();
  const { showToast } = useToast();

  const [form, setForm] = useState<PaymentSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [integrations, setIntegrations] = useState<AdminIntegrationsStatus | null>(null);
  const [checkingGateways, setCheckingGateways] = useState(false);

  const loadIntegrations = useCallback(async (showFeedback = false) => {
    setCheckingGateways(true);
    try {
      const res = await api.adminIntegrations();
      setIntegrations(res);
      if (showFeedback) {
        showToast('Status API & gateway diperbarui.', 'success');
      }
    } catch (err) {
      if (showFeedback) {
        showToast(err instanceof Error ? err.message : 'Gagal memeriksa gateway.', 'error');
      }
    } finally {
      setCheckingGateways(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (data?.settings) {
      setForm(data.settings);
    }
  }, [data?.settings]);

  useEffect(() => {
    void loadIntegrations(false);
  }, [loadIntegrations]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      await api.adminUpdateSettings(form);
      showToast('Pengaturan studio & rekening disimpan.', 'success');
      await Promise.all([reload(), refreshBootstrap()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const audits = data?.audits ?? [];

  return (
    <AdminShell active="settings" title="Pengaturan Studio">
      {loading || !form ? (
        <LoadingSkeleton rows={5} />
      ) : error ? (
        <ErrorState description={error} onRetry={reload} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-12 flex flex-wrap items-center justify-between gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] p-4">
            <div>
              <p className="text-sm font-semibold text-[var(--v2-text-base)]">Owner Control Center (Blueprint v4)</p>
              <p className="text-xs text-[var(--v2-text-muted)]">Kelola DP minimum, kuota revisi, kapasitas harian, SLA, kebijakan payroll, dan master UMK berversi dengan audit &amp; rollback.</p>
            </div>
            <a
              href="/admin/pengaturan/control-center"
              className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-4 text-xs font-semibold"
            >
              Buka Control Center
            </a>
          </div>
          {/* Payment & WhatsApp Settings */}
          <form
            onSubmit={handleSave}
            className="lg:col-span-7 space-y-6 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-6"
          >
            <div>
              <h2 className="text-base font-semibold text-[var(--v2-text-base)]">
                Rekening Transfer &amp; WhatsApp Studio
              </h2>
              <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
                Informasi ini otomatis ditampilkan di halaman Lacak Pesanan, Nota A4, dan Footer.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField id="set-bank" label="Nama Bank">
                <Input
                  id="set-bank"
                  value={form.bankName}
                  onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                  placeholder="BCA"
                />
              </FormField>
              <FormField id="set-acc" label="Nomor Rekening">
                <Input
                  id="set-acc"
                  value={form.bankAccount}
                  onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
                  placeholder="8171700213"
                  className="font-mono"
                />
              </FormField>
            </div>

            <FormField id="set-holder" label="Nama Pemilik Rekening">
              <Input
                id="set-holder"
                value={form.bankHolder}
                onChange={(e) => setForm({ ...form, bankHolder: e.target.value })}
                placeholder="Yogi"
              />
            </FormField>

            <FormField id="set-note" label="Catatan Instruksi Pembayaran">
              <Textarea
                id="set-note"
                rows={2}
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[var(--v2-border-base)] pt-5">
              <FormField id="set-wa-num" label="Nomor WhatsApp (Format 628...)">
                <Input
                  id="set-wa-num"
                  value={form.waNumber}
                  onChange={(e) => setForm({ ...form, waNumber: e.target.value })}
                  className="font-mono"
                />
              </FormField>
              <FormField id="set-wa-disp" label="Label Tampilan WhatsApp">
                <Input
                  id="set-wa-disp"
                  value={form.waDisplay}
                  onChange={(e) => setForm({ ...form, waDisplay: e.target.value })}
                  className="font-mono"
                />
              </FormField>
            </div>

            <div className="space-y-3 border-t border-[var(--v2-border-base)] pt-5">
              <h3 className="text-xs font-medium text-[var(--v2-text-muted)]">Preferensi Operasional</h3>
              <label className="flex items-center gap-2.5 text-sm text-[var(--v2-text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                />
                Tampilkan instruksi transfer otomatis kepada pelanggan
              </label>
              <label className="flex items-center gap-2.5 text-sm text-[var(--v2-text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.reminderEnabled}
                  onChange={(e) => setForm({ ...form, reminderEnabled: e.target.checked })}
                />
                Aktifkan pengingat deadline pesanan
              </label>
              <label className="flex items-center gap-2.5 text-sm text-[var(--v2-text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.reorderEnabled}
                  onChange={(e) => setForm({ ...form, reorderEnabled: e.target.checked })}
                />
                Izinkan pelanggan pesan ulang (reorder) cepat dari portal
              </label>
            </div>

            <div className="flex justify-end border-t border-[var(--v2-border-base)] pt-4">
              <Button type="submit" loading={saving}>
                <Save className="size-3.5" />
                Simpan Pengaturan
              </Button>
            </div>
          </form>

          {/* Right column: API & Gateway Status + Audit Log */}
          <div className="lg:col-span-5 space-y-6">
            <section
              data-testid="gateway-diagnostics"
              className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--v2-border-base)] pb-3">
                <div className="flex items-center gap-2">
                  <ServerCog aria-hidden="true" className="size-4 text-[var(--v2-text-accent)]" />
                  <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                    Status API, Database &amp; Gateway
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => void loadIntegrations(true)}
                  disabled={checkingGateways}
                  className="oc-btn-neutral inline-flex cursor-pointer items-center gap-1 rounded-[4px] px-2 py-1 font-mono text-[11px] disabled:opacity-50"
                >
                  <RefreshCw className={`size-3 ${checkingGateways ? 'animate-spin' : ''}`} />
                  <span>Uji Koneksi</span>
                </button>
              </div>

              {integrations?.database && integrations?.whatsapp ? (
                <div className="mt-2 divide-y divide-[var(--v2-border-base)]">
                  <GatewayStatusRow
                    label="Database"
                    detail={
                      integrations.database.driver === 'postgres'
                        ? `Postgres · ${integrations.database.latencyMs} ms`
                        : `Lokal JSON fallback · ${integrations.database.latencyMs} ms`
                    }
                    badge={integrations.database.driver === 'postgres' ? 'POSTGRES' : 'LOKAL'}
                    ok={integrations.database.ok}
                  />
                  <GatewayStatusRow
                    label={`WhatsApp (${integrations.whatsapp.provider.toUpperCase()})`}
                    detail={
                      !integrations.whatsapp.configured
                        ? 'Atur kredensial gateway WhatsApp di environment server (OpenWA / Meta / Fonnte)'
                        : integrations.whatsapp.reachable
                          ? [
                              integrations.whatsapp.device || integrations.whatsapp.sessionStatus,
                              integrations.whatsapp.quota ? `Kuota ${integrations.whatsapp.quota}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Perangkat aktif'
                          : integrations.whatsapp.error || 'Menunggu koneksi perangkat'
                    }
                    badge={
                      integrations.whatsapp.reachable
                        ? 'TERHUBUNG'
                        : integrations.whatsapp.configured
                          ? 'SIAGA'
                          : 'OFFLINE'
                    }
                    ok={integrations.whatsapp.reachable}
                  />
                  <GatewayStatusRow
                    label="Midtrans Core API"
                    detail={
                      !integrations.midtrans.enabled
                        ? 'Mode Transfer BCA & QRIS manual. Isi MIDTRANS_SERVER_KEY untuk mengaktifkan QRIS/VA otomatis.'
                        : integrations.midtrans.mismatch
                          ? `Mismatch key (${integrations.midtrans.keyEnvironment}) vs mode (${integrations.midtrans.environment})`
                          : `Mode ${integrations.midtrans.environment} · QRIS & VA${integrations.midtrans.clientKeyConfigured ? ' · Client Key aktif' : ''} · Webhook: /api/payment/webhook`
                    }
                    badge={
                      integrations.midtrans.enabled
                        ? integrations.midtrans.mismatch
                          ? 'CEK ENV'
                          : integrations.midtrans.environment.toUpperCase()
                        : 'MANUAL'
                    }
                    ok={integrations.midtrans.enabled && !integrations.midtrans.mismatch}
                  />
                  <GatewayStatusRow
                    label="Google Drive Storage"
                    detail={
                      integrations.drive.enabled
                        ? `${integrations.drive.authMode === 'service_account' ? 'Service Account' : 'OAuth2'}${integrations.drive.folderConfigured ? ' · Folder Studio aktif' : ''}`
                        : 'Menggunakan tautan cloud & lampiran lokal'
                    }
                    badge={integrations.drive.enabled ? 'AKTIF' : 'OPSIONAL'}
                    ok={integrations.drive.enabled}
                  />
                  <GatewayStatusRow
                    label="Notifikasi Tembus"
                    detail={
                      integrations.security.vapidConfigured
                        ? `Web Push VAPID aktif · ${integrations.security.pushSubscriptions ?? 0} perangkat studio terhubung`
                        : 'Atur VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, dan VAPID_SUBJECT di Environment'
                    }
                    badge={
                      integrations.security.vapidConfigured
                        ? (integrations.security.pushSubscriptions ?? 0) > 0
                          ? `${integrations.security.pushSubscriptions} PERANGKAT`
                          : 'SIAP'
                        : 'OFFLINE'
                    }
                    ok={integrations.security.vapidConfigured}
                  />
                  <GatewayStatusRow
                    label="Keamanan & Cron"
                    detail={`URL ${integrations.siteUrl} · ${integrations.security.cronConfigured ? 'Cron terjadwal' : 'Cron lokal'} · ${integrations.security.waWebhookSecretConfigured ? 'Webhook bertanda tangan' : 'Webhook standar'}`}
                    badge={integrations.security.cronConfigured ? 'SIAP' : 'DASAR'}
                    ok={integrations.security.cronConfigured || integrations.security.adminPasswordEnabled}
                  />
                </div>
              ) : (
                <p className="py-4 text-xs text-[var(--v2-text-muted)]">Memeriksa konfigurasi gateway...</p>
              )}
            </section>

            <AdminPasswordCard
              envManaged={Boolean(integrations?.security?.adminPasswordEnabled)}
            />

            <AdminUserRolesCard />

            <PushNotifications context="admin" />

            {/* Audit Log */}
            <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-5">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--v2-border-base)] pb-3">
                <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                  Log Aktivitas Terbaru
                </h2>
                <span className="font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">{audits.length} entri</span>
              </div>

              <div className="mt-3 max-h-[380px] overflow-y-auto divide-y divide-[var(--v2-border-base)]">
                {audits.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--v2-text-muted)]">Belum ada catatan audit.</p>
                ) : (
                  audits.map((entry) => (
                    <div key={entry.id} className="py-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-medium text-[var(--v2-text-base)]">
                          {entry.action}
                        </span>
                        <span className="text-[11px] text-[var(--v2-text-muted)]">
                          {tanggalJam(entry.created_at)}
                        </span>
                      </div>
                      <p className="text-[var(--v2-text-muted)]">
                        <span className="font-mono text-[var(--v2-text-muted)]">{entry.target}</span> - {maskPhonesInText(entry.detail)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
