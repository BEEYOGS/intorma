/**
 * Formatter hitung mundur tenggat SLA dalam bahasa Indonesia yang ringkas.
 */
export function formatSlaCountdown(deadlineIso: string | null | undefined, nowMs = Date.now()): {
  label: string;
  overdue: boolean;
  urgent: boolean;
} {
  if (!deadlineIso) return { label: 'Tanpa tenggat', overdue: false, urgent: false };
  const target = Date.parse(deadlineIso);
  if (!Number.isFinite(target)) return { label: 'Tanggal tidak valid', overdue: false, urgent: false };

  const diffMin = Math.round((target - nowMs) / 60_000);
  const absMin = Math.abs(diffMin);
  const days = Math.floor(absMin / (60 * 24));
  const hours = Math.floor((absMin % (60 * 24)) / 60);
  const mins = absMin % 60;

  const span =
    days > 0
      ? `${days} hari${hours > 0 ? ` ${hours} jam` : ''}`
      : hours > 0
        ? `${hours} jam${mins > 0 ? ` ${mins} mnt` : ''}`
        : `${Math.max(1, mins)} mnt`;

  if (diffMin < 0) {
    return { label: `Terlambat ${span}`, overdue: true, urgent: true };
  }
  return {
    label: `Tersisa ${span}`,
    overdue: false,
    urgent: diffMin <= 6 * 60,
  };
}
