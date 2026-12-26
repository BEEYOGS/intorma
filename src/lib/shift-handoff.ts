/**
 * Generator catatan serah terima shift operator studio (Pagi -> Sore).
 */
export function buildShiftHandoffNote(input: {
  outgoingOperator: string;
  incomingOperator: string;
  completedJobs: number;
  pendingJobs: number;
  blockers?: string;
}): string {
  const lines = [
    `*Serah Terima Shift in.torma*`,
    `Dari: ${input.outgoingOperator} → Ke: ${input.incomingOperator}`,
    `• Selesai shift ini: ${input.completedJobs} order`,
    `• Masih antre: ${input.pendingJobs} order`,
    `• Kendala / Catatan: ${input.blockers?.trim() || 'Tidak ada kendala.'}`,
  ];
  return lines.join('\n');
}
