export interface BackupSnapshot<T = unknown> {
  kind: 'intorma-backup-snapshot';
  version: 1;
  createdAt: string;
  recordCount: number;
  checksum: string;
  data: T[];
}

export function simpleChecksum(payload: string): string {
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function createBackupSnapshot<T>(data: T[], now: Date = new Date()): BackupSnapshot<T> {
  const serialized = JSON.stringify(data);
  return {
    kind: 'intorma-backup-snapshot',
    version: 1,
    createdAt: now.toISOString(),
    recordCount: data.length,
    checksum: simpleChecksum(serialized),
    data,
  };
}

export function verifyBackupSnapshot<T>(snapshot: BackupSnapshot<T>): boolean {
  if (!snapshot || snapshot.kind !== 'intorma-backup-snapshot' || snapshot.version !== 1) {
    return false;
  }
  if (!Array.isArray(snapshot.data) || snapshot.data.length !== snapshot.recordCount) {
    return false;
  }
  return simpleChecksum(JSON.stringify(snapshot.data)) === snapshot.checksum;
}
