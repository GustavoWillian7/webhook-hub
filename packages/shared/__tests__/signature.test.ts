import { describe, it, expect } from 'vitest';
import { sign, verify } from '../src/signature.js';

describe('sign / verify', () => {
  const secret = 'my-secret';
  const body = JSON.stringify({ id: 'evt-1', type: 'order.created' });

  it('aceita uma assinatura válida', () => {
    const header = sign(secret, body);
    expect(verify(secret, header, body)).toBe(true);
  });

  it('recusa assinatura com segredo errado', () => {
    const header = sign(secret, body);
    expect(verify('wrong-secret', header, body)).toBe(false);
  });

  it('recusa corpo alterado', () => {
    const header = sign(secret, body);
    expect(verify(secret, header, body + 'x')).toBe(false);
  });

  it('recusa timestamp expirado', () => {
    const oldTimestamp = Math.floor(Date.now() / 1000) - 6 * 60; // 6 minutos atrás
    const header = sign(secret, body, oldTimestamp);
    expect(verify(secret, header, body)).toBe(false);
  });

  it('recusa header mal formado', () => {
    expect(verify(secret, 'invalid', body)).toBe(false);
  });
});
