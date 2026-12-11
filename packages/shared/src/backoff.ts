/**
 * Atrasos em segundos para retentativas: 10s, 30s, 2min, 10min, 30min, 1h, 3h, 6h.
 * Usa full jitter para espalhar tentativas e evitar thundering herd.
 */
const DELAYS_SECONDS = [10, 30, 120, 600, 1800, 3600, 10800, 21600];
export const MAX_ATTEMPTS = 8;

export function computeBackoff(attemptCount: number): number {
  const index = Math.min(attemptCount, DELAYS_SECONDS.length - 1);
  const base = DELAYS_SECONDS[index];
  const jitter = Math.random() * base;
  return Math.floor(jitter);
}
