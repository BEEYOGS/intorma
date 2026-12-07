import { createHash } from "node:crypto";

/** Utilitas murni untuk runner migrasi; tidak mengandung koneksi database. */
export function normalizeSql(value: string): string {
  return value.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
}

export function migrationChecksum(value: string): string {
  return createHash("sha256").update(normalizeSql(value)).digest("hex");
}

function splitBySemicolon(text: string): string[] {
  const result: string[] = [];
  let current = "";
  let inDollar = false;
  for (let i = 0; i < text.length; i += 1) {
    if (text.startsWith("$$", i)) {
      inDollar = !inDollar;
      current += "$$";
      i += 1;
      continue;
    }
    if (text[i] === ";" && !inDollar) {
      if (current.trim()) result.push(current.trim());
      current = "";
      continue;
    }
    current += text[i];
  }
  if (current.trim()) result.push(current.trim());
  return result;
}

/**
 * `-- STATEMENT` dipakai untuk migrasi dengan function PL/pgSQL. Fallback
 * memotong `;` di luar blok `$$ ... $$` dan membuang baris komentar penuh.
 */
export function splitSqlStatements(value: string): string[] {
  const text = normalizeSql(value);
  const stripComments = (part: string) =>
    part
      .split("\n")
      .filter((line) => !/^\s*--/.test(line))
      .join("\n");
  if (/^--\s*STATEMENT\s*$/m.test(text)) {
    return text
      .split(/^--\s*STATEMENT\s*$/m)
      .flatMap((part) => splitBySemicolon(stripComments(part)))
      .filter(Boolean);
  }
  return splitBySemicolon(stripComments(text));
}

export type MigrationFile = {
  version: string;
  checksum: string;
  statements: number;
  source: string;
};

export type AppliedMigration = {
  version: string;
  checksum: string;
  success: boolean;
};

export type MigrationPlanItem = MigrationFile & {
  status: "applied" | "pending" | "checksum_mismatch";
};

export type MigrationPlan = {
  items: MigrationPlanItem[];
  pending: MigrationPlanItem[];
  mismatches: MigrationPlanItem[];
};

export function toMigrationFile(
  source: string,
  content: string,
  version = source.replace(/\.sql$/i, ""),
): MigrationFile {
  return {
    version,
    checksum: migrationChecksum(content),
    statements: splitSqlStatements(content).length,
    source,
  };
}

/** Rollback hanya boleh mencabut migrasi terakhir yang berhasil tercatat. */
export function canRollbackVersion(
  version: string,
  applied: readonly AppliedMigration[],
): boolean {
  const appliedVersions = applied
    .filter((row) => row.success && row.version)
    .map((row) => row.version)
    .sort((a, b) => a.localeCompare(b));
  return appliedVersions.length > 0 && appliedVersions[appliedVersions.length - 1] === version;
}

export function buildMigrationPlan(
  files: readonly MigrationFile[],
  applied: readonly AppliedMigration[],
): MigrationPlan {
  const byVersion = new Map(applied.map((row) => [row.version, row]));
  const items = [...files]
    .sort((a, b) => a.version.localeCompare(b.version))
    .map<MigrationPlanItem>((file) => {
      const row = byVersion.get(file.version);
      if (!row) return { ...file, status: "pending" };
      return { ...file, status: row.checksum === file.checksum ? "applied" : "checksum_mismatch" };
    });
  return {
    items,
    pending: items.filter((item) => item.status === "pending"),
    mismatches: items.filter((item) => item.status === "checksum_mismatch"),
  };
}
