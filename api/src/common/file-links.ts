import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { existsSync } from 'fs';
import { basename, join, resolve } from 'path';
import { map, Observable } from 'rxjs';

/**
 * Private files. Uploads (delivery photos, signatures, licences, contracts, screenshots) are no longer
 * served to anyone who knows the name: every /uploads link the API sends out is signed and expires.
 *
 * Authorisation comes from the record: a link is signed only inside a response the caller was already
 * allowed to read (their shipment, their company's documents, ops screens for staff). Links are valid
 * for 1 to 2 hours (rounded to the hour so browsers can cache them), then the page fetches fresh ones.
 *
 * Exception: marketing media (social-*.*) is public on purpose, because Facebook, Instagram, TikTok
 * and Snapchat download it from our server when a post is published.
 */
const NAME = /^[\w-]+\.(png|jpe?g|webp|pdf|mp4|mov)$/i;
const LINK = /\/uploads\/([\w-]+\.(?:png|jpe?g|webp|pdf|mp4|mov))(?:\?e=\d+&s=[\w-]+)?/gi;
const HOUR = 3600;

const key = () => process.env.FILE_SIGNING_KEY || process.env.JWT_SECRET || 'dev-secret';
const sig = (name: string, exp: number) => createHmac('sha256', key()).update(`${name}:${exp}`).digest('base64url').slice(0, 27);
export const isPublicFile = (name: string) => name.startsWith('social-');

/** A link to one upload that works until the end of the next full hour. */
export function signFile(name: string, now = Date.now()) {
  if (isPublicFile(name)) return `/uploads/${name}`;
  const exp = (Math.floor(now / 1000 / HOUR) + 2) * HOUR;
  return `/uploads/${name}?e=${exp}&s=${sig(name, exp)}`;
}

export function verifyFile(name: string, e: unknown, s: unknown, now = Date.now()) {
  if (isPublicFile(name)) return true;
  const exp = Number(e);
  if (!Number.isInteger(exp) || exp * 1000 < now || typeof s !== 'string') return false;
  const a = Buffer.from(sig(name, exp)), b = Buffer.from(s);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Replace every /uploads/... link inside a string (also inside JSON text, e.g. MCP results). */
const signText = (s: string) => (s.includes('/uploads/') ? s.replace(LINK, (_, name: string) => signFile(name)) : s);
/** Inbound: clients echo signed links back (photoUrls, fileUrl); store the plain path only. */
const plainText = (s: string) => (s.includes('/uploads/') ? s.replace(LINK, (_, name: string) => `/uploads/${name}`) : s);

function walk(v: unknown, f: (s: string) => string, depth = 0): unknown {
  if (depth > 40 || v == null) return v;
  if (typeof v === 'string') return f(v);
  if (Array.isArray(v)) return v.map((x) => walk(x, f, depth + 1));
  if (typeof v !== 'object') return v;
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return v; // Date, Decimal, Buffer, class instances
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = walk(x, f, depth + 1);
  return out;
}

export const signLinks = <T>(body: T): T => walk(body, signText) as T;
export const plainLinks = <T>(body: T): T => walk(body, plainText) as T;

/** Global: store plain paths from request bodies, and sign links in every JSON response. */
@Injectable()
export class SignFileLinks implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request>();
    if (req?.body && typeof req.body === 'object') req.body = plainLinks(req.body);
    return next.handle().pipe(map((body) => (body && typeof body === 'object' ? signLinks(body) : typeof body === 'string' ? signText(body) : body)));
  }
}

/** Serves /uploads/<name> only with a valid signature (or for public marketing media). */
export function serveUploads(dir: string) {
  const root = resolve(dir);
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const name = basename(decodeURIComponent(req.path));
    if (!NAME.test(name)) return res.status(404).end();
    if (!verifyFile(name, req.query.e, req.query.s)) {
      return res.status(403).type('text/plain').send('This file link has expired or is not valid. Reload the page to get a new one.');
    }
    const file = join(root, name);
    if (!existsSync(file)) return res.status(404).end();
    res.setHeader('Cache-Control', isPublicFile(name) ? 'public, max-age=86400' : 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (/\.pdf$/i.test(name)) res.setHeader('Content-Disposition', 'inline');
    res.sendFile(file);
  };
}
