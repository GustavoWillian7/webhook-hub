import request from 'supertest';
import { app } from '../src/app.js';

describe('GET /health', () => {
  it('retorna os status de db e redis', async () => {
    const response = await request(app).get('/health');

    expect([200, 503]).toContain(response.status);
    expect(response.body).toHaveProperty('db');
    expect(response.body).toHaveProperty('redis');
    expect(['ok', 'error']).toContain(response.body.db);
    expect(['ok', 'error']).toContain(response.body.redis);
  });
});
