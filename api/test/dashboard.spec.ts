import '../src/env';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/main';

/** Executive overview data. */
describe('ops dashboard (e2e)', () => {
  let app: INestApplication;
  let http: any;
  const login = async (phone: string) => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone });
    return (await request(http).post('/api/v1/auth/otp/verify').send({ phone, code: '123456' }).expect(201)).body.token;
  };
  beforeAll(async () => { app = await createApp(); await app.init(); http = app.getHttpServer(); });
  afterAll(() => app.close());

  it('returns KPIs, trends, funnel, lanes, fleet mix and 12 weeks of activity for staff only', async () => {
    const staff = await login('+96890000001');
    const r = await request(http).get('/api/v1/ops/dashboard').set({ Authorization: `Bearer ${staff}` }).expect(200);
    expect(Object.keys(r.body).sort()).toEqual(['daily', 'funnel', 'kpis', 'lanes', 'months', 'now', 'pod', 'truckMix', 'value']);
    expect(r.body.value).toHaveLength(14);
    expect(r.body.pod.signed).toBeLessThanOrEqual(r.body.pod.delivered);
    expect(r.body.kpis).toEqual(expect.objectContaining({ needsQuote: expect.any(Number), toAssign: expect.any(Number) }));
    expect(r.body.months).toHaveLength(6);
    expect(r.body.daily).toHaveLength(84);
    const f = r.body.funnel;
    expect(f.requested).toBeGreaterThanOrEqual(f.quoted);
    expect(f.quoted).toBeGreaterThanOrEqual(f.booked);
    expect(f.booked).toBeGreaterThanOrEqual(f.delivered);
    expect(r.body.lanes[0]).toEqual(expect.objectContaining({ from: expect.any(String), to: expect.any(String), jobs: expect.any(Number) }));
    const board = await request(http).get('/api/v1/ops/shipments?view=board').set({ Authorization: `Bearer ${staff}` }).expect(200);
    expect(board.body.every((x: any) => x.status !== 'CANCELLED')).toBe(true);
    const shipper = await login('+96890000010');
    await request(http).get('/api/v1/ops/dashboard').set({ Authorization: `Bearer ${shipper}` }).expect(403);
  });
});
