export interface AuditEntry { actor: string; action: string; target: string; detail: string; at?: string; }
export function formatAudit(e: AuditEntry): string {
  const at = e.at ?? new Date().toISOString();
  return `[${at}] ${e.actor} :: ${e.action} -> ${e.target} :: ${e.detail}`;
}
export function maskSensitive(s: string): string {
  return s.replace(/(\d{4})\d+(\d{4})/g, '$1****$2');
}
