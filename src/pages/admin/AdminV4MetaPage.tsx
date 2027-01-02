import React, { useCallback, useEffect, useState } from 'react';
import { Layers3, RefreshCw, ShieldAlert } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Select } from '../../components/ui/Input';
import { adminFetch } from '../../lib/api';
import { useApp } from '../../lib/router';
import { rupiah, tanggalJam } from '../../lib/format';
import {
  ALLOWED_ACTIONS,
  ALLOWED_FIELDS_BY_DOMAIN,
  ALLOWED_OPERATORS,
  type BusinessRule,
  type RuleActionType,
  type RuleConflict,
  type RuleDomain,
  type RuleOperator,
} from '../../lib/rule-engine';

interface V4Snapshot {
  orderItems: Array<{
    id: string;
    order_code: string;
    product_name: string;
    qty: number;
    material: string;
    finishing: string;
    line_total: number;
    created_at: string;
  }>;
  workOrders: Array<{
    id: string;
    spk_number: string;
    order_code: string;
    order_item_id: string | null;
    machine_code: string;
    assigned_operator: string;
    route_steps_json: string[];
    status: string;
    proof_version_ref: string;
    created_at: string;
  }>;
  customFields: Array<{
    id: string;
    entity: string;
    field_key: string;
    label: string;
    field_type: string;
    required: boolean;
    active: boolean;
  }>;
  rules: BusinessRule[];
  ruleConflicts: RuleConflict[];
}

const RULE_DOMAINS = Object.keys(ALLOWED_FIELDS_BY_DOMAIN) as RuleDomain[];

const DOMAIN_LABEL: Record<RuleDomain, string> = {
  pricing: 'Harga',
  order: 'Pesanan',
  billing: 'Tagihan',
  inventory: 'Stok',
  attendance: 'Absensi',
  payroll: 'Payroll',
  qc: 'QC',
  notification: 'Notifikasi',
};

const ACTION_LABEL: Record<RuleActionType, string> = {
  create_collection_task: 'Buat tugas penagihan',
  queue_notification: 'Kirim notifikasi',
  create_purchase_draft: 'Buat draf pembelian',
  mark_attendance_late: 'Tandai terlambat',
  flag_hr_review: 'Tandai tinjauan HR',
  flag_qc_rework: 'Tandai cetak ulang QC',
  assign_role: 'Tugaskan peran',
  hold_order_for_review: 'Tahan pesanan untuk tinjauan',
};

export function AdminV4MetaPage() {
  const { navigate } = useApp();
  const [data, setData] = useState<V4Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Order item state
  const [itemOrderCode, setItemOrderCode] = useState('');
  const [itemProduct, setItemProduct] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemUnitPrice, setItemUnitPrice] = useState('0');
  const [itemMaterial, setItemMaterial] = useState('');

  // Multi-SPK state
  const [woOrderCode, setWoOrderCode] = useState('');
  const [woItemId, setWoItemId] = useState('');
  const [woMachine, setWoMachine] = useState('PLOTTER-1');
  const [woOperator, setWoOperator] = useState('');
  const [woProofRef, setWoProofRef] = useState('');

  // Custom field state
  const [cfEntity, setCfEntity] = useState<'order' | 'customer' | 'product' | 'employee'>('order');
  const [cfKey, setCfKey] = useState('');
  const [cfLabel, setCfLabel] = useState('');
  const [cfType, setCfType] = useState<'text' | 'long_text' | 'number' | 'decimal' | 'currency' | 'date' | 'boolean' | 'select' | 'multi_select'>('text');
  const [cfRequired, setCfRequired] = useState(false);

  // Rule builder state
  const [ruleName, setRuleName] = useState('');
  const [ruleDomain, setRuleDomain] = useState<RuleDomain>('billing');
  const [ruleTrigger, setRuleTrigger] = useState('invoice.overdue_check');
  const [ruleField, setRuleField] = useState<string>(ALLOWED_FIELDS_BY_DOMAIN.billing[1] ?? ALLOWED_FIELDS_BY_DOMAIN.billing[0]);
  const [ruleOp, setRuleOp] = useState<RuleOperator>('>=');
  const [ruleValue, setRuleValue] = useState('7');
  const [ruleAction, setRuleAction] = useState<RuleActionType>('create_collection_task');
  const [rulePriority, setRulePriority] = useState('50');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/v4', undefined, () => navigate('/admin/login'));
      if (res.status === 401) return;
      const json = (await res.json().catch(() => ({}))) as V4Snapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat data v4 (${res.status}).`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat metadata v4.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const postJson = async (url: string, body: unknown, okMsg: string, onOk?: () => void) => {
    setError('');
    setNotice('');
    const res = await adminFetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }, () => navigate('/admin/login'));
    if (res.status === 401) return;
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || `Gagal menyimpan (${res.status}).`);
      return;
    }
    setNotice(okMsg);
    onOk?.();
    await load();
  };

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    await postJson(
      '/api/admin/v4/order-items',
      {
        order_code: itemOrderCode,
        product_name: itemProduct,
        qty: Math.max(1, Number.parseInt(itemQty, 10) || 1),
        unit_price: Math.max(0, Number.parseInt(itemUnitPrice, 10) || 0),
        material: itemMaterial,
      },
      `Item ${itemProduct} ditambahkan ke ${itemOrderCode}.`,
      () => {
        setItemProduct('');
        setItemMaterial('');
      },
    );
  };

  const addWorkOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    await postJson(
      '/api/admin/v4/work-orders',
      {
        orderCode: woOrderCode,
        orderItemId: woItemId.trim() || null,
        machineCode: woMachine,
        assignedOperator: woOperator,
        proofVersionRef: woProofRef,
      },
      `SPK baru dibuat untuk ${woOrderCode} (${woMachine}).`,
      () => {
        setWoItemId('');
        setWoOperator('');
        setWoProofRef('');
      },
    );
  };

  const addCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    await postJson(
      '/api/admin/v4/custom-fields',
      {
        entity: cfEntity,
        field_key: cfKey.trim().toLowerCase(),
        label: cfLabel,
        field_type: cfType,
        required: cfRequired,
      },
      `Custom field ${cfEntity}.${cfKey} dibuat.`,
      () => {
        setCfKey('');
        setCfLabel('');
        setCfRequired(false);
      },
    );
  };

  const addRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(ruleValue);
    const parsedVal: string | number | boolean =
      ruleValue === 'true' ? true : ruleValue === 'false' ? false : ruleValue.trim() !== '' && Number.isFinite(numeric) ? numeric : ruleValue;
    const slug = ruleName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'rule';
    const rule: BusinessRule = {
      id: `r-${slug}-${Date.now().toString(36).slice(-4)}`,
      name: ruleName.trim(),
      domain: ruleDomain,
      trigger: ruleTrigger.trim(),
      priority: Math.max(1, Number.parseInt(rulePriority, 10) || 50),
      enabled: true,
      conditions: [{ field: ruleField, operator: ruleOp, value: parsedVal }],
      actions: [{ type: ruleAction }],
      cooldownMinutes: 60,
    };
    await postJson('/api/admin/v4/rules', rule, `Rule "${rule.name}" disimpan.`, () => setRuleName(''));
  };

  const allowedFields = ALLOWED_FIELDS_BY_DOMAIN[ruleDomain];

  return (
    <AdminShell active="rules-spk" title="Multi-SPK, Custom Fields & Rules">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Layers3 className="size-5 text-[var(--v2-text-accent)]" aria-hidden="true" />
              Multi-SPK, Kolom Kustom &amp; Aturan Otomasi
            </h2>
            <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
              Pecah satu pesanan ke beberapa SPK mesin, tambah kolom data tambahan, dan atur otomasi terkendali.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] px-3 text-xs"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>

        {notice && (
          <p role="status" className="rounded-md border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] p-3 text-xs text-[var(--v2-success-fg)]">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] p-3 text-xs text-[var(--v2-danger-fg)]">
            {error}
          </p>
        )}
        {(data?.ruleConflicts?.length ?? 0) > 0 && (
          <div role="alert" className="rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] p-3 text-xs text-[var(--v2-warning-fg)]">
            <p className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="size-4" aria-hidden="true" />
              Terdeteksi {data?.ruleConflicts.length} potensi konflik rule:
            </p>
            <ul className="mt-1 list-disc pl-5">
              {data?.ruleConflicts.map((c, idx) => (
                <li key={`${c.ruleA}-${c.ruleB}-${idx}`}>{c.message}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
            <h3 className="text-sm font-semibold">Order Items (Multi-Item)</h3>
            <form onSubmit={addItem} className="grid gap-2 sm:grid-cols-2">
              <input required value={itemOrderCode} onChange={(e) => setItemOrderCode(e.target.value)} placeholder="Kode order (INT-2026-...)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <input required value={itemProduct} onChange={(e) => setItemProduct(e.target.value)} placeholder="Nama item produk" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <input value={itemMaterial} onChange={(e) => setItemMaterial(e.target.value)} placeholder="Bahan (Flexi 340g)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" min={1} value={itemQty} onChange={(e) => setItemQty(e.target.value)} placeholder="Qty" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
                <input type="number" min={0} value={itemUnitPrice} onChange={(e) => setItemUnitPrice(e.target.value)} placeholder="Harga" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              </div>
              <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] sm:col-span-2">
                Tambah Item Order
              </button>
            </form>
            <div className="space-y-1.5 text-xs">
              {(data?.orderItems ?? []).slice(0, 12).map((it) => (
                <div key={it.id} className="flex flex-wrap justify-between gap-2 border-t border-[var(--v2-border-base)] pt-2">
                  <span><strong className="font-mono">{it.order_code}</strong> · {it.product_name} ×{it.qty}</span>
                  <span className="font-mono text-[var(--v2-text-accent)]">{rupiah(it.line_total)}</span>
                </div>
              ))}
              {(data?.orderItems?.length ?? 0) === 0 && <p className="text-[var(--v2-text-muted)]">Belum ada order item multi-baris.</p>}
            </div>
          </section>

          <section className="space-y-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
            <h3 className="text-sm font-semibold">Work Orders (Multi-SPK)</h3>
            <form onSubmit={addWorkOrder} className="grid gap-2 sm:grid-cols-2">
              <input required value={woOrderCode} onChange={(e) => setWoOrderCode(e.target.value)} placeholder="Kode order" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <input required value={woMachine} onChange={(e) => setWoMachine(e.target.value)} placeholder="Kode mesin (UV-1)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <input value={woOperator} onChange={(e) => setWoOperator(e.target.value)} placeholder="Operator" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <input value={woProofRef} onChange={(e) => setWoProofRef(e.target.value)} placeholder="Ref Proof (v1)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <Select aria-label="Item order opsional" value={woItemId} onChange={(e) => setWoItemId(e.target.value)}>
                <option value="">Tanpa tautan item spesifik</option>
                {(data?.orderItems ?? []).map((it) => (
                  <option key={it.id} value={it.id}>{it.order_code} — {it.product_name}</option>
                ))}
              </Select>
              <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)]">
                Buat SPK
              </button>
            </form>
            <div className="space-y-1.5 text-xs">
              {(data?.workOrders ?? []).slice(0, 12).map((wo) => (
                <div key={wo.id} className="border-t border-[var(--v2-border-base)] pt-2">
                  <div className="flex flex-wrap justify-between gap-2 font-mono">
                    <strong>{wo.spk_number}</strong>
                    <span className="text-[var(--v2-text-muted)]">{wo.status} · {wo.machine_code}</span>
                  </div>
                  <p className="text-[11px] text-[var(--v2-text-muted)]">
                    Order {wo.order_code} · Operator: {wo.assigned_operator || '-'} · {tanggalJam(wo.created_at)}
                  </p>
                </div>
              ))}
              {(data?.workOrders?.length ?? 0) === 0 && <p className="text-[var(--v2-text-muted)]">Belum ada SPK terpisah.</p>}
            </div>
          </section>

          <section className="space-y-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
            <h3 className="text-sm font-semibold">Kolom Data Tambahan</h3>
            <form onSubmit={addCustomField} className="grid gap-2 sm:grid-cols-2">
              <Select aria-label="Entity" value={cfEntity} onChange={(e) => setCfEntity(e.target.value as typeof cfEntity)}>
                <option value="order">Pesanan</option>
                <option value="customer">Pelanggan</option>
                <option value="product">Produk</option>
                <option value="employee">Karyawan</option>
              </Select>
              <Select aria-label="Tipe field" value={cfType} onChange={(e) => setCfType(e.target.value as typeof cfType)}>
                <option value="text">Teks singkat</option>
                <option value="long_text">Teks panjang</option>
                <option value="number">Angka bulat</option>
                <option value="decimal">Angka desimal</option>
                <option value="currency">Rupiah</option>
                <option value="date">Tanggal</option>
                <option value="boolean">Ya / Tidak</option>
                <option value="select">Pilihan tunggal</option>
                <option value="multi_select">Pilihan ganda</option>
              </Select>
              <input required value={cfKey} onChange={(e) => setCfKey(e.target.value)} placeholder="field_key (lokasi_pasang)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs font-mono" />
              <input required value={cfLabel} onChange={(e) => setCfLabel(e.target.value)} placeholder="Label tampilan" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <label className="flex min-h-11 items-center gap-2 text-xs">
                <input type="checkbox" checked={cfRequired} onChange={(e) => setCfRequired(e.target.checked)} />
                Wajib diisi
              </label>
              <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)]">
                Simpan Field
              </button>
            </form>
            <div className="space-y-1.5 text-xs">
              {(data?.customFields ?? []).map((cf) => (
                <div key={cf.id} className="flex flex-wrap justify-between gap-2 border-t border-[var(--v2-border-base)] pt-2">
                  <span><strong className="font-mono">{cf.entity}.{cf.field_key}</strong> — {cf.label}</span>
                  <span className="font-mono text-[var(--v2-text-muted)]">{cf.field_type}{cf.required ? ' · wajib' : ''}</span>
                </div>
              ))}
              {(data?.customFields?.length ?? 0) === 0 && <p className="text-[var(--v2-text-muted)]">Belum ada custom field.</p>}
            </div>
          </section>

          <section className="space-y-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
            <h3 className="text-sm font-semibold">Aturan Otomasi Terkendali</h3>
            <form onSubmit={addRule} className="grid gap-2 sm:grid-cols-2">
              <input required value={ruleName} onChange={(e) => setRuleName(e.target.value)} placeholder="Nama rule" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <input required value={ruleTrigger} onChange={(e) => setRuleTrigger(e.target.value)} placeholder="Pemicu (mis. invoice.overdue_check)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs font-mono" />
              <Select
                aria-label="Domain rule"
                value={ruleDomain}
                onChange={(e) => {
                  const nextDomain = e.target.value as RuleDomain;
                  setRuleDomain(nextDomain);
                  setRuleField(ALLOWED_FIELDS_BY_DOMAIN[nextDomain][0]);
                }}
              >
                {RULE_DOMAINS.map((d) => <option key={d} value={d}>{DOMAIN_LABEL[d]}</option>)}
              </Select>
              <Select aria-label="Field kondisi" value={ruleField} onChange={(e) => setRuleField(e.target.value)}>
                {allowedFields.map((f) => <option key={f} value={f}>{f}</option>)}
              </Select>
              <Select aria-label="Operator" value={ruleOp} onChange={(e) => setRuleOp(e.target.value as RuleOperator)}>
                {ALLOWED_OPERATORS.map((op) => <option key={op} value={op}>{op}</option>)}
              </Select>
              <input required value={ruleValue} onChange={(e) => setRuleValue(e.target.value)} placeholder="Nilai kondisi" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs font-mono" />
              <Select aria-label="Aksi" value={ruleAction} onChange={(e) => setRuleAction(e.target.value as RuleActionType)}>
                {ALLOWED_ACTIONS.map((a) => <option key={a} value={a}>{ACTION_LABEL[a]}</option>)}
              </Select>
              <input type="number" min={1} value={rulePriority} onChange={(e) => setRulePriority(e.target.value)} placeholder="Prioritas" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] sm:col-span-2">
                Simpan Aturan
              </button>
            </form>
            <div className="space-y-1.5 text-xs">
              {(data?.rules ?? []).map((r) => (
                <div key={r.id} className="border-t border-[var(--v2-border-base)] pt-2">
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>{r.name}</strong>
                    <span className="font-mono text-[10px] text-[var(--v2-text-muted)]">{r.domain} · P{r.priority} · {r.enabled ? 'aktif' : 'nonaktif'}</span>
                  </div>
                  <p className="font-mono text-[11px] text-[var(--v2-text-muted)]">
                    {r.trigger} → {r.actions.map((a) => a.type).join(', ')}
                  </p>
                </div>
              ))}
              {(data?.rules?.length ?? 0) === 0 && <p className="text-[var(--v2-text-muted)]">Belum ada business rule tersimpan.</p>}
            </div>
          </section>
        </div>
      </div>
    </AdminShell>
  );
}
