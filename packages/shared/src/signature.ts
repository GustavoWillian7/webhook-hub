import crypto from 'crypto';

const SIGNATURE_PREFIX = 't=';
const SIGNATURE_VERSION = 'v1';
const TIMESTAMP_TOLERANCE_SECONDS = 5 * 60; // 5 minutos

/**
 * Gera a string assinada para o HMAC.
 * Formato: `${timestamp}.${body}`
 */
export function signingString(timestamp: number, body: string): string {
  return `${timestamp}.${body}`;
}

/**
 * Assina um corpo com HMAC-SHA256.
 * Retorna a string do header no formato `t=<timestamp>,v1=<hmac>`.
 */
export function sign(secret: string, body: string, timestamp?: number): string {
  const ts = timestamp ?? Math.floor(Date.now() / 1000);
  const signature = crypto.createHmac('sha256', secret).update(signingString(ts, body)).digest('hex');
  return `${SIGNATURE_PREFIX}${ts},${SIGNATURE_VERSION}=${signature}`;
}

interface ParsedSignature {
  timestamp: number;
  signature: string;
}

function parseSignatureHeader(header: string): ParsedSignature | null {
  const parts = header.split(',');
  let timestamp: number | null = null;
  let signature: string | null = null;

  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(SIGNATURE_PREFIX)) {
      const value = trimmed.slice(SIGNATURE_PREFIX.length);
      const parsed = Number(value);
      if (!Number.isNaN(parsed)) timestamp = parsed;
    } else if (trimmed.startsWith(`${SIGNATURE_VERSION}=`)) {
      signature = trimmed.slice(`${SIGNATURE_VERSION}=`.length);
    }
  }

  if (timestamp === null || signature === null) return null;
  return { timestamp, signature };
}

/**
 * Verifica a assinatura de um evento.
 * - Recusa se o header estiver mal formado.
 * - Recusa se o timestamp estiver fora da tolerância (replay attack).
 * - Usa comparação em tempo constante.
 */
export function verify(secret: string, header: string, body: string): boolean {
  const parsed = parseSignatureHeader(header);
  if (!parsed) return false;

  const { timestamp, signature } = parsed;
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > TIMESTAMP_TOLERANCE_SECONDS) {
    return false;
  }

  const expected = crypto.createHmac('sha256', secret).update(signingString(timestamp, body)).digest('hex');

  if (expected.length !== signature.length) return false;

  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'));
  } catch {
    // Tamanhos diferentes ou strings não hexadecimais caem aqui.
    return false;
  }
}
