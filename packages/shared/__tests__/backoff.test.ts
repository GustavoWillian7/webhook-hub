import { describe, it, expect } from 'vitest';
import { computeBackoff, MAX_ATTEMPTS } from '../src/backoff.js';

describe('computeBackoff', () => {
  it('retorna um valor entre 0 e o atraso máximo esperado para cada tentativa', () => {
    const expectedMaxSeconds = [10, 30, 120, 600, 1800, 3600, 10800, 21600];

    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      const result = computeBackoff(i);
      expect(result).toBeGreaterThanOrEqual(0);
      expect(result).toBeLessThanOrEqual(expectedMaxSeconds[i]);
    }
  });

  it('não extrapola o índice máximo', () => {
    const result = computeBackoff(MAX_ATTEMPTS + 10);
    expect(result).toBeGreaterThanOrEqual(0);
    expect(result).toBeLessThanOrEqual(21600);
  });
});
