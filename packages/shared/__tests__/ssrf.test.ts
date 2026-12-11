import { describe, it, expect } from 'vitest';
import { isUnsafeDestination } from '../src/ssrf.js';

describe('isUnsafeDestination', () => {
  it('permite URLs públicas', () => {
    expect(isUnsafeDestination('https://example.com/webhooks', false)).toBe(false);
    expect(isUnsafeDestination('https://api.example.com:8080/hook', false)).toBe(false);
  });

  it('bloqueia localhost', () => {
    expect(isUnsafeDestination('http://localhost:3000/hook', false)).toBe(true);
  });

  it('bloqueia IPs privados', () => {
    expect(isUnsafeDestination('http://10.0.0.1/hook', false)).toBe(true);
    expect(isUnsafeDestination('http://192.168.1.1/hook', false)).toBe(true);
    expect(isUnsafeDestination('http://172.16.0.1/hook', false)).toBe(true);
    expect(isUnsafeDestination('http://127.0.0.1/hook', false)).toBe(true);
  });

  it('bloqueia metadata de nuvem', () => {
    expect(isUnsafeDestination('http://169.254.169.254/latest/meta-data/', false)).toBe(true);
    expect(isUnsafeDestination('http://metadata.google.internal/', false)).toBe(true);
  });

  it('permite URLs privadas quando allowPrivate=true', () => {
    expect(isUnsafeDestination('http://localhost:3000/hook', true)).toBe(false);
  });
});
