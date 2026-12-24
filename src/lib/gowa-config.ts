/**
 * Validator konfigurasi GoWA (Go WhatsApp Web Multi-Device) & generator docker-compose.
 */
import { normalizeWA } from './format';

export const STUDIO_DEFAULT_WA = '6289617607952';

export interface GowaEnvInput {
  baseUrl?: string;
  username?: string;
  password?: string;
  deviceId?: string;
}

export function validateGowaConfig(input: GowaEnvInput): {
  ok: boolean;
  normalizedUrl: string;
  devicePhone: string;
  missing: string[];
} {
  const normalizedUrl = (input.baseUrl ?? '').trim().replace(/\/+$/, '');
  const devicePhone = normalizeWA(input.deviceId || STUDIO_DEFAULT_WA) || STUDIO_DEFAULT_WA;
  const missing: string[] = [];
  if (!normalizedUrl || !/^https?:\/\//i.test(normalizedUrl)) missing.push('GOWA_BASE_URL');
  if (!(input.username ?? '').trim()) missing.push('GOWA_USERNAME');
  if (!(input.password ?? '').trim()) missing.push('GOWA_PASSWORD');
  return {
    ok: missing.length === 0,
    normalizedUrl,
    devicePhone,
    missing,
  };
}

export function buildGowaDockerComposeSnippet(input: {
  webhookUrl: string;
  port?: number;
  devicePhone?: string;
}): string {
  const port = input.port ?? 3000;
  const phone = normalizeWA(input.devicePhone || STUDIO_DEFAULT_WA) || STUDIO_DEFAULT_WA;
  return [
    'services:',
    '  gowa:',
    '    image: aldinokemal2104/go-whatsapp-web-multidevice:latest',
    '    container_name: intorma-gowa',
    '    restart: unless-stopped',
    '    ports:',
    `      - "${port}:3000"`,
    '    environment:',
    '      - APP_BASIC_AUTH=admin:<GANTI_PASSWORD_KUAT>',
    '      - APP_PORT=3000',
    `      - WHATSAPP_WEBHOOK=${input.webhookUrl}`,
    `      - WHATSAPP_WEBHOOK_SECRET=<SAMA_DENGAN_WA_WEBHOOK_SECRET>`,
    `      # Nomor studio default: ${phone}`,
    '    volumes:',
    '      - gowa_data:/app/storages',
    'volumes:',
    '  gowa_data:',
  ].join('\n');
}
