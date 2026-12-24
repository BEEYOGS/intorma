/**
 * Ubah nama layanan menjadi slug URL/ID aman (`a-z`, `0-9`, `-`).
 */
export function slugifyId(input: string, maxLength = 60): string {
  return String(input ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}
