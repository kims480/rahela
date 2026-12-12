import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CacheService } from './cache.service';

/**
 * Request limits per client IP, shared by every API copy through Redis (fixed one-minute windows).
 * Sign-in and code routes are tight because they are what attackers guess at; everything else is
 * generous enough for the live ops board. Government API keys keep their own per-key limit as well.
 */
export const LIMITS: { name: string; match: (method: string, path: string) => boolean; perMinute: number }[] = [
  { name: 'auth', match: (m, p) => m === 'POST' && /^\/api\/v1\/(auth\/(otp|login|register|password|mfa\/verify)|promotions\/check|public\/(leads|unsubscribe))/.test(p), perMinute: 30 },
  // Every signed-in app refreshes every 15 minutes; mobile networks put many phones behind one IP.
  { name: 'refresh', match: (m, p) => m === 'POST' && p === '/api/v1/auth/refresh', perMinute: 120 },
  { name: 'upload', match: (m, p) => m === 'POST' && /^\/api\/v1\/(files|ops\/social\/media)$/.test(p), perMinute: 30 },
  { name: 'all', match: () => true, perMinute: 600 },
];

const enabled = () => (process.env.RATE_LIMIT ?? (process.env.JEST_WORKER_ID ? 'off' : 'on')) !== 'off';

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private cache: CacheService) {}

  async canActivate(ctx: ExecutionContext) {
    if (!enabled()) return true;
    const req = ctx.switchToHttp().getRequest();
    const res = ctx.switchToHttp().getResponse();
    const path: string = (req.originalUrl ?? req.url ?? '').split('?')[0];
    if (/\/public\/health$/.test(path)) return true;
    const ip = req.ip ?? 'unknown';
    const window = Math.floor(Date.now() / 60_000);
    for (const l of LIMITS) {
      if (!l.match(req.method, path)) continue;
      const n = await this.cache.hit(`rl:${l.name}:${ip}:${window}`, 70);
      if (n > l.perMinute) {
        res.setHeader?.('Retry-After', String(60 - (Math.floor(Date.now() / 1000) % 60)));
        throw new HttpException('Too many requests. Please wait a minute and try again.', HttpStatus.TOO_MANY_REQUESTS);
      }
    }
    return true;
  }
}
