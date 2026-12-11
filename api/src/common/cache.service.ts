import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';
import Redis from 'ioredis';

/**
 * Shared cache, counters and change signals for every API copy.
 * With REDIS_URL set (production) everything lives in Redis, so the two API copies agree;
 * without it (tests, local dev) an in-process fallback keeps the same behaviour for one copy.
 */
@Injectable()
export class CacheService implements OnModuleDestroy {
  private log = new Logger('Cache');
  readonly redis: Redis | null;
  private sub: Redis | null = null;
  private mem = new Map<string, { v: string; exp: number }>();
  private handlers = new Map<string, ((msg: string) => void)[]>();
  /** Containers all run as pid 1, so each API copy gets its own id for pub/sub. */
  private readonly me = randomUUID().slice(0, 8);

  constructor() {
    const url = process.env.REDIS_URL;
    this.redis = url ? new Redis(url, { maxRetriesPerRequest: 2, enableOfflineQueue: false, lazyConnect: false }) : null;
    this.redis?.on('error', (e) => this.log.warn(`redis: ${e.message}`));
  }

  get enabled() { return !!this.redis && this.redis.status === 'ready'; }

  async get<T>(key: string): Promise<T | null> {
    try {
      const raw = this.enabled ? await this.redis!.get(key) : this.memGet(key);
      return raw == null ? null : (JSON.parse(raw) as T);
    } catch { return null; }
  }

  async set(key: string, value: unknown, ttlSec: number) {
    const raw = JSON.stringify(value);
    try { if (this.enabled) await this.redis!.set(key, raw, 'EX', ttlSec); else this.mem.set(key, { v: raw, exp: Date.now() + ttlSec * 1000 }); } catch { /* cache is best effort */ }
  }

  /** Return the cached value, or compute, store and return it. A Redis outage just means no cache. */
  async wrap<T>(key: string, ttlSec: number, fn: () => Promise<T>): Promise<T> {
    const hit = await this.get<T>(key);
    if (hit != null) return hit;
    const v = await fn();
    await this.set(key, v, ttlSec);
    return v;
  }

  async del(...keys: string[]) {
    try { if (this.enabled) await this.redis!.del(...keys); } catch { /* ignore */ }
    keys.forEach((k) => this.mem.delete(k));
  }

  /** Fixed-window counter: returns how many times `key` was hit in the current window. */
  async hit(key: string, windowSec: number): Promise<number> {
    try {
      if (this.enabled) {
        const n = await this.redis!.incr(key);
        if (n === 1) await this.redis!.expire(key, windowSec);
        return n;
      }
    } catch { /* fall back to memory */ }
    const cur = this.mem.get(key);
    const n = cur && cur.exp > Date.now() ? Number(cur.v) + 1 : 1;
    this.mem.set(key, { v: String(n), exp: cur && cur.exp > Date.now() ? cur.exp : Date.now() + windowSec * 1000 });
    return n;
  }

  /** Tell every API copy that something changed (e.g. settings were saved). */
  async publish(channel: string, msg = '1') {
    (this.handlers.get(channel) ?? []).forEach((h) => h(msg));
    try { if (this.enabled) await this.redis!.publish(`rahelah:${channel}`, `${this.me}:${msg}`); } catch { /* ignore */ }
  }

  on(channel: string, handler: (msg: string) => void) {
    this.handlers.set(channel, [...(this.handlers.get(channel) ?? []), handler]);
    if (!this.redis) return;
    if (!this.sub) {
      this.sub = this.redis.duplicate();
      this.sub.on('error', () => undefined);
      this.sub.on('message', (ch, raw) => {
        const [pid, ...rest] = raw.split(':');
        if (pid === this.me) return; // already handled locally
        (this.handlers.get(ch.replace(/^rahelah:/, '')) ?? []).forEach((h) => h(rest.join(':')));
      });
    }
    this.sub.subscribe(`rahelah:${channel}`).catch(() => undefined);
  }

  private memGet(key: string) {
    const e = this.mem.get(key);
    if (!e) return null;
    if (e.exp < Date.now()) { this.mem.delete(key); return null; }
    return e.v;
  }

  async onModuleDestroy() { this.sub?.disconnect(); this.redis?.disconnect(); }
}
