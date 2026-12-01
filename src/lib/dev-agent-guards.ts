export const GUARDED_ACTION_PATTERN =
  /\bgit\s+push\b|\bdb(?::|\s+)push\b|\btruncate\b|\bdrop\s+(?:table|database|schema|column|index|constraint|view|sequence|type|function|trigger|policy)\b|\bdelete\s+from\b|\b(?:db:migrate|migrate|migration|migrasi)\b/i;

export function requiresProductionConfirmation(prompt: string): boolean {
  return GUARDED_ACTION_PATTERN.test(prompt);
}
