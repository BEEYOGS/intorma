/**
 * B2B Price Negotiation Floor Engine — tangga negosiasi aman agar margin tetap terjaga.
 */
import { roundPrettyPrice } from './price-tier';

export function computeNegotiationLadder(hpp: number, listPrice: number, offerPrice: number): {
  floorPrice: number;
  midCounter: number;
  decision: 'TERIMA' | 'NEGO_ADMIN' | 'BUTUH_OWNER' | 'TOLAK';
} {
  const cost = Math.max(0, Number(hpp) || 0);
  const list = Math.max(cost, Number(listPrice) || cost);
  const offer = Math.max(0, Number(offerPrice) || 0);
  const floorPrice = roundPrettyPrice(cost / 0.8, 1000); // minimal margin 20%
  const midCounter = roundPrettyPrice((list + floorPrice) / 2, 1000);

  let decision: 'TERIMA' | 'NEGO_ADMIN' | 'BUTUH_OWNER' | 'TOLAK' = 'TOLAK';
  if (offer >= list * 0.92) decision = 'TERIMA';
  else if (offer >= floorPrice) decision = 'NEGO_ADMIN';
  else if (offer >= cost * 1.05) decision = 'BUTUH_OWNER';

  return { floorPrice, midCounter, decision };
}
