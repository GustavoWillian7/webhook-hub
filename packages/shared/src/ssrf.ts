import { URL } from 'url';

/**
 * Verifica se uma URL de destino aponta para um endereço privado,
 * localhost ou metadata de nuvem. Em desenvolvimento, a verificação pode
 * ser relaxada via ALLOW_PRIVATE_DESTINATIONS=true.
 */
export function isUnsafeDestination(urlString: string, allowPrivate = false): boolean {
  if (allowPrivate) return false;

  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    return true;
  }

  if (!['http:', 'https:'].includes(url.protocol)) return true;

  const hostname = url.hostname.toLowerCase();

  // Bloqueia hostnames perigosos.
  if (hostname === 'localhost' || hostname === 'metadata.google.internal') return true;
  if (hostname === '169.254.169.254') return true; // IMDS AWS/Azure/GCP

  // Bloqueia TLDs reservados para uso privado.
  if (hostname.endsWith('.internal') || hostname.endsWith('.local')) return true;

  // Tenta resolver e verificar IP privado (simplificado).
  const ipMatch = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipMatch) {
    const [, a, b] = ipMatch.map(Number);
    if (!isPublicIp(a, b)) return true;
  }

  return false;
}

function isPublicIp(a: number, b: number): boolean {
  // Loopback
  if (a === 127) return false;
  // Private ranges
  if (a === 10) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  // Link-local
  if (a === 169 && b === 254) return false;
  // Multicast
  if (a >= 224 && a <= 239) return false;
  // Broadcast/Reserved
  if (a >= 240) return false;
  // 0.0.0.0/8
  if (a === 0) return false;

  return true;
}
