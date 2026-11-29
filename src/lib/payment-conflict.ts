/** Status gateway yang masih bisa berubah menjadi paid setelah admin menandai manual lunas. */
export const ACTIVE_GATEWAY_STATUSES = ["pending", "challenge"] as const;

export type GatewayPaymentRow = {
  id: number;
  status: string;
  order_id_used: string | null;
};

export type GatewayResolution = {
  paymentId: number;
  orderIdUsed: string | null;
  action: "cancel_and_fail";
};

/**
 * Admin menandai order lunas secara manual: tagihan gateway yang masih aktif
 * harus dibatalkan/ditandai gagal supaya tidak muncul dua baris paid.
 */
export function gatewayPaymentsToResolveOnManualPaid(
  rows: readonly GatewayPaymentRow[],
): GatewayResolution[] {
  return rows
    .filter((row) => (ACTIVE_GATEWAY_STATUSES as readonly string[]).includes(row.status))
    .map((row) => ({
      paymentId: row.id,
      orderIdUsed: row.order_id_used,
      action: "cancel_and_fail",
    }));
}

export const REVERSAL_REVIEW_REASON = "reversal_review";

/** Notifikasi gagal pasca-lunas tidak boleh membatalkan pembayaran yang sudah diterima. */
export function keepPaymentPendingAfterFailure(reason: string | undefined): boolean {
  return reason === REVERSAL_REVIEW_REASON;
}
