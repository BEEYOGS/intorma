'use client';

import { useCallback, useEffect, useState } from 'react';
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
  orderItems: Array<{ id: string; order_code: string; product_name: string; qty: number; line_total: number }>;
  workOrders: Array<{ id: string; spk_number: string; order_code: string; machine_code: string; assigned_operator: string; status: string; created_at: string }>;
  customFields: Array<{ id: string; entity: string; field_key: string; label: string; field_type: string; required: boolean }>;
  rules: BusinessRule[];
  ruleConflicts: RuleConflict[];
}

const RULE_DOMAINS = Object.keys(ALLOWED_FIELDS_BY_DOMAIN) as RuleDomain[];

export default function AdminRulesSpkPage() {
  const [data, setData] = useState<V4Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [woOrderCode, setWoOrderCode] = useState('');
  const [woMachine, setWoMachine] = useState('PLOTTER-1');
  const [cfKey, setCfKey] = useState('');
  const [cfLabel, setCfLabel] = useState('');
  const [ruleName, setRuleName] = useState('');
  const [ruleDomain, setRuleDomain] = useState<RuleDomain>('billing');
  const [ruleField, setRuleField] = useState<string>(ALLOWED_FIELDS_BY_DOMAIN.billing[1] ?? ALLOWED_FIELDS_BY_DOMAIN.billing[0]);
  const [ruleOp, setRuleOp] = useState<RuleOperator>('>=');
  const [ruleValue, setRuleValue] = useState('7');
  const [ruleAction, setRuleAction] = useState<RuleActionType>('create_collection_task');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/v4', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as V4Snapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat (${res.status}).`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat metadata v4.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (payload: Record<string, unknown>, okMsg: string) => {
    setError('');
    setNotice('');
    const res = await fetch('/api/admin/v4', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${getNextAdminToken()}` },
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal menyimpan.');
      return;
    }
    setNotice(okMsg);
    await load();
  };

  return (
    <NextAdminShell title="Multi-SPK, Custom Fields & Rules">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Layers3 className="size-5 text-[var(--accent)]" aria-hidden="true" />
              Multi-SPK, Custom Fields &amp; Business Rules
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Migrasi 0022 — aturan allowlist deterministik tanpa eval/skrip bebas.
            </p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3.5 text-xs font-medium">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>

        {notice && <p role="status" className="rounded-md border border-[var(--success)]/40 bg-[var(--success)]/10 p-3 text-xs text-[var(--success-fg)]">{notice}</p>}
        {error && <p role="alert" className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">{error}</p>}
        {(data?.ruleConflicts?.length ?? 0) > 0 && (
          <div role="alert" className="rounded-md border border-[var(--warning)]/40 bg-[var(--warning)]/10 p-3 text-xs text-[var(--warning-fg)]">
            <p className="flex items-center gap-1.5 font-semibold"><ShieldAlert className="size-4" aria-hidden="true" /> Potensi konflik rule terdeteksi ({data?.ruleConflicts.length})</p>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card space-y-3 p-5 text-xs">
            <h2 className="text-base font-semibold">Work Orders (Multi-SPK)</h2>
            <div className="flex flex-wrap gap-2">
              <input value={woOrderCode} onChange={(e) => setWoOrderCode(e.target.value)} placeholder="Kode order" className="min-h-11 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3" />
              <input value={woMachine} onChange={(e) => setWoMachine(e.target.value)} placeholder="Mesin" className="min-h-11 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3" />
              <button
                type="button"
                onClick={() => void submit({ kind: 'work_order', orderCode: woOrderCode, machineCode: woMachine }, 'SPK baru dibuat.')}
                className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-4 font-semibold text-[var(--on-accent)]"
              >
                Buat SPK
              </button>
            </div>
            {(data?.workOrders ?? []).slice(0, 12).map((wo) => (
              <div key={wo.id} className="border-t border-[var(--border)] pt-2 font-mono">
                {wo.spk_number} · {wo.order_code} · {wo.machine_code} ({wo.status}) · {tanggalJam(wo.created_at)}
              </div>
            ))}
          </section>

          <section className="card space-y-3 p-5 text-xs">
            <h2 className="text-base font-semibold">Order Items &amp; Custom Fields</h2>
            <div className="flex flex-wrap gap-2">
              <input value={cfKey} onChange={(e) => setCfKey(e.target.value)} placeholder="field_key" className="min-h-11 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono" />
              <input value={cfLabel} onChange={(e) => setCfLabel(e.target.value)} placeholder="Label" className="min-h-11 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3" />
              <button
                type="button"
                onClick={() => void submit({ kind: 'custom_field', entity: 'order', field_key: cfKey.trim().toLowerCase(), label: cfLabel, field_type: 'text', required: false }, 'Custom field dibuat.')}
                className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-4 font-semibold text-[var(--on-accent)]"
              >
                Tambah Field
              </button>
            </div>
            {(data?.orderItems ?? []).slice(0, 6).map((it) => (
              <div key={it.id} className="flex justify-between border-t border-[var(--border)] pt-2">
                <span>{it.order_code} · {it.product_name} ×{it.qty}</span>
                <span className="font-mono">{rupiah(it.line_total)}</span>
              </div>
            ))}
            {(data?.customFields ?? []).map((cf) => (
              <div key={cf.id} className="border-t border-[var(--border)] pt-2 font-mono">
                {cf.entity}.{cf.field_key} — {cf.label} ({cf.field_type})
              </div>
            ))}
          </section>

          <section className="card space-y-3 p-5 text-xs lg:col-span-2">
            <h2 className="text-base font-semibold">Business Rules Allowlist</h2>
            <div className="grid gap-2 sm:grid-cols-6">
              <input value={ruleName} onChange={(e) => setRuleName(e.target.value)} placeholder="Nama rule" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 sm:col-span-2" />
              <Select aria-label="Domain" value={ruleDomain} onChange={(e) => { const d = e.target.value as RuleDomain; setRuleDomain(d); setRuleField(ALLOWED_FIELDS_BY_DOMAIN[d][0]); }}>
                {RULE_DOMAINS.map((d) => <option key={d} value={d}>{d}</option>)}
              </Select>
              <Select aria-label="Field" value={ruleField} onChange={(e) => setRuleField(e.target.value)}>
                {ALLOWED_FIELDS_BY_DOMAIN[ruleDomain].map((f) => <option key={f} value={f}>{f}</option>)}
              </Select>
              <Select aria-label="Operator" value={ruleOp} onChange={(e) => setRuleOp(e.target.value as RuleOperator)}>
                {ALLOWED_OPERATORS.map((op) => <option key={op} value={op}>{op}</option>)}
              </Select>
              <input value={ruleValue} onChange={(e) => setRuleValue(e.target.value)} placeholder="Nilai" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono" />
              <Select aria-label="Aksi" value={ruleAction} onChange={(e) => setRuleAction(e.target.value as RuleActionType)}>
                {ALLOWED_ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
              </Select>
              <button
                type="button"
                onClick={() => {
                  const numeric = Number(ruleValue);
                  const val = ruleValue === 'true' ? true : ruleValue === 'false' ? false : ruleValue.trim() !== '' && Number.isFinite(numeric) ? numeric : ruleValue;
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
                  );
                }}
                className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-4 font-semibold text-[var(--on-accent)] sm:col-span-5"
              >
                Simpan Rule Allowlist
              </button>
            </div>
            {(data?.rules ?? []).map((r) => (
              <div key={r.id} className="border-t border-[var(--border)] pt-2 font-mono">
                {r.name} ({r.domain} · P{r.priority}) → {r.actions.map((a) => a.type).join(', ')}
              </div>
            ))}
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
