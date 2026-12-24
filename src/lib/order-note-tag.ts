/**
 * Generator tag instruksi singkat untuk papan antrean SPK produksi.
 */
export function buildSpkTags(input: {
  eyeletCount?: number;
  laminated?: 'doff' | 'glossy' | null;
  urgent?: boolean;
  install?: boolean;
}): string[] {
  const tags: string[] = [];
  if (input.urgent) tags.push('[KILAT]');
  if (input.eyeletCount && input.eyeletCount > 0) tags.push(`[MA${input.eyeletCount}]`);
  if (input.laminated) tags.push(`[LAM-${input.laminated.toUpperCase()}]`);
  if (input.install) tags.push('[PASANG]');
  return tags;
}
