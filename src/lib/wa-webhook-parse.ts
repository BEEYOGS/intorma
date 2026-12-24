/**
 * Parser payload webhook WhatsApp lintas provider (GoWA v10, Fonnte, Meta Cloud, OpenWA).
 */
export interface ParsedIncomingWa {
  sender: string;
  text: string;
  orderCode: string | null;
  isGroup: boolean;
}

export function parseIncomingWaWebhook(body: Record<string, unknown> | null | undefined): ParsedIncomingWa {
  if (!body || typeof body !== 'object') {
    return { sender: '', text: '', orderCode: null, isGroup: false };
  }
  const payload = body.payload as Record<string, unknown> | undefined;
  const data = body.data as Record<string, unknown> | undefined;
  const messageObj = payload?.message as Record<string, unknown> | undefined;
  const metaMsg = (
    ((body.entry as Array<Record<string, unknown>> | undefined)?.[0]?.changes as Array<Record<string, unknown>> | undefined)?.[0]
      ?.value as Record<string, unknown> | undefined
  )?.messages as Array<Record<string, unknown>> | undefined;

  const rawSender = String(
    body.sender ??
      body.from ??
      payload?.from ??
      data?.from ??
      metaMsg?.[0]?.from ??
      '',
  );
  const isGroup = rawSender.endsWith('@g.us');
  const sender = rawSender.replace(/@.+$/, '').replace(/\D+/g, '');

  const text = String(
    body.message ??
      messageObj?.text ??
      (messageObj?.conversation as string | undefined) ??
      payload?.body ??
      data?.body ??
      ((metaMsg?.[0]?.text as Record<string, unknown> | undefined)?.body ?? '') ??
      '',
  ).trim();

  const match = /\b(INT-\d{9,12})\b/i.exec(text);
  return {
    sender,
    text,
    orderCode: match ? match[1].toUpperCase() : null,
    isGroup,
  };
}
