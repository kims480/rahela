import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBody, ApiExcludeEndpoint, ApiHeader, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ApiClient } from '@prisma/client';
import { Public } from '../common/auth';
import { ApiCallLogger, ApiKeyGuard, Scope } from './api-keys';
import { GovService } from './gov.service';

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

interface Tool {
  name: string; title: string; description: string; scope: Scope | Scope[] | null;
  inputSchema: Record<string, unknown>;
  run: (gov: GovService, args: any, client: ApiClient) => Promise<any> | any;
}
const str = (description: string, extra: object = {}) => ({ type: 'string', description, ...extra });
const DATES = { from: str('Start, ISO date (e.g. 2026-12-01)'), to: str('End, ISO date') };

/** The tools AI agents can call. Each tool needs one of the listed key scopes. */
export const TOOLS: Tool[] = [
  { name: 'track_shipment', title: 'Track a shipment', scope: ['track', 'shipments'],
    description: 'Status, route, milestones and last known position of one shipment, by its reference (e.g. RHL-1042). No prices or personal data.',
    inputSchema: { type: 'object', properties: { ref: str('Shipment reference, e.g. RHL-1042') }, required: ['ref'] },
    run: (g, a) => g.track(String(a.ref)) },
  { name: 'estimate_price', title: 'Estimate a price', scope: 'estimate',
    description: 'Indicative price range in OMR including 5% VAT for a trip between two Omani cities. A dispatcher confirms the final fixed price.',
    inputSchema: { type: 'object', properties: {
      from_city: str('Pickup city', { enum: ['Muscat', 'Barka', 'Sohar', 'Nizwa', 'Ibri', 'Sur', 'Duqm', 'Salalah'] }),
      to_city: str('Drop-off city', { enum: ['Muscat', 'Barka', 'Sohar', 'Nizwa', 'Ibri', 'Sur', 'Duqm', 'Salalah'] }),
      truck_type: str('Vehicle type', { enum: ['PICKUP', 'DYNA', 'CAR_CARRIER'] }),
      weight_t: { type: 'number', description: 'Cargo weight in tonnes (optional)' } }, required: ['from_city', 'to_city', 'truck_type'] },
    run: (g, a) => g.estimate(a.from_city, a.to_city, a.truck_type, a.weight_t ? Number(a.weight_t) : undefined) },
  { name: 'list_vehicle_types', title: 'Vehicle types', scope: null,
    description: 'The vehicle types Rahelah offers, with maximum load in tonnes.',
    inputSchema: { type: 'object', properties: {} }, run: (g) => g.vehicles() },
  { name: 'service_coverage', title: 'Service coverage', scope: null,
    description: 'Cities and governorates Rahelah serves in Oman, with the service level in each.',
    inputSchema: { type: 'object', properties: {} }, run: (g) => g.coverage() },
  { name: 'list_trucks', title: 'Registered trucks', scope: 'trucks',
    description: 'Registered trucks with owner company, permits and last position. Paged (100 per page).',
    inputSchema: { type: 'object', properties: { plate: str('Filter by plate (contains)'), page: { type: 'integer', minimum: 1 } } },
    run: (g, a) => g.trucks({ plate: a.plate, page: a.page }) },
  { name: 'truck_tracking_log', title: 'Truck tracking log', scope: 'tracking',
    description: 'GPS points for a truck (or all trucks) in a time range, oldest first. Use `after` from the previous result to continue.',
    inputSchema: { type: 'object', properties: { plate: str('Exact plate (optional)'), ...DATES, after: str('Cursor from the previous result'),
      limit: { type: 'integer', minimum: 1, maximum: 5000 } } },
    run: (g, a) => g.tracking(a) },
  { name: 'list_shipments', title: 'Shipping requests', scope: 'shipments',
    description: 'All shipping requests in a time range, optionally by status. Paged (100 per page).',
    inputSchema: { type: 'object', properties: { ...DATES, status: str('Shipment status', { enum: ['REQUESTED', 'QUOTED', 'NO_CARRIER', 'BOOKED', 'ASSIGNED', 'EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED', 'DISPUTED', 'CANCELLED', 'EXPIRED'] }),
      page: { type: 'integer', minimum: 1 } } },
    run: (g, a, c) => g.shipments(a, c) },
  { name: 'list_transport_documents', title: 'Transport documents', scope: 'shipments',
    description: 'Transport documents (وثيقة النقل, Article 20 bis) issued in a time range, as frozen at loading, with reservations and delivery. Paged (100 per page).',
    inputSchema: { type: 'object', properties: { ...DATES, plate: str('Exact plate (optional)'), page: { type: 'integer', minimum: 1 } } },
    run: (g, a, c) => g.transportDocuments(a, c) },
  { name: 'list_invoices', title: 'Invoices', scope: 'invoices',
    description: 'Invoices with subtotal, VAT and total in OMR, in a time range, optionally by status. Paged (100 per page).',
    inputSchema: { type: 'object', properties: { ...DATES, status: str('Invoice status', { enum: ['ISSUED', 'PAID', 'OVERDUE', 'VOID'] }), page: { type: 'integer', minimum: 1 } } },
    run: (g, a) => g.invoices(a) },
];
const allowed = (t: Tool, c: ApiClient) => t.scope === null || [t.scope].flat().some((s) => c.scopes.includes(s));

/**
 * Model Context Protocol server (Streamable HTTP, JSON responses, stateless).
 * Endpoint: POST /api/v1/mcp with header X-API-Key. Tools are filtered by the key's scopes.
 */
@ApiTags('MCP for AI agents')
@ApiSecurity('apiKey')
@ApiHeader({ name: 'X-API-Key', required: true })
@Public()
@UseGuards(ApiKeyGuard)
@UseInterceptors(ApiCallLogger)
@Controller('mcp')
export class McpController {
  constructor(private gov: GovService) {}

  @Get()
  @ApiExcludeEndpoint()
  @HttpCode(405)
  stream() { return { error: 'This MCP server does not open server-sent event streams. POST JSON-RPC messages instead.' }; }

  @Post()
  @ApiOperation({ summary: 'MCP JSON-RPC endpoint', description: 'Methods: initialize, tools/list, tools/call, ping. See /developers for setup.' })
  @ApiBody({ schema: { example: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'track_shipment', arguments: { ref: 'RHL-1042' } } } } })
  async rpc(@Body() body: any, @Req() req: any, @Res({ passthrough: true }) res: any) {
    const msgs = Array.isArray(body) ? body : [body];
    const out = [];
    for (const m of msgs) {
      const r = await this.handle(m, req);
      if (r) out.push(r);
    }
    if (!out.length) { req.mcpStatus = 202; res.status(202); return; }
    res.status(200);
    return Array.isArray(body) ? out : out[0];
  }

  private async handle(m: any, req: any) {
    const client: ApiClient = req.apiClient;
    if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return { jsonrpc: '2.0', id: m?.id ?? null, error: { code: -32600, message: 'Invalid request' } };
    if (m.id === undefined) return null; // notification, e.g. notifications/initialized
    const ok = (result: unknown) => ({ jsonrpc: '2.0', id: m.id, result });
    req.mcpTool = m.method;
    switch (m.method) {
      case 'initialize': {
        const v = VERSIONS.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERSIONS[0];
        return ok({ protocolVersion: v, capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'rahelah', title: 'Rahelah freight (Oman)', version: '1.0.0' },
          instructions: 'Rahelah is a B2B freight marketplace in Oman. Use track_shipment for RHL- references, estimate_price for indicative trip prices (OMR incl. 5% VAT). Government tools (trucks, tracking, shipments, invoices) need matching key scopes. Dates are ISO 8601, times UTC.' });
      }
      case 'ping': return ok({});
      case 'tools/list':
        return ok({ tools: TOOLS.filter((t) => allowed(t, client)).map(({ name, title, description, inputSchema }) =>
          ({ name, title, description, inputSchema, annotations: { readOnlyHint: true, openWorldHint: false } })) });
      case 'tools/call': {
        const t = TOOLS.find((x) => x.name === m.params?.name);
        req.mcpTool = `tools/call ${m.params?.name ?? ''}`;
        if (!t) return { jsonrpc: '2.0', id: m.id, error: { code: -32602, message: `Unknown tool: ${m.params?.name}` } };
        if (!allowed(t, client)) { req.mcpStatus = 403; return ok({ isError: true, content: [{ type: 'text', text: `Your API key does not allow ${t.name}.` }] }); }
        try {
          const result = await t.run(this.gov, m.params?.arguments ?? {}, client);
          req.mcpRows = Array.isArray(result?.data) ? result.data.length : 1;
          return ok({ content: [{ type: 'text', text: JSON.stringify(result, null, 1) }], structuredContent: result });
        } catch (e: any) {
          req.mcpStatus = e.getStatus?.() ?? 500;
          return ok({ isError: true, content: [{ type: 'text', text: e.message ?? 'Tool failed' }] });
        }
      }
      default: return { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: `Method not found: ${m.method}` } };
    }
  }
}
