'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Layers3, RefreshCw, ShieldAlert } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { rupiah, tanggalJam } from '../../../src/lib/format';
import {
  ALLOWED_ACTIONS,
  ALLOWED_FIELDS_BY_DOMAIN,
  ALLOWED_OPERATORS,
  type BusinessRule,
  type RuleActionType,
  type RuleConflict,
  type RuleDomain,
  type RuleOperator,
} from '../../../src/lib/rule-engine';

interface V4Snapshot {
  orderItems: Array<{
    id: string;
    order_code: string;
    product_name: string;
    qty: number;
    line_total: number;
  }>;
  workOrders: Array<{
    id: string;
    spk_number: string;
    order_code: string;
    machine_code: string;
    assigned_operator: string;
    status: string;
    created_at: string;
  }>;
  customFields: Array<{
    id: string;
    entity: string;
    field_key: string;
    label: string;
    field_type: string;
    required: boolean;
  }>;
  rules: BusinessRule[];
  ruleConflicts: RuleConflict[];
}

const RULE_DOMAINS = Object.keys(ALLOWED_FIELDS_BY_DOMAIN) as RuleDomain[];

export default function AdminRulesSpkPage() {
  const [data, setData] = useState<V4Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [notice, setNotice] = useState('');

  const [woOrderCode, setWoOrderCode] = useState('');
  const [woMachine, setWoMachine] = useState('PLOTTER-1');
  const [cfKey, setCfKey] = useState('');
  const [cfLabel, setCfLabel] = useState('');
  const [ruleName, setRuleName] = useState('');
  const [ruleDomain, setRuleDomain] = useState<RuleDomain>('billing');
  const [ruleField, setRuleField] = useState<string>(
    ALLOWED_FIELDS_BY_DOMAIN.billing[1] ?? ALLOWED_FIELDS_BY_DOMAIN.billing[0],
  );
  const [ruleOp, setRuleOp] = useState<RuleOperator>('>=');
  const [ruleValue, setRuleValue] = useState('7');
  const [ruleAction, setRuleAction] = useState<RuleActionType>('create_collection_task');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/v4', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const json = (await res.json().catch(() => ({}))) as Partial<V4Snapshot> & {
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Gagal memuat (${res.status}).`);
      setData({
        orderItems: Array.isArray(json.orderItems) ? json.orderItems : [],
        workOrders: Array.isArray(json.workOrders) ? json.workOrders : [],
        customFields: Array.isArray(json.customFields) ? json.customFields : [],
        rules: Array.isArray(json.rules) ? json.rules : [],
        ruleConflicts: Array.isArray(json.ruleConflicts) ? json.ruleConflicts : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat metadata v4.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (
    payload: Record<string, unknown>,
    okMsg: string,
    onSuccess?: () => void,
  ) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/v4', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk menyimpan perubahan.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan.');
      setNotice(okMsg);
      onSuccess?.();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <NextAdminShell title="Multi-SPK, Custom Fields & Rules">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
              <Layers3 className="size-5 text-[var(--v2-text-accent)]" aria-hidden="true" />
              Multi-SPK, Custom Fields &amp; Business Rules
            </h1>
            <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
              Migrasi 0022 — aturan allowlist deterministik tanpa eval/skrip bebas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>

        {notice && (
          <div
            role="status"
            className="rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2 text-xs text-[var(--v2-success-fg)]"
          >
            {notice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2.5 text-xs text-[var(--v2-danger-fg)]"
          >
            <span>{error}</span>
            {unauthorized && (
              <Link
                href="/admin/login"
                className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
              >
                Masuk Admin
              </Link>
            )}
          </div>
        )}
        {(data?.ruleConflicts?.length ?? 0) > 0 && (
          <div
            role="alert"
            className="rounded-[6px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] p-3 text-xs text-[var(--v2-warning-fg)]"
          >
            <p className="flex items-center gap-1.5 font-semibold tabular-nums">
              <ShieldAlert className="size-4" aria-hidden="true" /> Potensi konflik rule terdeteksi (
              {data?.ruleConflicts.length})
            </p>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-3 p-5 text-xs">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              Work Orders (Multi-SPK)
            </h2>
            <div className="flex flex-wrap gap-2">
              <input
                value={woOrderCode}
                onChange={(e) => setWoOrderCode(e.target.value)}
                placeholder="Kode order"
                className="oc-input h-10 min-w-[120px] flex-1 rounded-[4px] px-3 font-mono text-xs"
              />
              <input
                value={woMachine}
                onChange={(e) => setWoMachine(e.target.value)}
                placeholder="Mesin"
                className="oc-input h-10 min-w-[120px] flex-1 rounded-[4px] px-3 font-mono text-xs"
              />
              <button
                type="button"
                disabled={busy || !woOrderCode.trim()}
                onClick={() =>
                  void submit(
                    { kind: 'work_order', orderCode: woOrderCode.trim(), machineCode: woMachine },
                    'SPK baru dibuat.',
                    () => setWoOrderCode(''),
                  )
                }
                className="oc-btn oc-btn-contrast min-h-10 rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50"
              >
                Buat SPK
              </button>
            </div>
            {(data?.workOrders ?? []).length === 0 ? (
              <p className="text-[var(--v2-text-faint)]">
                {loading ? 'Memuat SPK…' : 'Belum ada work order.'}
              </p>
            ) : (
              (data?.workOrders ?? []).slice(0, 12).map((wo) => (
                <div
                  key={wo.id}
                  className="border-t-[0.5px] border-[var(--v2-border-muted)] pt-2 font-mono tabular-nums text-[var(--v2-text-muted)]"
                >
                  <span className="text-[var(--v2-text-base)]">{wo.spk_number}</span> ·{' '}
                  {wo.order_code} · {wo.machine_code} ({wo.status}) · {tanggalJam(wo.created_at)}
                </div>
              ))
            )}
          </section>

          <section className="oc-card space-y-3 p-5 text-xs">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              Order Items &amp; Custom Fields
            </h2>
            <div className="flex flex-wrap gap-2">
              <input
                value={cfKey}
                onChange={(e) => setCfKey(e.target.value)}
                placeholder="field_key"
                className="oc-input h-10 min-w-[110px] flex-1 rounded-[4px] px-3 font-mono text-xs"
              />
              <input
                value={cfLabel}
                onChange={(e) => setCfLabel(e.target.value)}
                placeholder="Label"
                className="oc-input h-10 min-w-[120px] flex-1 rounded-[4px] px-3 text-xs"
              />
              <button
                type="button"
                disabled={busy || !cfKey.trim() || !cfLabel.trim()}
                onClick={() =>
                  void submit(
                    {
                      kind: 'custom_field',
                      entity: 'order',
                      field_key: cfKey.trim().toLowerCase(),
                      label: cfLabel.trim(),
                      field_type: 'text',
                      required: false,
                    },
                    'Custom field dibuat.',
                    () => {
                      setCfKey('');
                      setCfLabel('');
                    },
                  )
                }
                className="oc-btn oc-btn-contrast min-h-10 rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50"
              >
                Tambah Field
              </button>
            </div>
            {(data?.orderItems ?? []).slice(0, 6).map((it) => (
              <div
                key={it.id}
                className="flex justify-between border-t-[0.5px] border-[var(--v2-border-muted)] pt-2 text-[var(--v2-text-muted)]"
              >
                <span>
                  {it.order_code} · {it.product_name} ×{it.qty}
                </span>
                <span className="font-mono tabular-nums text-[var(--v2-text-base)]">
                  {rupiah(it.line_total)}
                </span>
              </div>
            ))}
            {(data?.customFields ?? []).length === 0 ? (
              <p className="text-[var(--v2-text-faint)]">
                {loading ? 'Memuat custom fields…' : 'Belum ada custom field.'}
              </p>
            ) : (
              (data?.customFields ?? []).map((cf) => (
                <div
                  key={cf.id}
                  className="border-t-[0.5px] border-[var(--v2-border-muted)] pt-2 font-mono text-[var(--v2-text-muted)]"
                >
                  {cf.entity}.{cf.field_key} — {cf.label} ({cf.field_type})
                </div>
              ))
            )}
          </section>

          <section className="oc-card space-y-3 p-5 text-xs lg:col-span-2">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              Business Rules Allowlist
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-6">
              <input
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                placeholder="Nama rule"
                className="oc-input h-10 rounded-[4px] px-3 text-xs sm:col-span-2"
              />
              <Select
                aria-label="Domain"
                value={ruleDomain}
                onChange={(e) => {
                  const d = e.target.value as RuleDomain;
                  setRuleDomain(d);
                  setRuleField(ALLOWED_FIELDS_BY_DOMAIN[d][0]);
                }}
              >
                {RULE_DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Field"
                value={ruleField}
                onChange={(e) => setRuleField(e.target.value)}
              >
                {ALLOWED_FIELDS_BY_DOMAIN[ruleDomain].map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Operator"
                value={ruleOp}
                onChange={(e) => setRuleOp(e.target.value as RuleOperator)}
              >
                {ALLOWED_OPERATORS.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </Select>
              <input
                value={ruleValue}
                onChange={(e) => setRuleValue(e.target.value)}
                placeholder="Nilai"
                className="oc-input h-10 rounded-[4px] px-3 font-mono text-xs"
              />
              <Select
                aria-label="Aksi"
                value={ruleAction}
                onChange={(e) => setRuleAction(e.target.value as RuleActionType)}
              >
                {ALLOWED_ACTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Select>
              <button
                type="button"
                disabled={busy || !ruleName.trim()}
                onClick={() => {
                  const numeric = Number(ruleValue);
                  const val =
                    ruleValue === 'true'
                      ? true
                      : ruleValue === 'false'
                        ? false
                        : ruleValue.trim() !== '' && Number.isFinite(numeric)
                          ? numeric
                          : ruleValue;
                  void submit(
                    {
                      kind: 'rule',
                      rule: {
                        id: `r-${Date.now().toString(36)}`,
                        name: ruleName.trim(),
                        domain: ruleDomain,
                        trigger: `${ruleDomain}.check`,
                        priority: 50,
                        enabled: true,
                        conditions: [{ field: ruleField, operator: ruleOp, value: val }],
                        actions: [{ type: ruleAction }],
                        cooldownMinutes: 60,
                      },
                    },
                    'Business rule disimpan.',
                    () => setRuleName(''),
                  );
                }}
                className="oc-btn oc-btn-contrast min-h-10 justify-center rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50 sm:col-span-5"
              >
                Simpan Rule Allowlist
              </button>
            </div>
            {(data?.rules ?? []).length === 0 ? (
              <p className="text-[var(--v2-text-faint)]">
                {loading ? 'Memuat rules…' : 'Belum ada business rule terdaftar.'}
              </p>
            ) : (
              (data?.rules ?? []).map((r) => (
                <div
                  key={r.id}
                  className="border-t-[0.5px] border-[var(--v2-border-muted)] pt-2 font-mono text-[var(--v2-text-muted)]"
                >
                  <span className="text-[var(--v2-text-base)]">{r.name}</span> ({r.domain} · P
                  {r.priority}) → {r.actions.map((a) => a.type).join(', ')}
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
