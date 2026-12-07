/** Pure helpers for the admin WhatsApp outbox view. No DB or credentials here. */

export type OutboxStatus = "pending" | "failed" | "sent" | string;

export type OutboxSummary = {
  pending: number;
  failed: number;
  sent: number;
  overdue: number;
};

export function maskRecipient(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length > 4 ? `••••${digits.slice(-4)}` : "••••";
}

export function isRetryable(status: OutboxStatus): boolean {
  return status === "pending" || status === "failed";
}

export function summarizeOutbox(
  rows: readonly { status: OutboxStatus; next_attempt_at?: string | Date | null }[],
  now = Date.now(),
): OutboxSummary {
  const summary: OutboxSummary = { pending: 0, failed: 0, sent: 0, overdue: 0 };
  for (const row of rows) {
    if (row.status === "pending") {
      summary.pending += 1;
      const due = row.next_attempt_at ? new Date(row.next_attempt_at).getTime() : NaN;
      if (Number.isFinite(due) && due <= now) summary.overdue += 1;
    } else if (row.status === "failed") {
      summary.failed += 1;
    } else if (row.status === "sent") {
      summary.sent += 1;
    }
  }
  return summary;
}
