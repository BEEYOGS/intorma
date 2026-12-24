/**
 * Generator PDF SPK ringkas (A4 cetak) memakai `pdf-lib`.
 *
 * Tidak menambah dependensi baru dan menormalisasi teks non-WinAnsi agar
 * rendering StandardFonts.Helvetica selalu aman terhadap emoji/simbol khusus.
 */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Order, OrderProof } from '../../src/lib/types';
import { designStageLabel } from '../../src/lib/workflow';
import { buildDriveFolderName } from '../../src/lib/spk-folder';

function pdfSafe(value: string | null | undefined, maxLen = 400): string {
  return String(value ?? '')
    .replace(/→/g, '->')
    .replace(/×/g, 'x')
    .replace(/±/g, '+/-')
    .replace(/—|–/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .trim()
    .slice(0, maxLen);
}

function wrapText(text: string, maxChars: number): string[] {
  const safe = pdfSafe(text, 2000) || '-';
  const out: string[] = [];
  for (const para of safe.split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length <= maxChars) {
        line = candidate;
      } else {
        if (line) out.push(line);
        line = word.slice(0, maxChars);
      }
    }
    if (line) out.push(line);
  }
  return out;
}

export async function generateSpkPdfBytes(
  order: Order,
  latestApprovedProof?: OrderProof | null,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page = doc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();
  const margin = 40;
  let y = height - margin;

  const drawText = (text: string, x: number, size: number, useBold = false, color = rgb(0.1, 0.1, 0.1)) => {
    page.drawText(pdfSafe(text, 240), {
      x,
      y,
      size,
      font: useBold ? bold : font,
      color,
    });
  };

  // Header
  drawText('in.torma — SURAT PERINTAH KERJA (SPK)', margin, 16, true, rgb(0.05, 0.05, 0.05));
  y -= 18;
  drawText(`No. SPK: ${order.workflow.spk_no}   |   Kode Order: ${order.code}`, margin, 10, false, rgb(0.35, 0.35, 0.35));
  y -= 14;
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1,
    color: rgb(0.85, 0.35, 0.1),
  });
  y -= 20;

  const designerCode = order.designer_code || order.workflow.designer || '';
  const folderName = order.drive_folder_name || buildDriveFolderName(order.name, designerCode);
  const sizeLabel =
    order.width_cm && order.height_cm
      ? `${order.width_cm} x ${order.height_cm} cm${order.qty ? ` (qty ${order.qty})` : ''}`
      : order.qty
        ? `${order.qty} ${order.unit_label}`
        : '-';
  const paymentLabel =
    order.paid || order.payment_status === 'approved'
      ? 'LUNAS / TERKONFIRMASI'
      : order.payment_status === 'pending_review'
        ? 'MENUNGGU VERIFIKASI'
        : 'BELUM BAYAR';

  const rows: Array<[string, string]> = [
    ['Pelanggan', order.name],
    ['Layanan / Bahan', order.service_label],
    ['Ukuran / Qty', sizeLabel],
    ['Finishing / Spek', order.spec_summary || '-'],
    ['Prioritas', order.priority === 'urgent' ? 'URGENT' : 'Normal'],
    ['Pembayaran', paymentLabel],
    ['Deadline', order.deadline_at ? new Date(order.deadline_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'],
    ['Kode Desainer', designerCode || '-'],
    ['Nama Folder Kerja', folderName],
    ['Tahap Desain', designStageLabel(order.workflow.design_stage)],
    ['Status QC', order.qc.status.toUpperCase()],
  ];

  for (const [label, value] of rows) {
    drawText(label, margin, 9, true, rgb(0.35, 0.35, 0.35));
    drawText(value, margin + 125, 9.5, label === 'Nama Folder Kerja' || label === 'Prioritas');
    y -= 17;
  }

  if (latestApprovedProof) {
    y -= 4;
    page.drawRectangle({
      x: margin,
      y: y - 34,
      width: width - margin * 2,
      height: 44,
      color: rgb(0.94, 0.98, 0.95),
      borderColor: rgb(0.2, 0.6, 0.35),
      borderWidth: 0.75,
    });
    y -= 6;
    drawText(
      `ACC DISETUJUI (v${latestApprovedProof.version}) — ${latestApprovedProof.decided_at ? new Date(latestApprovedProof.decided_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'}`,
      margin + 10,
      9,
      true,
      rgb(0.1, 0.45, 0.25),
    );
    y -= 14;
    drawText(
      `File terkunci: ${latestApprovedProof.locked_file_url || latestApprovedProof.file_link}`,
      margin + 10,
      8,
      false,
      rgb(0.15, 0.3, 0.2),
    );
    y -= 28;
  }

  const drawSection = (title: string, content: string, maxLines = 8) => {
    if (y < 90) return;
    y -= 8;
    drawText(title, margin, 10, true, rgb(0.1, 0.1, 0.1));
    y -= 14;
    const lines = wrapText(content, 92).slice(0, maxLines);
    for (const line of lines) {
      if (y < 55) break;
      drawText(line, margin, 8.8, false, rgb(0.25, 0.25, 0.25));
      y -= 12.5;
    }
  };

  drawSection('BRIEF & CATATAN PRODUKSI', order.brief || '-', 10);
  drawSection('CATATAN DESAIN / PRE-FLIGHT', [order.workflow.design_note, order.workflow.preflight_note].filter(Boolean).join('\n') || '-', 6);

  if (y > 120) {
    y -= 10;
    drawText('CHECKLIST PRODUKSI', margin, 10, true);
    y -= 15;
    for (const task of (order.production_tasks ?? []).slice(0, 12)) {
      if (y < 55) break;
      drawText(`[${task.done ? 'X' : ' '}] ${task.label}`, margin, 9, false, rgb(0.2, 0.2, 0.2));
      y -= 13;
    }
  }

  // Footer
  page.drawLine({
    start: { x: margin, y: 42 },
    end: { x: width - margin, y: 42 },
    thickness: 0.5,
    color: rgb(0.8, 0.8, 0.8),
  });
  page.drawText(pdfSafe(`Dicetak dari in.torma SPK Generator | Folder: ${folderName}`, 120), {
    x: margin,
    y: 28,
    size: 7.5,
    font,
    color: rgb(0.5, 0.5, 0.5),
  });

  return doc.save();
}
