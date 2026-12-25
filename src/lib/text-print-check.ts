export interface TextCheckIssue {
  code: 'double_space' | 'double_punct' | 'excessive_caps' | 'short_phone';
  message: string;
}

export function checkPrintText(text: string): TextCheckIssue[] {
  const issues: TextCheckIssue[] = [];
  if (!text) return issues;

  if (/ {2,}/.test(text)) {
    issues.push({ code: 'double_space', message: 'Ditemukan spasi ganda yang bisa mengganggu kerapian tata letak.' });
  }
  if (/[!?.,]{3,}/.test(text)) {
    issues.push({ code: 'double_punct', message: 'Tanda baca berulang berlebihan ditemukan.' });
  }
  const letters = text.replace(/[^A-Za-z]/g, '');
  if (letters.length >= 20) {
    const upper = letters.replace(/[^A-Z]/g, '').length;
    if (upper / letters.length > 0.85) {
      issues.push({ code: 'excessive_caps', message: 'Hampir seluruh teks memakai HURUF KAPITAL — pertimbangkan kalimat normal agar lebih mudah dibaca.' });
    }
  }
  const phones = text.match(/\b(?:\+?62|08)\d[\d\s-]{3,15}/g) ?? [];
  for (const raw of phones) {
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 10) {
      issues.push({ code: 'short_phone', message: `Nomor telepon "${raw.trim()}" terlihat terlalu pendek (${digits.length} digit).` });
      break;
    }
  }
  return issues;
}
