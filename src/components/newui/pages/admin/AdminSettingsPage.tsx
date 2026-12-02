import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { AdminShell } from '../../layout/AdminShell';
import { useAdminData } from './useAdminData';
import { api } from '../../../../lib/newui/api';
import { useApp } from '../../../../lib/newui/router';
import { tanggalJam } from '../../../../lib/newui/format';
import { Button } from '../../ui/Button';
import { FormField, Input, Textarea } from '../../ui/Input';
import { ErrorState, LoadingSkeleton } from '../../ui/EmptyState';
import { useToast } from '../../ui/Toast';
import type { PaymentSettings } from '../../../../lib/newui/types';

export function AdminSettingsPage() {
  const { data, loading, error, reload } = useAdminData();
  const { refreshBootstrap } = useApp();
  const { showToast } = useToast();

  const [form, setForm] = useState<PaymentSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data?.settings) {
      setForm(data.settings);
    }
  }, [data?.settings]);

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
          {/* Payment & WhatsApp Settings */}
          <form
            onSubmit={handleSave}
            className="lg:col-span-7 space-y-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6"
          >
            <div>
              <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                Rekening Transfer &amp; WhatsApp Studio
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-zinc-200 dark:border-zinc-800 pt-5">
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

            <div className="space-y-3 border-t border-zinc-200 dark:border-zinc-800 pt-5">
              <h3 className="text-xs font-medium text-zinc-500">Preferensi Operasional</h3>
              <label className="flex items-center gap-2.5 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                  className="size-4 rounded border-zinc-300 dark:border-zinc-700"
                />
                Tampilkan instruksi transfer otomatis kepada pelanggan
              </label>
              <label className="flex items-center gap-2.5 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.reminderEnabled}
                  onChange={(e) => setForm({ ...form, reminderEnabled: e.target.checked })}
                  className="size-4 rounded border-zinc-300 dark:border-zinc-700"
                />
                Aktifkan pengingat deadline pesanan
              </label>
              <label className="flex items-center gap-2.5 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.reorderEnabled}
                  onChange={(e) => setForm({ ...form, reorderEnabled: e.target.checked })}
                  className="size-4 rounded border-zinc-300 dark:border-zinc-700"
                />
                Izinkan pelanggan pesan ulang (reorder) cepat dari portal
              </label>
            </div>

            <div className="flex justify-end border-t border-zinc-200 dark:border-zinc-800 pt-4">
              <Button type="submit" loading={saving}>
                <Save className="size-3.5" />
                Simpan Pengaturan
              </Button>
            </div>
          </form>

          {/* Audit Log */}
          <section className="lg:col-span-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5">
            <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Log Aktivitas Terbaru
              </h2>
              <span className="font-mono text-xs text-zinc-500">{audits.length} entri</span>
            </div>

            <div className="mt-3 max-h-[520px] overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
              {audits.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">Belum ada catatan audit.</p>
              ) : (
                audits.map((entry) => (
                  <div key={entry.id} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                        {entry.action}
                      </span>
                      <span className="text-2xs text-zinc-400">
                        {tanggalJam(entry.created_at)}
                      </span>
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-400">
                      <span className="font-mono text-zinc-500">{entry.target}</span> â€” {entry.detail}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </AdminShell>
  );
}

