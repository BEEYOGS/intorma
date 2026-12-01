"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GripVertical, Search, X } from "lucide-react";
import { toast } from "@/components/Toast";
import { AdminSelectCode } from "@/components/AdminSelection";
import { SelectMenu } from "@/components/SelectMenu";
import { quickUpdateOrder } from "@/app/actions";
import {
  boardColumnShift,
  boardDueDate,
  boardGroups,
  boardSla,
  boardStatus,
  filterBoardOrders,
  type BoardOrder,
  type PaymentFilter,
  type SlaFilter,
} from "@/lib/board";
import { STATUS_META, STATUSES, canTransition, type Status } from "@/lib/status";
import { rupiah, tanggalJam } from "@/lib/format";

const COLUMNS: Status[] = [...STATUSES];

const SLA_OPTIONS: Array<{ value: SlaFilter; label: string }> = [
  { value: "all", label: "Semua SLA" },
  { value: "overdue", label: "OVERDUE" },
  { value: "soon", label: "DUE SOON < 6 jam" },
  { value: "on-track", label: "ON TRACK" },
  { value: "none", label: "Tanpa deadline" },
];

const PAYMENT_OPTIONS: Array<{ value: PaymentFilter; label: string }> = [
  { value: "all", label: "Semua bayar" },
  { value: "unpaid", label: "Belum bayar" },
  { value: "paid", label: "Lunas" },
  { value: "tbd", label: "Harga tbd" },
];

type DragState = {
  order: BoardOrder;
  from: Status;
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  over: Status | null;
};

function slaLabel(bucket: ReturnType<typeof boardSla>) {
  if (bucket === "overdue") return "OVERDUE";
  if (bucket === "soon") return "DUE SOON (< 6 jam)";
  if (bucket === "on-track") return "ON TRACK";
  return null;
}

export function ProductionBoard({ orders, returnTo }: { orders: BoardOrder[]; returnTo: string }) {
  const router = useRouter();
  const [items, setItems] = useState<BoardOrder[]>(orders);
  const [query, setQuery] = useState("");
  const [sla, setSla] = useState<SlaFilter>("all");
  const [payment, setPayment] = useState<PaymentFilter>("all");
  const [now, setNow] = useState(() => new Date());
  const [busyIds, setBusyIds] = useState<number[]>([]);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const busyRef = useRef(new Set<number>());
  const dragRef = useRef<DragState | null>(null);
  const columnRefs = useRef<Record<Status, HTMLElement | null>>(
    Object.fromEntries(STATUSES.map((status) => [status, null])) as Record<Status, HTMLElement | null>,
  );

  useEffect(() => setItems(orders), [orders]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const setBusy = useCallback((id: number, active: boolean) => {
    if (active) busyRef.current.add(id);
    else busyRef.current.delete(id);
    setBusyIds(Array.from(busyRef.current));
  }, []);

  const move = useCallback(
    async (order: BoardOrder, next: Status) => {
      const from = boardStatus(order.status);
      if (from === next || busyRef.current.has(order.id)) return;
      if (!canTransition(from, next)) {
        toast(`Transisi ${STATUS_META[from].short} → ${STATUS_META[next].short} tidak diizinkan.`, "error");
        setAnnouncement(`Transisi ${order.code} tidak diizinkan.`);
        return;
      }
      setBusy(order.id, true);
      setItems((current) =>
        current.map((item) => (item.id === order.id ? { ...item, status: next } : item)),
      );
      setAnnouncement(
        `${order.code} dipindah dari ${STATUS_META[from].short} ke ${STATUS_META[next].short}.`,
      );
      try {
        const result = await quickUpdateOrder({
          id: order.id,
          kind: "status",
          value: next,
          expectedStatus: from,
        });
        if (result?.error) {
          setItems((current) =>
            current.map((item) => (item.id === order.id ? { ...item, status: from } : item)),
          );
          setAnnouncement(`Gagal memindah ${order.code}. ${result.error}`);
          toast(result.error, "error");
        } else {
          toast(`${order.code} → ${STATUS_META[next].short}`, "ok");
          router.refresh();
        }
      } catch {
        setItems((current) =>
          current.map((item) => (item.id === order.id ? { ...item, status: from } : item)),
        );
        setAnnouncement(`Gagal memindah ${order.code}. Coba lagi.`);
        toast("Pembaruan status gagal.", "error");
      } finally {
        setBusy(order.id, false);
      }
    },
    [router, setBusy],
  );

  const togglePaid = useCallback(
    async (order: BoardOrder) => {
      const next = !order.paid;
      if (next && order.price == null) {
        toast("Harga belum disepakati.", "error");
        return;
      }
      if (busyRef.current.has(order.id)) return;
      setBusy(order.id, true);
      setItems((current) =>
        current.map((item) => (item.id === order.id ? { ...item, paid: next } : item)),
      );
      setAnnouncement(`${order.code} ditandai ${next ? "lunas" : "belum dibayar"}.`);
      try {
        const result = await quickUpdateOrder({
          id: order.id,
          kind: "paid",
          value: next,
          expectedPaid: order.paid,
        });
        if (result?.error) {
          setItems((current) =>
            current.map((item) => (item.id === order.id ? { ...item, paid: order.paid } : item)),
          );
          setAnnouncement(`Gagal memperbarui ${order.code}. ${result.error}`);
          toast(result.error, "error");
        } else {
          toast(next ? `${order.code} lunas.` : `${order.code} belum dibayar.`, "ok");
          router.refresh();
        }
      } catch {
        setItems((current) =>
          current.map((item) => (item.id === order.id ? { ...item, paid: order.paid } : item)),
        );
        setAnnouncement(`Gagal memperbarui ${order.code}. Coba lagi.`);
        toast("Pembaruan pembayaran gagal.", "error");
      } finally {
        setBusy(order.id, false);
      }
    },
    [router, setBusy],
  );

  const filtered = useMemo(
    () => filterBoardOrders(items, { query, sla, payment }, now),
    [items, now, payment, query, sla],
  );
  const grouped = useMemo(() => boardGroups(filtered), [filtered]);
  const filtersActive = Boolean(query.trim()) || sla !== "all" || payment !== "all";

  function clearFilters() {
    setQuery("");
    setSla("all");
    setPayment("all");
  }

  const columnAt = useCallback((x: number, y: number): Status | null => {
    for (const status of STATUSES) {
      const element = columnRefs.current[status];
      if (!element) continue;
      const rect = element.getBoundingClientRect();
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return status;
    }
    return null;
  }, []);

  function startDrag(event: ReactPointerEvent<HTMLButtonElement>, order: BoardOrder) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (busyRef.current.has(order.id)) return;
    event.preventDefault();
    const card = event.currentTarget.closest("article");
    const rect = card?.getBoundingClientRect();
    const next: DragState = {
      order,
      from: boardStatus(order.status),
      x: event.clientX,
      y: event.clientY,
      offsetX: rect ? event.clientX - rect.left : 24,
      offsetY: rect ? event.clientY - rect.top : 24,
      over: null,
    };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Browser bisa menolak capture; listener window tetap menangani geseran.
    }
    dragRef.current = next;
    setDrag(next);
  }

  const dragging = drag !== null;

  useEffect(() => {
    if (!dragging) return;
    const previousSelect = document.body.style.userSelect;
    const previousCursor = document.body.style.cursor;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";

    function onPointerMove(event: PointerEvent) {
      const current = dragRef.current;
      if (!current) return;
      event.preventDefault();
      const edge = 72;
      if (event.clientY < edge) window.scrollBy(0, -18);
      else if (event.clientY > window.innerHeight - edge) window.scrollBy(0, 18);
      if (event.clientX < edge) window.scrollBy(-18, 0);
      else if (event.clientX > window.innerWidth - edge) window.scrollBy(18, 0);
      const next: DragState = {
        ...current,
        x: event.clientX,
        y: event.clientY,
        over: columnAt(event.clientX, event.clientY),
      };
      dragRef.current = next;
      setDrag(next);
    }

    function finish(event: PointerEvent, commit: boolean) {
      const current = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!commit || !current) return;
      const target = columnAt(event.clientX, event.clientY) ?? current.over;
      if (target && target !== current.from) void move(current.order, target);
    }

    function onPointerUp(event: PointerEvent) {
      finish(event, true);
    }

    function onPointerCancel(event: PointerEvent) {
      finish(event, false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      dragRef.current = null;
      setDrag(null);
      setAnnouncement("Pemindahan dibatalkan.");
    }

    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.userSelect = previousSelect;
      document.body.style.cursor = previousCursor;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [columnAt, dragging, move]);

  function onHandleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, order: BoardOrder) {
    let delta = 0;
    let target: Status | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") delta = 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") delta = -1;
    else if (event.key === "Home") target = STATUSES[0];
    else if (event.key === "End") target = STATUSES[STATUSES.length - 1];
    if (!delta && !target) return;
    event.preventDefault();
    const current = boardStatus(order.status);
    const next = target ?? boardColumnShift(current, delta);
    if (next !== current) void move(order, next);
  }

  const ghostWidth = typeof window === "undefined" ? 272 : Math.min(272, window.innerWidth - 16);
  const ghostLeft = drag
    ? Math.max(8, Math.min(drag.x - drag.offsetX, window.innerWidth - ghostWidth - 8))
    : 0;

  return (
    <div className="mt-6">
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Papan produksi</h2>
          <p id="board-drag-hint" className="mt-1 text-xs text-mute">
            Geser pegangan kartu ke kolom lain, atau pakai panah kiri/kanan saat pegangan difokus.
          </p>
        </div>
        <Link href={returnTo} className="btn btn-ghost min-h-12 px-3 text-xs sm:min-h-10">
          Tampilan daftar
        </Link>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
        <label className="block">
          <span className="sr-only">Cari di papan</span>
          <span className="relative block">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mute"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari kode, klien, atau layanan di papan…"
              className="field min-h-12 w-full pl-9 pr-12 text-sm sm:min-h-10"
              autoComplete="off"
              enterKeyHint="search"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Hapus pencarian papan"
                className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-tag-sm text-mute transition-colors hover:text-ink"
              >
                <X aria-hidden className="size-4" />
              </button>
            )}
          </span>
        </label>
        <div className="flex flex-wrap gap-2">
          <SelectMenu
            value={sla}
            onChange={(value) => setSla(value as SlaFilter)}
            aria-label="Filter SLA papan"
            className="field min-h-12 flex-1 text-sm sm:min-h-10 lg:w-44"
            containerClassName="min-w-0 flex-1"
          >
            {SLA_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectMenu>
          <SelectMenu
            value={payment}
            onChange={(value) => setPayment(value as PaymentFilter)}
            aria-label="Filter pembayaran papan"
            className="field min-h-12 flex-1 text-sm sm:min-h-10 lg:w-40"
            containerClassName="min-w-0 flex-1"
          >
            {PAYMENT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectMenu>
        </div>
      </div>

      {filtersActive && (
        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-mute">
          <span>Menampilkan {filtered.length} dari {items.length} kartu.</span>
          <button type="button" onClick={clearFilters} className="min-h-10 font-semibold text-accent hover:underline">
            Hapus filter papan
          </button>
        </div>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {COLUMNS.map((status) => {
          const meta = STATUS_META[status];
          const visible = grouped[status];
          const unpaid = visible.filter((item) => !item.paid && item.price != null).length;
          const overdue = visible.filter((item) => boardSla(item, now) === "overdue").length;
          const isTarget = drag?.over === status;
          return (
            <section
              key={status}
              ref={(element) => {
                columnRefs.current[status] = element;
              }}
              aria-label={`Kolom ${meta.label}`}
              className={`rounded-tag-lg border bg-panel/40 p-3 transition-colors ${
                isTarget ? "border-accent bg-accent/[0.06]" : "border-line"
              }`}
            >
              <header className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden />
                  <h3 className="truncate text-sm font-semibold">{meta.label}</h3>
                </div>
                <span className="mono shrink-0 rounded-tag-sm border border-line px-2 py-0.5 text-xs text-mute">
                  {visible.length}
                </span>
              </header>

              {visible.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-tag-sm border border-line px-2 py-0.5 text-mute">
                    {visible.length} pesanan
                  </span>
                  {unpaid > 0 && (
                    <span className="rounded-tag-sm border border-line px-2 py-0.5 text-mute">
                      {unpaid} belum bayar
                    </span>
                  )}
                  {overdue > 0 && (
                    <span className="rounded-tag-sm border border-danger/30 px-2 py-0.5 text-danger">
                      {overdue} terlambat
                    </span>
                  )}
                </div>
              )}

              <div className="min-h-24 space-y-3">
                {visible.length === 0 && (
                  <p
                    className={`rounded-tag-sm border border-dashed px-3 py-6 text-center text-xs ${
                      isTarget ? "border-accent text-accent" : "border-line text-mute"
                    }`}
                  >
                    {isTarget ? "Lepas di sini" : filtersActive ? "Tidak ada yang cocok" : "Kosong"}
                  </p>
                )}

                {visible.map((order) => {
                  const current = boardStatus(order.status);
                  const due = boardDueDate(order);
                  const bucket = boardSla(order, now);
                  const label = slaLabel(bucket);
                  const busy = busyIds.includes(order.id);
                  const dragged = drag?.order.id === order.id;
                  return (
                    <article
                      key={order.id}
                      className={`rounded-tag-sm border border-line bg-panel/60 p-3 transition-opacity ${
                        busy ? "opacity-70" : ""
                      } ${dragged ? "opacity-30" : ""}`}
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onPointerDown={(event) => startDrag(event, order)}
                          onKeyDown={(event) => onHandleKeyDown(event, order)}
                          disabled={busy}
                          aria-label={`Geser ${order.code} ke status lain`}
                          aria-describedby="board-drag-hint"
                          title="Geser atau pakai panah kiri/kanan"
                          className="grid size-12 shrink-0 touch-none place-items-center rounded-tag-sm border border-line text-mute transition-colors hover:border-[var(--border-2)] hover:text-ink disabled:opacity-40"
                        >
                          <GripVertical aria-hidden className="size-4" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/lacak/${order.code}`}
                              className="mono truncate text-xs font-semibold text-ink hover:underline"
                            >
                              {order.code}
                            </Link>
                            <span className="shrink-0 rounded-tag-sm border border-line px-1.5 py-0.5 text-2xs font-semibold uppercase text-mute">
                              {order.paid ? "Lunas" : order.price != null ? "Belum bayar" : "Harga tbd"}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-sm font-medium">{order.name}</p>
                          <p className="mt-0.5 truncate text-xs text-mute">{order.service ?? "Layanan"}</p>
                        </div>
                      </div>

                      {due && label && (
                        <p
                          className={`mt-2 text-xs font-medium ${
                            bucket === "overdue" ? "text-danger" : bucket === "soon" ? "text-accent" : "text-mute"
                          }`}
                        >
                          {label} · {tanggalJam(due)}
                        </p>
                      )}
                      <p className="mono mt-2 text-xs text-mute">
                        {order.price != null ? rupiah(Number(order.price)) : "—"}
                      </p>

                      <div className="mt-2 flex flex-wrap gap-2">
                        <SelectMenu
                          value={current}
                          disabled={busy}
                          onChange={(next) => {
                            if (STATUSES.includes(next as Status)) void move(order, next as Status);
                          }}
                          className="field min-h-12 flex-1 text-sm sm:min-h-10"
                          containerClassName="min-w-0 flex-1"
                          aria-label={`Ubah status ${order.code}`}
                        >
                          {STATUSES.map((option) => (
                            <option key={option} value={option}>
                              {STATUS_META[option].short}
                            </option>
                          ))}
                        </SelectMenu>
                        <button
                          type="button"
                          disabled={busy || (order.price == null && !order.paid)}
                          onClick={() => void togglePaid(order)}
                          className="btn btn-ghost min-h-12 px-3 text-sm sm:min-h-10"
                          aria-label={order.paid ? `Batalkan lunas ${order.code}` : `Tandai lunas ${order.code}`}
                        >
                          {order.paid ? "Batalkan lunas" : "Tandai lunas"}
                        </button>
                      </div>

                      <div className="mt-2 border-t border-line pt-1 [&>label]:min-h-0 [&>label]:border-0 [&>label]:px-0 [&>label]:py-1">
                        <AdminSelectCode code={order.code} />
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {drag && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 rounded-tag-sm border border-accent bg-panel p-3 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
          style={{
            left: ghostLeft,
            top: Math.max(8, drag.y - drag.offsetY),
            width: ghostWidth,
          }}
        >
          <p className="mono text-xs font-semibold">{drag.order.code}</p>
          <p className="mt-1 truncate text-sm font-medium">{drag.order.name}</p>
          <p className="mt-1 text-xs text-mute">
            {drag.over ? `Lepas di ${STATUS_META[drag.over].short}` : "Tarik ke kolom tujuan"}
          </p>
        </div>
      )}
    </div>
  );
}
