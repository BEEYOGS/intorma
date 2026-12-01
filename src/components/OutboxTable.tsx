"use client";

import { useMemo, useState } from "react";
import { discardWaOutbox, retryWaOutbox } from "@/app/actions";
import { tanggalJam } from "@/lib/format";
import { isRetryable, maskRecipient } from "@/lib/notification-health";
import { SelectMenu } from "@/components/SelectMenu";

type OutboxRow = {
  id: string;
  to_number: string;
  status: string;
  attempts: number;
  last_error: string;
  next_attempt_at: string;
  created_at: string;
  sent_at: string | null;
  preview: string;
};

const FILTERS = [
  { value: "all", label: "Semua" },
  { value: "pending", label: "Menunggu" },
  { value: "failed", label: "Gagal" },
  { value: "sent", label: "Terkirim" },
] as const;

export function OutboxTable({ rows }: { rows: OutboxRow[] }) {
  const [filter, setFilter] = useState<string>("all");
  const visible = useMemo(
    () => (filter === "all" ? rows : rows.filter((row) => row.status === filter)),
    [filter, rows],
  );

  return (
    <div>
      <div data-motion="reveal" className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <label className="w-full sm:w-auto">
          <span className="label">Status</span>
          <SelectMenu
            value={filter}
            onChange={setFilter}
            className="field cursor-pointer"
          >
            {FILTERS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </SelectMenu>
        </label>
        <span className="text-xs text-mute">{visible.length} dari {rows.length} entri</span>
      </div>

      {visible.length === 0 ? (
        <p className="text-sm text-mute">Tidak ada pesan pada filter ini.</p>
      ) : (
        <div data-motion="reveal" className="overflow-x-auto rounded-tag-lg border border-line">
          <table className="w-full min-w-[42rem] text-sm">
            <thead className="bg-panel/60 text-xs uppercase tracking-[0.14em] text-mute">
              <tr>
                <th scope="col" className="px-4 py-3 text-left">Tujuan</th>
                <th scope="col" className="px-4 py-3 text-left">Status</th>
                <th scope="col" className="px-4 py-3 text-left">Percobaan</th>
                <th scope="col" className="px-4 py-3 text-left">Waktu</th>
                <th scope="col" className="px-4 py-3 text-left">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">
                    <span className="mono text-xs font-semibold">{maskRecipient(row.to_number)}</span>
                    <p className="mt-1 max-w-xs truncate text-xs text-mute" title={row.preview}>
                      {row.preview}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={row.status === "failed" ? "font-semibold text-danger" : ""}>
                      {row.status}
                    </span>
                    {row.last_error && (
                      <p className="mt-1 max-w-xs truncate text-xs text-mute" title={row.last_error}>
                        {row.last_error}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{Number(row.attempts)}</td>
                  <td className="px-4 py-3 text-xs text-mute">
                    <span className="block">
                      {row.sent_at ? `Terkirim ${tanggalJam(row.sent_at)}` : `Dibuat ${tanggalJam(row.created_at)}`}
                    </span>
                    {isRetryable(row.status) && (
                      <span className="block">Jalan lagi {tanggalJam(row.next_attempt_at)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {isRetryable(row.status) ? (
                      <div className="flex flex-wrap gap-2">
                        <form action={retryWaOutbox}>
                          <input type="hidden" name="id" value={row.id} />
                          <button
                            type="submit"
                            aria-label={`Ulangi pesan ${maskRecipient(row.to_number)}`}
                            className="min-h-12 rounded-tag-sm border border-accent/30 bg-accent/10 px-3 text-xs font-semibold text-accent-strong"
                          >
                            Ulangi
                          </button>
                        </form>
                        {row.status === "failed" && (
                          <form action={discardWaOutbox}>
                            <input type="hidden" name="id" value={row.id} />
                            <button
                              type="submit"
                              aria-label={`Hapus pesan gagal ${maskRecipient(row.to_number)}`}
                              className="min-h-12 rounded-tag-sm border border-line px-3 text-xs font-semibold text-mute"
                            >
                              Hapus
                            </button>
                          </form>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-mute">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
