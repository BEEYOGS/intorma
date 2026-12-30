import { z } from 'zod';
import { ROLE_KEYS } from '../../src/lib/rbac';

const quoteValue = z.union([z.number().finite(), z.string().trim().max(32)]);
const selectionValue = z.union([
  z.string().max(120),
  z.array(z.string().max(120)).max(500),
]);

export const createOrderRequestSchema = z
  .object({
    serviceId: z.string().trim().min(1, 'Layanan tidak ditemukan atau sedang nonaktif.').max(100),
    name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(160),
    wa: z.string().trim().min(5, 'Nomor WhatsApp tidak valid (contoh: 081234567890).').max(40),
    brief: z.string().trim().max(10_000, 'Brief pesanan terlalu panjang.'),
    fileLink: z.string().trim().max(2_048, 'Tautan file terlalu panjang.').optional().default(''),
    fileName: z.string().trim().max(200, 'Nama file terlalu panjang.').optional().default(''),
    promoCode: z.string().trim().max(80, 'Kode promo tidak valid.').optional().default(''),
    deadlineAt: z.union([z.string().trim().max(80), z.null()]).optional(),
    qty: quoteValue.optional(),
    widthCm: quoteValue.optional(),
    heightCm: quoteValue.optional(),
    selected: z.record(z.string(), selectionValue).optional(),
    designAck: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.fileLink) {
      // Unggahan lewat Google Drive menghasilkan tautan RELATIF
      // `/api/upload/<kode>?t=...` (lihat server/routes/drive.ts). Sebelumnya
      // hanya URL http(s) absolut yang diterima, sehingga SETIAP berkas hasil
      // unggah ditolak dengan "Tautan file harus URL http(s) yang valid" dan
      // fitur unggah praktis tidak pernah bisa dipakai memesan.
      const isInternalUpload = /^\/api\/upload\/[A-Za-z0-9_-]{4,40}(\?[^\s]*)?$/.test(value.fileLink);
      if (!isInternalUpload) {
        try {
          const url = new URL(value.fileLink);
          if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('protocol');
        } catch {
          ctx.addIssue({
            code: 'custom',
            path: ['fileLink'],
            message: 'Tautan file harus URL http(s) yang valid atau tautan unggahan studio.',
          });
        }
      }
    }
    if (typeof value.deadlineAt === 'string') {
      const timestamp = Date.parse(value.deadlineAt);
      if (!Number.isFinite(timestamp)) {
        ctx.addIssue({ code: 'custom', path: ['deadlineAt'], message: 'Jadwal target selesai tidak valid.' });
      } else if (timestamp < Date.now() - 60_000) {
        ctx.addIssue({ code: 'custom', path: ['deadlineAt'], message: 'Jadwal target selesai sudah lewat.' });
      }
    }
    if (value.selected && Object.keys(value.selected).length > 50) {
      ctx.addIssue({ code: 'custom', path: ['selected'], message: 'Terlalu banyak pilihan spesifikasi.' });
    }
  });

export const paymentChargeRequestSchema = z.object({
  code: z.string().trim().min(1, 'Kode pesanan tidak valid.').max(32),
  method: z.enum(['qris', 'bca_va', 'bni_va', 'bri_va', 'permata_va']).optional().default('qris'),
  forceNew: z.boolean().optional(),
});

const providerScalar = z.union([z.string(), z.number().finite()]).transform(String);

export const midtransWebhookRequestSchema = z
  .object({
    order_id: z.string().trim().min(1).max(64),
    status_code: providerScalar.pipe(z.string().regex(/^\d{3}$/, 'Kode status Midtrans tidak valid.')),
    gross_amount: providerScalar.pipe(z.string().regex(/^\d+(?:\.\d{1,2})?$/, 'Nominal Midtrans tidak valid.')),
    signature_key: z.string().regex(/^[0-9a-f]{128}$/i, 'Signature Midtrans tidak valid.'),
  })
  .passthrough();

export const driveUploadInitRequestSchema = z.object({
  fileName: z.string().trim().min(1, 'Nama file wajib diisi.').max(200, 'Nama file terlalu panjang (maks 200 karakter).'),
  mimeType: z.string().trim().max(150).optional().default('application/octet-stream'),
  fileSize: z.coerce
    .number('Ukuran file tidak valid.')
    .finite('Ukuran file tidak valid.')
    .int('Ukuran file tidak valid.')
    .positive('Ukuran file tidak valid.')
    .max(200 * 1024 * 1024, 'Ukuran file terlalu besar (maks 200 MB).'),
});

export const driveUploadFinalizeRequestSchema = z.object({
  driveFileId: z.string().regex(/^[A-Za-z0-9_-]{10,200}$/, 'ID file Google Drive tidak valid.'),
});

const roleKeySchema = z.enum(ROLE_KEYS);

export const adminUserRolesRequestSchema = z.object({
  roles: z
    .array(z.string().trim().transform((value) => value.toUpperCase()).pipe(roleKeySchema))
    .min(1, 'Minimal satu role harus dipilih.')
    .max(ROLE_KEYS.length),
});

export const adminCreateUserRequestSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'Username wajib diisi.')
    .max(60, 'Username maksimal 60 karakter.')
    .regex(/^[A-Za-z0-9._@-]+$/, 'Username hanya boleh berisi huruf, angka, titik, garis bawah, @, atau strip.'),
  password: z
    .string()
    .min(8, 'Password minimal 8 karakter.')
    .max(200, 'Password maksimal 200 karakter.'),
  label: z.string().trim().max(80, 'Label maksimal 80 karakter.').optional().default(''),
  roles: z
    .array(z.string().trim().transform((value) => value.toUpperCase()).pipe(roleKeySchema))
    .min(1, 'Minimal satu role harus dipilih.')
    .max(ROLE_KEYS.length)
    .optional(),
});

export const adminChangePasswordRequestSchema = z.object({
  current: z.string().min(1, 'Password saat ini wajib diisi.').max(200),
  next: z.string().min(8, 'Password baru minimal 8 karakter.').max(200, 'Password baru maksimal 200 karakter.'),
});

const optionalPriceSchema = z.union([
  z.null(),
  z.literal(''),
  z.number().finite('Nominal harga tidak valid.').min(0, 'Harga tidak boleh negatif.').max(1_000_000_000, 'Nominal harga terlalu besar.'),
  z
    .string()
    .trim()
    .refine((value) => value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 1_000_000_000, 'Nominal harga tidak valid.')
    .transform((value) => Number(value)),
]);

export const adminOrderPatchRequestSchema = z
  .object({
    status: z.enum(['menunggu', 'dikerjakan', 'revisi', 'selesai', 'batal']).optional(),
    forceStatus: z.boolean().optional(),
    paid: z.boolean().optional(),
    payment_status: z.enum(['none', 'pending_review', 'approved', 'rejected', 'paid']).optional(),
    price: optionalPriceSchema.optional(),
    admin_note: z.string().max(4_000, 'Catatan admin terlalu panjang.').optional(),
    deadline_at: z.union([z.string().trim().max(80), z.null()]).optional(),
    production_tasks: z.unknown().optional(),
    qc: z.unknown().optional(),
    workflow: z.unknown().optional(),
    order_type: z.enum(['ONLINE', 'OFFLINE_STORE', 'OFFLINE_WHATSAPP']).optional(),
    file_status: z.enum(['belum_ada', 'link_dikirim', 'upload_web', 'perlu_follow_up', 'siap_cetak']).optional(),
    spec_summary: z.string().max(2_000, 'Ringkasan spesifikasi terlalu panjang.').optional(),
    priority: z.enum(['normal', 'urgent']).optional(),
    customer_notified: z.boolean().optional(),
  })
  .strict();

export const adminFieldPatchRequestSchema = z.object({
  field: z.record(z.string(), z.unknown()),
});
