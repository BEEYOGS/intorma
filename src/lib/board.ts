/** Helper murni untuk papan operasional. Tidak bergantung pada React/DOM. */
import { deadlineToUtc } from "./deadline";
import { STATUSES, isStatus, type Status } from "./status";

export type BoardOrder = {
  id: number;
  code: string;
  name: string;
  status: string;
  price: number | null;
  paid: boolean;
  service: string | null;
  deadline_at: string | Date | null;
  deadline: string | null;
  created_at: string | Date;
};

export type SlaBucket = "none" | "overdue" | "soon" | "on-track";
export type SlaFilter = "all" | SlaBucket;
export type PaymentFilter = "all" | "paid" | "unpaid" | "tbd";

export type BoardFilters = {
  query?: string;
  sla?: SlaFilter;
  payment?: PaymentFilter;
};

const SOON_MS = 6 * 60 * 60_000;

export function boardStatus(value: string): Status {
  return isStatus(value) ? value : "menunggu";
}

function iso(value: unknown): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function isoDate(value: unknown): string | null {
  const text = iso(value);
  return text ? text.slice(0, 10) : null;
}

/** Date dari driver DB bukan prop React yang bisa dikirim ke Client Component. */
export function serializeBoardOrder(row: Record<string, unknown>): BoardOrder {
  return {
    id: Number(row.id),
    code: String(row.code ?? ""),
    name: String(row.name ?? ""),
    status: String(row.status ?? ""),
    price: row.price == null ? null : Number(row.price),
    paid: Boolean(row.paid),
    service: row.service == null ? null : String(row.service),
    deadline_at: iso(row.deadline_at),
    deadline: isoDate(row.deadline),
    created_at: iso(row.created_at) ?? new Date(0).toISOString(),
  };
}

/** `deadline_at` yang sudah UTC lebih diutamakan; kolom lama memakai akhir hari WIB. */
export function boardDueDate(order: BoardOrder): Date | null {
  if (order.deadline_at) {
    const date = new Date(order.deadline_at);
    if (!Number.isNaN(date.getTime())) return date;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(order.deadline ?? "")) {
    return deadlineToUtc(order.deadline as string, "23:59");
  }
  return null;
}

export function boardSla(order: BoardOrder, now: Date): SlaBucket {
  const due = boardDueDate(order);
  if (!due) return "none";
  const diff = due.getTime() - now.getTime();
  if (diff < 0) return "overdue";
  if (diff <= SOON_MS) return "soon";
  return "on-track";
}

export function filterBoardOrders(orders: BoardOrder[], filters: BoardFilters, now: Date): BoardOrder[] {
  const query = (filters.query ?? "").trim().toLocaleLowerCase("id-ID");
  const sla = filters.sla ?? "all";
  const payment = filters.payment ?? "all";

  return orders.filter((order) => {
    if (query) {
      const haystack = [order.code, order.name, order.service ?? ""]
        .join(" ")
        .toLocaleLowerCase("id-ID");
      if (!haystack.includes(query)) return false;
    }
    if (sla !== "all" && boardSla(order, now) !== sla) return false;
    if (payment === "paid" && !order.paid) return false;
    if (payment === "unpaid" && (order.paid || order.price == null)) return false;
    if (payment === "tbd" && (order.paid || order.price != null)) return false;
    return true;
  });
}

export function boardGroups(orders: BoardOrder[]): Record<Status, BoardOrder[]> {
  const groups = Object.fromEntries(STATUSES.map((status) => [status, [] as BoardOrder[]])) as Record<
    Status,
    BoardOrder[]
  >;
  for (const order of orders) groups[boardStatus(order.status)].push(order);
  return groups;
}

/** Posisi kolom untuk navigasi keyboard/drag antar status. */
export function boardColumnShift(status: Status, delta: number): Status {
  const index = STATUSES.indexOf(status);
  const next = Math.min(STATUSES.length - 1, Math.max(0, index + delta));
  return STATUSES[next];
}
