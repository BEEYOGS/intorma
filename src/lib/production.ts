/**
 * Checklist produksi per pesanan.
 * Semua fungsi di sini murni (tanpa akses jaringan) agar mudah diuji dan dipakai
 * baik oleh server (validasi PATCH) maupun UI admin/pelanggan.
 */
import type { ProductionTask, ServiceCategory } from './types';

export const PRODUCTION_TASK_MAX = 40;
export const PRODUCTION_LABEL_MAX = 80;
const DAY_MS = 86_400_000;

const DESIGN_TEMPLATE = [
  'Brief & riset arah visual',
  'Eksplorasi konsep',
  'Revisi & approval',
  'Finalisasi file',
  'Serah terima',
];

const PRINT_TEMPLATE = [
  'Cek materi & spesifikasi',
  'Siapkan desain layout',
  'Approval desain',
  'Produksi cetak',
  'Quality check',
  'Packing & serah terima',
];

const SERVICE_TEMPLATES: Record<string, string[]> = {
  logo: [
    'Brief & riset brand',
    'Eksplorasi konsep',
    'Revisi & penyempurnaan',
    'Finalisasi file',
    'Serah terima paket logo',
  ],
  'kaos-dtf': [
    'Cek brief, ukuran & jumlah',
    'Mockup desain',
    'Approval desain',
    'Cetak DTF',
    'Press & jahit',
    'Quality check',
    'Packing & serah terima',
  ],
  'spanduk-flexi': [
    'Cek materi & ukuran',
    'Siapkan desain layout',
    'Approval desain',
    'Cetak flexi',
    'Mata ayam & finishing',
    'Quality check',
    'Packing & serah terima',
  ],
  'kartu-nama': [
    'Cek data & jumlah',
    'Siapkan desain layout',
    'Approval desain',
    'Cetak & potong',
    'Quality check',
    'Packing & serah terima',
  ],
  'kemasan': [
    'Cek brief & dieline',
    'Siapkan desain label',
    'Approval desain',
    'Produksi cetak',
    'Finishing & lem',
    'Quality check',
    'Packing & serah terima',
  ],
};

/** Tahap awal yang masuk akal untuk tiap layanan. */
export function productionTemplateFor(
  serviceId: string,
  category: ServiceCategory,
): string[] {
  return SERVICE_TEMPLATES[serviceId] ?? (category === 'design' ? DESIGN_TEMPLATE : PRINT_TEMPLATE);
}

function cleanLabel(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function toIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function randomTaskId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `task-${uuid.slice(0, 8)}`;
  return `task-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function uniqueTaskId(used: Set<string>): string {
  let id = randomTaskId();
  while (used.has(id)) id = randomTaskId();
  return id;
}

/** Buat checklist bawaan tanpa menyentuh data yang sudah ada. */
export function defaultProductionTasks(
  serviceId: string,
  category: ServiceCategory,
  now = Date.now(),
): ProductionTask[] {
  const createdAt = new Date(now).toISOString();
  const used = new Set<string>();
  return productionTemplateFor(serviceId, category).map((label) => {
    const id = uniqueTaskId(used);
    used.add(id);
    return { id, label, done: false, done_at: null, created_at: createdAt };
  });
}

/** Checklist contoh untuk data awal: beberapa tahap pertama sudah selesai. */
export function seedProductionTasks(
  serviceId: string,
  category: ServiceCategory,
  completed = 0,
  now = Date.now(),
): ProductionTask[] {
  return defaultProductionTasks(serviceId, category, now).map((task, index) =>
    index < completed
      ? {
          ...task,
          done: true,
          done_at: new Date(now - (completed - index) * DAY_MS).toISOString(),
        }
      : task,
  );
}

/**
 * Validasi data checklist dari klien.
 * Mengembalikan null bila bentuknya tidak sah; data lama dipakai untuk menjaga
 * waktu selesai/dibuat agar tidak berubah saat toggle.
 */
export function sanitizeProductionTasks(
  input: unknown,
  previous: readonly ProductionTask[] = [],
  now = Date.now(),
): ProductionTask[] | null {
  if (!Array.isArray(input) || input.length > PRODUCTION_TASK_MAX) return null;
  const prevById = new Map(previous.map((task) => [task.id, task]));
  const used = new Set<string>();
  const result: ProductionTask[] = [];

  for (const raw of input) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const item = raw as Record<string, unknown>;
    const label = cleanLabel(typeof item.label === 'string' ? item.label : '');
    if (!label || label.length > PRODUCTION_LABEL_MAX) return null;

    const rawId = typeof item.id === 'string' ? item.id.trim() : '';
    let id = /^[a-zA-Z0-9_-]{3,64}$/.test(rawId) && !used.has(rawId) ? rawId : uniqueTaskId(used);
    while (used.has(id)) id = uniqueTaskId(used);
    used.add(id);

    const previousTask = prevById.get(id) ?? (rawId ? prevById.get(rawId) : undefined);
    const done = item.done === true;
    const doneAt = done
      ? toIso(item.done_at) ?? previousTask?.done_at ?? new Date(now).toISOString()
      : null;
    const createdAt =
      toIso(item.created_at) ?? previousTask?.created_at ?? new Date(now).toISOString();

    result.push({ id, label, done, done_at: doneAt, created_at: createdAt });
  }
  return result;
}

export interface ProductionProgress {
  total: number;
  done: number;
  remaining: number;
  percent: number;
  complete: boolean;
}

export function productionProgress(tasks: readonly ProductionTask[] | undefined): ProductionProgress {
  const total = tasks?.length ?? 0;
  const done = tasks?.filter((task) => task.done).length ?? 0;
  return {
    total,
    done,
    remaining: total - done,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
    complete: total > 0 && done === total,
  };
}

/** Pesan kesalahan bila label tidak boleh ditambahkan. */
export function productionLabelError(
  tasks: readonly ProductionTask[],
  rawLabel: string,
): string | null {
  const label = cleanLabel(rawLabel);
  if (!label) return 'Tulis nama tahap produksi.';
  if (label.length > PRODUCTION_LABEL_MAX) {
    return `Nama tahap maksimal ${PRODUCTION_LABEL_MAX} karakter.`;
  }
  if (tasks.length >= PRODUCTION_TASK_MAX) {
    return `Checklist maksimal ${PRODUCTION_TASK_MAX} tahap.`;
  }
  if (tasks.some((task) => task.label.toLowerCase() === label.toLowerCase())) {
    return 'Tahap dengan nama itu sudah ada.';
  }
  return null;
}

export function appendProductionTask(
  tasks: readonly ProductionTask[],
  rawLabel: string,
  now = Date.now(),
): ProductionTask[] {
  const label = cleanLabel(rawLabel);
  if (productionLabelError(tasks, label)) return [...tasks];
  const used = new Set(tasks.map((task) => task.id));
  return [
    ...tasks,
    {
      id: uniqueTaskId(used),
      label,
      done: false,
      done_at: null,
      created_at: new Date(now).toISOString(),
    },
  ];
}

export function toggleProductionTask(
  tasks: readonly ProductionTask[],
  id: string,
  now = Date.now(),
): ProductionTask[] {
  return tasks.map((task) =>
    task.id === id
      ? {
          ...task,
          done: !task.done,
          done_at: task.done ? null : new Date(now).toISOString(),
        }
      : task,
  );
}

export function removeProductionTask(
  tasks: readonly ProductionTask[],
  id: string,
): ProductionTask[] {
  return tasks.filter((task) => task.id !== id);
}

export function moveProductionTask(
  tasks: readonly ProductionTask[],
  id: string,
  direction: 'up' | 'down',
): ProductionTask[] {
  const index = tasks.findIndex((task) => task.id === id);
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= tasks.length) return [...tasks];
  const next = [...tasks];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Tambahkan tahap template yang belum ada tanpa menimpa urutan manual admin. */
export function mergeProductionTemplate(
  tasks: readonly ProductionTask[],
  serviceId: string,
  category: ServiceCategory,
  now = Date.now(),
): ProductionTask[] {
  const existing = new Set(tasks.map((task) => task.label.toLowerCase()));
  const createdAt = new Date(now).toISOString();
  const used = new Set(tasks.map((task) => task.id));
  const additions = productionTemplateFor(serviceId, category)
    .filter((label) => !existing.has(label.toLowerCase()))
    .slice(0, Math.max(0, PRODUCTION_TASK_MAX - tasks.length))
    .map((label) => {
      const id = uniqueTaskId(used);
      used.add(id);
      return {
        id,
        label,
        done: false,
        done_at: null,
        created_at: createdAt,
      } satisfies ProductionTask;
    });
  return [...tasks, ...additions];
}
