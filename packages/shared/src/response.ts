export type ResponseClass = 'success' | 'retry' | 'fail';

/**
 * Classifica a resposta de uma tentativa de entrega.
 * - 2xx = sucesso
 * - 408, 429, 5xx, timeout ou erro de rede = tentar de novo
 * - outros 4xx = falha permanente
 */
export function classifyResponse(statusCode: number | null, _error: unknown): ResponseClass {
  if (statusCode === null) return 'retry';

  if (statusCode >= 200 && statusCode < 300) return 'success';
  if (statusCode === 408 || statusCode === 429 || statusCode >= 500) return 'retry';
  if (statusCode >= 400 && statusCode < 500) return 'fail';

  return 'retry';
}
