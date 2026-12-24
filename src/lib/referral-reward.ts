/**
 * Engine perhitungan bonus & diskon program referral pelanggan.
 */
export function calculateReferralReward(friendOrderAmount: number): {
  eligible: boolean;
  referrerBonus: number;
  friendDiscount: number;
} {
  const amount = Math.max(0, Math.round(Number(friendOrderAmount) || 0));
  if (amount < 100_000) {
    return { eligible: false, referrerBonus: 0, friendDiscount: 0 };
  }
  return {
    eligible: true,
    referrerBonus: Math.min(50_000, Math.round(amount * 0.05)),
    friendDiscount: Math.min(35_000, Math.round(amount * 0.05)),
  };
}
