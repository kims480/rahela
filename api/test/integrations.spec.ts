import '../src/env';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/common/prisma.service';

/** Ministry API keys, government data endpoints, MCP server, tracking log and the super-admin data manager. */
describe('government API, MCP and data manager (e2e)', () => {
  let app: INestApplication;
  let http: any;
  let prisma: PrismaService;
  const tok: Record<string, string> = {};
  let key = '', clientId = '';
  const login = async (phone: string) => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone });
    return (await request(http).post('/api/v1/auth/otp/verify').send({ phone, code: '123456' }).expect(201)).body.token;
  };
  const as = (k: string) => ({ Authorization: `Bearer ${tok[k]}` });
  const rpc = (body: object, k = key) => request(http).post('/api/v1/mcp').set('X-API-Key', k).send(body);

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    tok.admin = await login('+96890000002');
    tok.dispatcher = await login('+96890000001');
    tok.driver = await login('+96890000020');
  });
  afterAll(async () => {
    if (clientId) await prisma.apiClient.delete({ where: { id: clientId } }).catch(() => undefined);
    await app.close();
  });

  it('only admins issue keys; the key is shown once and stored hashed', async () => {
    await request(http).post('/api/v1/ops/api-clients').set(as('dispatcher')).send({ name: 'x', organization: 'y', scopes: ['trucks'] }).expect(403);
    const r = await request(http).post('/api/v1/ops/api-clients').set(as('admin'))
      .send({ name: 'Test', organization: 'Ministry of Transport', scopes: ['trucks', 'tracking', 'shipments', 'track'] }).expect(201);
    key = r.body.key; clientId = r.body.client.id;
    expect(key).toMatch(/^rhl_live_/);
    expect(r.body.client.keyHash).toBeUndefined();
    const row = await prisma.apiClient.findUnique({ where: { id: clientId } });
    expect(row!.keyHash).not.toContain(key);
  });

  it('driver GPS is kept as a tracking log', async () => {
    const before = await prisma.locationPing.count();
    const r = await request(http).post('/api/v1/driver/location').set(as('driver')).send({ lat: 23.7, lng: 57.9, speedKmh: 64 }).expect(201);
    if (r.body.updated) expect(await prisma.locationPing.count()).toBe(before + r.body.updated);
  });

  it('serves government data by scope and logs every call', async () => {
    await request(http).get('/api/v1/gov/trucks').expect(401);
    const t = await request(http).get('/api/v1/gov/trucks?limit=5').set('X-API-Key', key).expect(200);
    expect(t.body.data[0]).toHaveProperty('plate');
    const tr = await request(http).get('/api/v1/gov/tracking?limit=10').set('X-API-Key', key).expect(200);
    expect(Array.isArray(tr.body.data)).toBe(true);
    const s = await request(http).get('/api/v1/gov/shipments?limit=3').set('X-API-Key', key).expect(200);
    expect(s.body.data[0].driver?.phone).toBeUndefined(); // no personal data without approval
    const td = await request(http).get('/api/v1/gov/transport-documents?limit=2').set('X-API-Key', key).expect(200);
    if (td.body.data.length) { expect(td.body.data[0].number).toMatch(/^TD-/); expect(td.body.data[0].recipient?.phone).toBeUndefined(); }
    await request(http).get('/api/v1/gov/invoices').set('X-API-Key', key).expect(403); // scope not granted
    // Calls are recorded after the response is sent, so give the last one a moment to land.
    let statuses: number[] = [];
    for (let i = 0; i < 50 && !statuses.includes(403); i++) {
      if (i) await new Promise((r) => setTimeout(r, 100));
      const calls = await request(http).get(`/api/v1/ops/api-clients/calls?clientId=${clientId}`).set(as('admin')).expect(200);
      statuses = calls.body.map((c: any) => c.status);
    }
    expect(statuses).toEqual(expect.arrayContaining([200, 403]));
  });

  it('MCP: initialize, list tools by scope, call a tool', async () => {
    const i = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } }).expect(200);
    expect(i.body.result.serverInfo.name).toBe('rahelah');
    await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' }).expect(202);
    const l = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }).expect(200);
    const names = l.body.result.tools.map((t: any) => t.name);
    expect(names).toContain('track_shipment');
    expect(names).not.toContain('list_invoices');
    const ref = (await prisma.shipment.findFirst())!.ref;
    const c = await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'track_shipment', arguments: { ref } } }).expect(200);
    expect(c.body.result.structuredContent.data.ref).toBe(ref);
    const bad = await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'list_invoices', arguments: {} } }).expect(200);
    expect(bad.body.result.isError).toBe(true);
  });

  it('revoked keys stop working', async () => {
    await request(http).post(`/api/v1/ops/api-clients/${clientId}/revoke`).set(as('admin')).expect(201);
    await request(http).get('/api/v1/gov/trucks').set('X-API-Key', key).expect(401);
  });

  it('data manager: create, edit, delete with audit; financial records are voided, not deleted', async () => {
    await request(http).get('/api/v1/ops/data').set(as('dispatcher')).expect(403);
    const c = await request(http).post('/api/v1/ops/data/companies').set(as('admin')).send({ name: 'CRUD Test Co', type: 'SHIPPER', city: 'Sohar' }).expect(201);
    const e = await request(http).patch(`/api/v1/ops/data/companies/${c.body.id}`).set(as('admin')).send({ city: 'Muscat' }).expect(200);
    expect(e.body.city).toBe('Muscat');
    expect((await request(http).delete(`/api/v1/ops/data/companies/${c.body.id}`).set(as('admin')).expect(200)).body.result).toBe('deleted');
    const inv = await prisma.invoice.findFirst({ where: { status: { not: 'VOID' } } });
    const d = await request(http).delete(`/api/v1/ops/data/invoices/${inv!.id}`).set(as('admin')).expect(200);
    expect(d.body.result).toBe('Voided');
    expect((await prisma.invoice.findUnique({ where: { id: inv!.id } }))!.status).toBe('VOID');
    await prisma.invoice.update({ where: { id: inv!.id }, data: { status: inv!.status } });
    expect(await prisma.auditLog.count({ where: { entityId: c.body.id, action: { startsWith: 'admin.' } } })).toBe(3);
  });
});
