import Link from "next/link";
import { redirect } from "next/navigation";
import { resolvePaymentReversal } from "@/app/actions";
import { AdminShell } from "@/components/AdminShell";
import { requireAdminPermission } from "@/lib/auth";
import { sql } from "@/lib/db";
import { tanggalJam } from "@/lib/format";
import {
  PAYMENT_REVERSAL_RESOLVED_ACTION,
  PAYMENT_REVERSAL_REVIEW_ACTION,
  paymentReviewDecisionLabel,
} from "@/lib/payment-review";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review pembayaran", robots: { index: false } };

type ReviewRow = {
  id: string | number;
  code: string | null;
  created_at: string | Date;
  status: string | null;
  transaction: string | null;
  resolved_at: string | Date | null;
  decision: string | null;
  paid: boolean | null;
  payment_status: string | null;
  order_status: string | null;
  gateway_statuses: string | null;
};

const REVIEW_QUERY = `
  with review as (
    select r.id, r.entity_id as code, r.created_at,
      coalesce(r.meta->>'transaction', '') as transaction,
      coalesce(r.meta->>'status', '') as status
    from audit_log r
    where r.action = $1
  ),
  done as (
    select d.entity_id as code, coalesce(d.meta->>'transaction', '') as transaction,
      max(d.created_at) as at, max(d.meta->>'decision') as decision
    from audit_log d
    where d.action = $2
    group by 1, 2
  )
  select r.id, r.code, r.created_at, r.status, r.transaction,
    d.at as resolved_at, d.decision,
    o.paid, o.payment_status, o.status as order_status,
    (select string_agg(p.status, ', ' order by p.id)
      from payments p where p.order_id = o.id and p.provider = 'midtrans') as gateway_statuses
  from review r
  left join done d on d.code = r.code and d.transaction = r.transaction
  left join orders o on o.code = r.code
  where ($3::boolean or (d.at is null or d.at < r.created_at))
  order by r.created_at desc
  limit 100
`;

function detail(value: string | null | undefined): string {
  return value?.trim() ? value : "—";
}

export default async function PaymentReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ resolved?: string; error?: string }>;
}) {
  const guard = await requireAdminPermission("finance.manage");
  if ("error" in guard) redirect("/admin/login");
  const params = await searchParams;

  const [openRows, resolvedRows] = await Promise.all([
    sql.query(REVIEW_QUERY, [PAYMENT_REVERSAL_REVIEW_ACTION, PAYMENT_REVERSAL_RESOLVED_ACTION, false]),
    sql.query(REVIEW_QUERY, [PAYMENT_REVERSAL_REVIEW_ACTION, PAYMENT_REVERSAL_RESOLVED_ACTION, true]),
  ]);
  const open = openRows as ReviewRow[];
  const resolved = resolvedRows as ReviewRow[];

  return (
    <AdminShell active="payment_review">
      <div data-motion="reveal-left">
        <p className="eyebrow">Keuangan</p>
        <h1 className="display mt-4 text-4xl sm:text-5xl">Review pembayaran</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-mute">
          Notifikasi gagal setelah pesanan lunas tidak langsung membatalkan pembayaran. Tinjau di sini,
          lalu catat keputusannya. Status lunas hanya diubah dari editor pesanan.
        </p>
      </div>

      {params.resolved === "1" && (
        <p role="status" className="mt-6 rounded-tag-lg border border-line bg-panel p-4 text-sm">
          Keputusan tersimpan di log aktivitas.
        </p>
      )}
      {params.error && (
        <p role="alert" className="mt-6 rounded-tag-lg border border-line bg-panel p-4 text-sm">
          {params.error.slice(0, 160)}
        </p>
      )}

      <h2 className="mt-10 text-lg font-semibold">Perlu ditinjau ({open.length})</h2>
      {open.length === 0 ? (
        <div className="mt-4 rounded-tag-lg border border-dashed border-line p-8 text-center">
          <p className="font-semibold">Tidak ada notifikasi yang menunggu.</p>
          <p className="mt-2 text-sm text-mute">Notifikasi pembalikan Midtrans akan muncul di sini.</p>
        </div>
      ) : (
        <ul data-motion-stagger className="mt-4 space-y-4">
          {open.map((row) => (
            <li key={String(row.id)} data-motion="reveal" className="rounded-tag-lg border border-line bg-panel/40 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-semibold">{detail(row.code)}</p>
                  <p className="mt-1 text-xs text-mute">
                    {detail(row.status)} · {tanggalJam(row.created_at)}
                  </p>
                </div>
                {row.code && (
                  <Link
                    href={`/admin?q=${encodeURIComponent(row.code)}`}
                    className="btn btn-outline min-h-12 px-4 text-sm sm:min-h-10"
                  >
                    Buka pesanan
                  </Link>
                )}
              </div>

              <dl className="mt-4 grid gap-2 text-xs text-mute sm:grid-cols-3">
                <div>
                  <dt>Transaksi gateway</dt>
                  <dd className="mt-1 break-all font-mono text-[var(--text)]">{detail(row.transaction)}</dd>
                </div>
                <div>
                  <dt>Status order</dt>
                  <dd className="mt-1 text-[var(--text)]">
                    {detail(row.order_status)} · {row.paid ? "lunas" : "belum lunas"}
                  </dd>
                </div>
                <div>
                  <dt>Status pembayaran</dt>
                  <dd className="mt-1 text-[var(--text)]">
                    {detail(row.payment_status)} / {detail(row.gateway_statuses)}
                  </dd>
                </div>
              </dl>

              <form action={resolvePaymentReversal} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
                <input type="hidden" name="reviewId" value={String(row.id)} />
                <label className="min-w-0 flex-1">
                  <span className="text-xs text-mute">Catatan tinjauan (opsional)</span>
                  <input
                    name="note"
                    maxLength={300}
                    autoComplete="off"
                    placeholder="Mis. refund sudah diproses di dashboard gateway"
                    className="field mt-1 min-h-12 sm:min-h-10"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    name="decision"
                    value="keep_paid"
                    className="btn btn-outline min-h-12 flex-1 px-4 text-sm sm:min-h-10 sm:flex-none"
                  >
                    Tetap lunas
                  </button>
                  <button
                    type="submit"
                    name="decision"
                    value="refund_needed"
                    className="btn btn-outline min-h-12 flex-1 px-4 text-sm sm:min-h-10 sm:flex-none"
                  >
                    Perlu refund
                  </button>
                </div>
              </form>
            </li>
          ))}
        </ul>
      )}

      <details data-motion="reveal" className="mt-10 rounded-tag-lg border border-line bg-panel/40 p-5">
        <summary className="cursor-pointer text-sm font-semibold">
          Riwayat keputusan ({resolved.length})
        </summary>
        {resolved.length === 0 ? (
          <p className="mt-4 text-sm text-mute">Belum ada keputusan yang tercatat.</p>
        ) : (
          <ul className="mt-4 space-y-3 text-sm">
            {resolved.map((row) => (
              <li key={String(row.id)} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <span className="min-w-0 break-all font-mono text-xs">
                  {detail(row.code)} · {detail(row.transaction)}
                </span>
                <span className="text-xs text-mute">
                  {paymentReviewDecisionLabel(row.decision)} · {row.resolved_at ? tanggalJam(row.resolved_at) : "—"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </details>
    </AdminShell>
  );
}
