import { NextResponse } from "next/server";
import { sql, getServiceWithOptions } from "@/lib/db";
import { makeCode } from "@/lib/codes";
import { normalizeWA } from "@/lib/format";
import { calculateQuote } from "@/lib/pricing";
import { newOrderAccessToken } from "@/lib/order-access";
import { getCustomer } from "@/lib/customer-auth";
import { deadlineToUtc, minDeadlineDate } from "@/lib/deadline";
import { audit, AUDIT_ACTORS } from "@/lib/audit";
import { adminWhatsApp, siteUrl } from "@/lib/wa";
import { sendStudioMessage, orderCreatedAdminMessage, orderCreatedCustomerMessage, adminNoticeTemplate, customerOrderTemplate } from "@/lib/notifications/whatsapp";
import { withAccess } from "@/lib/order-access";
import { tanggalJam } from "@/lib/format";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function jsonError(message: string, status = 400, extra?: any) {
  return NextResponse.json({ error: message, ...(extra ?? {}) }, { status });
}

async function waTriggerActive(): Promise<boolean> {
  try {
    const row = (await sql`select value from app_settings where key = 'wa_trigger_enabled'`)[0] as any;
    return String(row?.value ?? "0") === "1";
  } catch { return false; }
}

export async function POST(req: Request) {
  let body: any;
  try { body = await req.json(); } catch { return jsonError("Payload tidak valid."); }

  const name = String(body.name ?? "").trim();
  const waRaw = String(body.wa ?? "").trim();
  const serviceId = String(body.serviceId ?? body.service ?? "").trim();
  const brief = String(body.brief ?? "").trim();
  const fileLink = String(body.fileLink ?? body.file ?? body.ref ?? "").trim();
  const fileName = String(body.fileName ?? "").trim();
  const promoCodeRaw = String(body.promoCode ?? body.promo ?? "").trim().toUpperCase().slice(0, 32);
  const deadlineAtRaw = String(body.deadlineAt ?? "").trim();
  const deadlineDateRaw = String(body.deadline ?? "").trim();
  const deadlineTimeRaw = String(body.deadlineTime ?? "").trim();
  const designAck = Boolean(body.designAck);
  const requestIdRaw = String(body.requestId ?? "").trim();
  const requestId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestIdRaw) ? requestIdRaw : null;

  const wa = normalizeWA(waRaw);
  if (name.length < 2) return jsonError("Isi nama kamu dulu.");
  if (name.length > 80) return jsonError("Nama maksimal 80 karakter.");
  if (!wa) return jsonError("Nomor WhatsApp belum valid. Contoh: 0812 3456 7890.");
  if (!serviceId) return jsonError("Pilih layanan dulu.");
  if (brief.length > 2000) return jsonError("Brief maksimal 2.000 karakter.");
  if (fileLink.length > 1000) return jsonError("Link file maksimal 1.000 karakter.");

  const customer = await getCustomer().catch(() => null);

  // Idempotency: if same requestId already created an order, return it
  if (requestId) {
    try {
      const prior = (await sql`select * from orders where client_request_id = ${requestId} limit 1` as any[])[0];
      if (prior) {
        return NextResponse.json({ order: mapOrder(prior, fileName), reused: true });
      }
    } catch {}
  }

  const svc = await getServiceWithOptions(serviceId);
  if (!svc || !svc.active) return jsonError("Layanan tidak ditemukan.", 404);
  if (svc.category === "design" && !designAck) return jsonError("Konfirmasi paket desain diperlukan.");

  const briefMin = svc.category === "print" ? 10 : 15;
  if (brief.length < briefMin) return jsonError(`Tulis ${svc.category === "print" ? "catatan pesanan" : "brief"} minimal ${briefMin} karakter.`);

  // Deadline handling: accept deadlineAt ISO or (deadline + deadlineTime)
  let deadlineAt: Date | null = null;
  if (deadlineAtRaw) {
    const d = new Date(deadlineAtRaw);
    if (!Number.isNaN(d.getTime())) deadlineAt = d;
  } else if (deadlineDateRaw) {
    const t = /^([01]\d|2[0-3]):[0-5]\d$/.test(deadlineTimeRaw) ? deadlineTimeRaw : "17:00";
    const d = deadlineToUtc(deadlineDateRaw, t);
    if (!Number.isNaN(d.getTime())) deadlineAt = d;
  }
  if (!deadlineAt) return jsonError("Pilih tanggal/jam deadline pengerjaan dulu.");
  if (deadlineAt.getTime() <= Date.now()) return jsonError("Deadline tidak boleh di masa lalu.");
  if (deadlineDateRaw) {
    const earliest = minDeadlineDate(svc.days ?? 0);
    if (deadlineDateRaw < earliest) return jsonError(`Deadline minimal ${svc.days} hari dari sekarang (${earliest}) untuk layanan ini.`);
  }

  if (svc.requires_file && !fileLink) return jsonError("Unggah file atau tempel link file siap cetak dulu.");
  if (fileLink && !/^https?:\/\//i.test(fileLink) && !fileLink.startsWith("/api/upload/")) {
    return jsonError("Link file harus diawali http:// atau https://.");
  }

  const quote = calculateQuote(svc as any, { qty: body.qty, widthCm: body.widthCm, heightCm: body.heightCm, selected: body.selected });
  if (quote.error) return jsonError(quote.error);

  const accessToken = newOrderAccessToken();
  const basePrice = quote.price ?? 0;
  const baseSnapshot = quote.snapshot ? JSON.stringify(quote.snapshot) : null;
  const promoCodeForClaim = promoCodeRaw || null;

  // Atomic promo claim + insert (adapted from actions.ts)
  const orderInsertSql = `
    with claimed as (
      update promo_codes
         set used_count = used_count + 1
       where $1::text is not null
         and code = $1
         and active = true
         and (expires_at is null or expires_at > now())
         and (usage_limit is null or used_count < usage_limit)
         and min_order <= $2::numeric
      returning code as promo_code, type, value, max_discount
    ), priced as (
      select
        case when $1::text is null then null::text else (select promo_code from claimed) end as promo_code,
        case when $1::text is null then 0::numeric else (
          select least($2::numeric, greatest(0::numeric,
            case
              when type = 'percent' then least(coalesce(case when max_discount::text ~ '^-?[0-9]+(\\.[0-9]+)?$' then max_discount::numeric else null end, $2::numeric), round($2::numeric * least(100::numeric, greatest(0::numeric, case when value::text ~ '^-?[0-9]+(\\.[0-9]+)?$' then value::numeric else 0 end)) / 100::numeric))
              when type = 'fixed' then round(greatest(0::numeric, case when value::text ~ '^-?[0-9]+(\\.[0-9]+)?$' then value::numeric else 0 end))
              else 0::numeric
            end
          )) from claimed
        ) end as discount
    ), inserted as (
      insert into orders (
        code, name, wa, service_id, service_label, customer_id, brief, ref_link, file_url, deadline, deadline_at,
        qty, unit_rate, price, width_cm, height_cm, options, subtotal,
        payment_method, payment_status, promo_code, discount_amount, client_request_id, access_token
      )
      select
        $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
        $14, $15,
        case when $16::numeric is null then null else $16::numeric - priced.discount end,
        $17, $18, $19::jsonb, $20,
        'transfer', case when $16::numeric is null then 'waiting' else 'unpaid' end,
        priced.promo_code, priced.discount, $21::uuid, $22
      from priced
      where $1::text is null or priced.promo_code is not null
      on conflict (code) do nothing
      returning id, code, access_token, price
    )
    select p.promo_code, p.discount as discount_amount, i.id, i.code, i.access_token, i.price
    from priced p left join inserted i on true`;

  const refundPromo = async () => {
    if (!promoCodeForClaim) return;
    await sql`update promo_codes set used_count = greatest(0, used_count - 1) where code = ${promoCodeForClaim}`.catch(() => {});
  };

  let order: any;
  try {
    for (let i = 0; i < 5 && !order; i++) {
      const rows = (await sql.query(orderInsertSql, [
        promoCodeForClaim,
        basePrice,
        await makeCode(),
        name,
        wa,
        svc.id,
        svc.name,
        (customer as any)?.id ?? null,
        brief,
        fileLink || null,
        fileLink || null,
        deadlineAt.toISOString().slice(0, 10),
        deadlineAt.toISOString(),
        quote.qty ?? null,
        quote.unitRate ?? null,
        quote.price ?? null,
        quote.snapshot?.width_cm ?? null,
        quote.snapshot?.height_cm ?? null,
        baseSnapshot,
        quote.subtotal ?? basePrice,
        requestId,
        accessToken,
      ])) as any[];
      const row = rows[0];
      if (promoCodeForClaim && !row?.promo_code) return jsonError("Kode promo tidak tersedia / kuota habis.");
      if (row?.id) {
        order = { id: Number(row.id), code: String(row.code), access_token: String(row.access_token ?? accessToken), price: row.price == null ? null : Number(row.price), promo_code: row.promo_code ? String(row.promo_code) : null, discount_amount: Number(row.discount_amount ?? 0) };
      } else if (promoCodeForClaim && row?.promo_code) {
        await refundPromo();
      }
    }
  } catch (e: any) {
    if (requestId) {
      try {
        const prior = (await sql`select * from orders where client_request_id = ${requestId} limit 1` as any[])[0];
        if (prior) { await refundPromo(); return NextResponse.json({ order: mapOrder(prior, fileName), reused: true }); }
      } catch {}
    }
    return jsonError(e?.message || "Gagal menyimpan pesanan.", 500);
  }

  if (!order) { await refundPromo(); return jsonError("Gagal menyimpan pesanan. Coba kirim lagi.", 500); }

  await sql`insert into order_events (order_id, status, note) values (${order.id}, 'menunggu', 'Pesanan diterima')`.catch(() => {});
  if (order.price != null) {
    await sql`insert into payments (order_id, provider, method, amount, status) values (${order.id}, 'manual', 'transfer', ${order.price}, 'pending')`.catch(() => {});
  }

  // WA notifications (best-effort)
  try {
    const link = `${siteUrl()}${withAccess(`/lacak/${order.code}`, order.access_token)}`;
    const serviceSummary = quote.snapshot?.summary ?? svc.name;
    if (!(await waTriggerActive())) {
      const adminWa = adminWhatsApp();
      await Promise.all([
        sendStudioMessage(wa, orderCreatedCustomerMessage({ name, code: order.code, service: serviceSummary, total: order.price, deadline: tanggalJam(deadlineAt), link }), `order-created:${order.code}:customer`, customerOrderTemplate({ name, code: order.code, service: serviceSummary, total: order.price, deadline: tanggalJam(deadlineAt), link })),
        adminWa ? sendStudioMessage(adminWa, orderCreatedAdminMessage({ code: order.code, name, wa, service: serviceSummary, total: order.price, deadline: tanggalJam(deadlineAt), brief, fileUrl: fileLink || null, driveLink: null }), `order-created:${order.code}:admin`, adminNoticeTemplate(`Pesanan baru ${order.code}`, orderCreatedAdminMessage({ code: order.code, name, wa, service: serviceSummary, total: order.price, deadline: tanggalJam(deadlineAt), brief, fileUrl: fileLink || null, driveLink: null }))) : Promise.resolve(false),
      ]);
    }
  } catch {}

  await audit("create", "order", order.code, { name, service: svc.name, price: order.price, promo: order.promo_code, discount: order.discount_amount }, (customer as any)?.id ? `customer:${(customer as any).id}` : AUDIT_ACTORS.unknown).catch(() => {});

  // Return full order in new UI shape
  const full = (await sql`select * from orders where id=${order.id} limit 1` as any[])[0] ?? {};
  return NextResponse.json({ order: mapOrder(full, fileName) });
}

function mapOrder(r: any, fileName = "") {
  return {
    id: Number(r.id),
    code: String(r.code),
    service_id: String(r.service_id ?? ""),
    service_label: String(r.service_label ?? ""),
    category: String(r.category ?? "design"),
    name: String(r.name ?? ""),
    wa: String(r.wa ?? ""),
    brief: String(r.brief ?? ""),
    file_link: String(r.file_url ?? r.ref_link ?? ""),
    file_name: String(r.file_name ?? fileName ?? ""),
    qty: r.qty == null ? null : Number(r.qty),
    width_cm: r.width_cm == null ? null : Number(r.width_cm),
    height_cm: r.height_cm == null ? null : Number(r.height_cm),
    unit_label: String(r.unit_label ?? ""),
    unit_rate: r.unit_rate == null ? null : Number(r.unit_rate),
    subtotal: r.subtotal == null ? (r.price == null ? null : Number(r.price)) : Number(r.subtotal),
    discount_amount: Number(r.discount_amount ?? 0),
    promo_code: String(r.promo_code ?? ""),
    price: r.price == null ? null : Number(r.price),
    paid: Boolean(r.paid),
    payment_status: String(r.payment_status ?? (r.paid ? "approved" : "unpaid")),
    status: String(r.status ?? "menunggu"),
    deadline_at: r.deadline_at ? new Date(r.deadline_at).toISOString() : (r.deadline ? new Date(r.deadline).toISOString() : null),
    admin_note: String(r.admin_note ?? r.internal_note ?? r.note ?? ""),
    snapshot: r.options ? (typeof r.options === "string" ? JSON.parse(r.options) : r.options) : (r.snapshot ? (typeof r.snapshot === "string" ? JSON.parse(r.snapshot) : r.snapshot) : null),
    created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
    access_token: r.access_token ? String(r.access_token) : undefined,
  };
}

