import { describe, it, expect } from 'vitest';
import { classifyResponse } from '../src/response.js';

describe('classifyResponse', () => {
  it('classifica 2xx como sucesso', () => {
    expect(classifyResponse(200, null)).toBe('success');
    expect(classifyResponse(201, null)).toBe('success');
    expect(classifyResponse(204, null)).toBe('success');
  });

  it('classifica 408, 429 e 5xx como retry', () => {
    expect(classifyResponse(408, null)).toBe('retry');
    expect(classifyResponse(429, null)).toBe('retry');
    expect(classifyResponse(500, null)).toBe('retry');
    expect(classifyResponse(503, null)).toBe('retry');
  });

  it('classifica 4xx (exceto 408/429) como falha permanente', () => {
    expect(classifyResponse(400, null)).toBe('fail');
    expect(classifyResponse(401, null)).toBe('fail');
    expect(classifyResponse(404, null)).toBe('fail');
    expect(classifyResponse(422, null)).toBe('fail');
  });

  it('classifica status nulo como retry', () => {
    expect(classifyResponse(null, new Error('network error'))).toBe('retry');
  });
});
