/**
 * Generator string vCard 3.0 aman untuk QR code kartu nama digital.
 */
function escapeVCard(val: string): string {
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, ' ')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .trim();
}

export function buildVCard(input: {
  fullName: string;
  org?: string;
  title?: string;
  phone?: string;
  email?: string;
  url?: string;
}): string {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCard(input.fullName)}`,
  ];
  if (input.org) lines.push(`ORG:${escapeVCard(input.org)}`);
  if (input.title) lines.push(`TITLE:${escapeVCard(input.title)}`);
  if (input.phone) lines.push(`TEL;TYPE=CELL:${escapeVCard(input.phone)}`);
  if (input.email) lines.push(`EMAIL:${escapeVCard(input.email)}`);
  if (input.url) lines.push(`URL:${input.url.trim()}`);
  lines.push('END:VCARD');
  return lines.join('\n');
}
