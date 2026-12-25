export function buildProductionFileName(input: {
  orderCode: string;
  serviceId: string;
  sizeLabel?: string;
  qty?: number;
  ext?: string;
  date?: Date;
}): string {
  const d = input.date ?? new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const parts = [stamp, clean(input.orderCode || 'ORD'), clean(input.serviceId || 'PRINT')];
  if (input.sizeLabel) parts.push(clean(input.sizeLabel));
  if (input.qty && input.qty > 0) parts.push(`${Math.floor(input.qty)}PCS`);
  const ext = (input.ext || 'pdf').replace(/^\.+/, '').toLowerCase() || 'pdf';
  return `${parts.filter(Boolean).join('_')}.${ext}`;
}
