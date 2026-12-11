import {
  CallHandler, CanActivate, ExecutionContext, ForbiddenException, HttpException, HttpStatus, Injectable,
  NestInterceptor, SetMetadata, UnauthorizedException, createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiClient } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { Observable, tap } from 'rxjs';
import { CacheService } from '../common/cache.service';
import { PrismaService } from '../common/prisma.service';

/** What a key can read. Government bodies normally get the first four. */
export const SCOPES = ['trucks', 'tracking', 'invoices', 'shipments', 'track', 'estimate'] as const;
export type Scope = (typeof SCOPES)[number];
export const SCOPE_INFO: Record<Scope, string> = {
  trucks: 'Registered trucks, owners and permits',
  tracking: 'Truck GPS tracking logs',
  invoices: 'Invoices with VAT',
  shipments: 'All shipping requests and their milestones',
  track: 'Track one shipment by reference',
  estimate: 'Indicative price estimates, vehicle types and coverage',
};

export const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');
export function newKey() {
  const key = `rhl_live_${randomBytes(24).toString('base64url')}`;
  return { key, prefix: key.slice(0, 16), hash: hashKey(key) };
}

export const SCOPE_KEY = 'apiScope';
/** Marks a route as API-key only, with the scope it needs (null = any valid key). */
export const ApiScope = (scope: Scope | null) => SetMetadata(SCOPE_KEY, scope);
export const Client = createParamDecorator((_: unknown, ctx: ExecutionContext): ApiClient => ctx.switchToHttp().getRequest().apiClient);

export const clientIp = (req: any): string => String(req.ip ?? req.socket?.remoteAddress ?? '').replace(/^::ffff:/, '');

@Injectable()
export class ApiKeyService {
  constructor(private prisma: PrismaService, private cache: CacheService) {}

  /** Checks key, status, IP allow-list and rate limit. Throws the matching HTTP error. */
  async authenticate(req: any): Promise<ApiClient> {
    const header: string = req.headers['x-api-key'] ?? (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
    if (!header?.startsWith('rhl_')) throw new UnauthorizedException('Send your API key in the X-API-Key header.');
    const client = await this.prisma.apiClient.findUnique({ where: { keyPrefix: header.slice(0, 16) } });
    if (!client || client.keyHash !== hashKey(header)) throw new UnauthorizedException('Unknown API key.');
    req.apiClient = client;
    if (!client.active || client.revokedAt) throw new UnauthorizedException('This API key has been revoked.');
    const ip = clientIp(req);
    if (client.ipAllowList.length && !client.ipAllowList.includes(ip)) {
      throw new ForbiddenException(`Requests from ${ip} are not allowed for this key.`);
    }
    if ((await this.cache.hit(`rl:${client.id}`, 60)) > client.rateLimit) {
      throw new HttpException(`Rate limit is ${client.rateLimit} requests per minute.`, HttpStatus.TOO_MANY_REQUESTS);
    }
    return client;
  }

  /** Every call made with a key is recorded, successful or not. */
  record(client: ApiClient | undefined, req: any, status: number, started: number, rows?: number) {
    if (!client) return;
    const path = String(req.originalUrl ?? req.url).split('?')[0].slice(0, 300);
    const tool = req.mcpTool ? ` ${req.mcpTool}` : '';
    this.prisma.$transaction([
      this.prisma.apiCall.create({ data: {
        clientId: client.id, method: req.method + tool, path, status, rows: rows ?? null, ms: Date.now() - started, ip: clientIp(req),
      } }),
      this.prisma.apiClient.update({ where: { id: client.id }, data: { lastUsedAt: new Date() } }),
    ]).catch(() => undefined);
  }
}

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private keys: ApiKeyService, private reflector: Reflector) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    req.apiStarted = Date.now();
    try {
      const client = await this.keys.authenticate(req);
      const scope = this.reflector.getAllAndOverride<Scope | null>(SCOPE_KEY, [ctx.getHandler(), ctx.getClass()]);
      if (scope && !client.scopes.includes(scope)) throw new ForbiddenException(`This key does not have the "${scope}" scope.`);
      return true;
    } catch (e: any) {
      this.keys.record(req.apiClient, req, e.getStatus?.() ?? 500, req.apiStarted);
      throw e;
    }
  }
}

/** Logs the outcome and the number of rows returned. */
@Injectable()
export class ApiCallLogger implements NestInterceptor {
  constructor(private keys: ApiKeyService) {}
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest();
    return next.handle().pipe(tap({
      next: (body: any) => {
        const rows = Array.isArray(body?.data) ? body.data.length : body?.data ? 1 : undefined;
        this.keys.record(req.apiClient, req, req.mcpStatus ?? 200, req.apiStarted ?? Date.now(), req.mcpRows ?? rows);
      },
      error: (e: any) => this.keys.record(req.apiClient, req, e.getStatus?.() ?? 500, req.apiStarted ?? Date.now()),
    }));
  }
}
