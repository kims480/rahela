import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from './prisma.service';

/** Same lock id on every API copy: entries are chained one at a time. */
const LOCK = 7_302_114;
const GENESIS = '0'.repeat(64);

/** JSON with sorted keys, so the hash is the same after a round trip through Postgres jsonb. */
function canonical(v: unknown): string {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
}

type Entry = { seq: number; actorId: string | null; action: string; entity: string; entityId: string; data: unknown; at: Date };
export function entryHash(prevHash: string, e: Entry) {
  const data = e.data == null ? null : JSON.parse(JSON.stringify(e.data));
  return createHash('sha256')
    .update([prevHash, e.seq, e.actorId ?? '', e.action, e.entity, e.entityId, canonical(data), e.at.toISOString()].join('|'))
    .digest('hex');
}

/**
 * Audit trail with tamper evidence. Each entry stores the hash of the one before it, so changing,
 * deleting or inserting an old entry breaks the chain from that point on. verify() walks the chain.
 * Entries written before 12 Dec 2026 are chained once, in time order, the first time the API starts.
 */
@Injectable()
export class AuditService implements OnApplicationBootstrap {
  private log_ = new Logger('Audit');
  constructor(private prisma: PrismaService) {}

  async log(actorId: string | null, action: string, entity: string, entityId: string, data?: object) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK})`;
      const last = await tx.auditLog.findFirst({ where: { seq: { not: null } }, orderBy: { seq: 'desc' }, select: { seq: true, hash: true } });
      const seq = (last?.seq ?? 0) + 1;
      const e: Entry = { seq, actorId, action, entity, entityId, data: data ?? null, at: new Date() };
      const prevHash = last?.hash ?? GENESIS;
      return tx.auditLog.create({ data: { ...e, data: (data ?? undefined) as any, prevHash, hash: entryHash(prevHash, e) } });
    });
  }

  /** Chain entries that have none yet (older rows), oldest first. */
  async onApplicationBootstrap() {
    if (process.env.AUDIT_BACKFILL === 'off') return;
    try {
      const n = await this.prisma.auditLog.count({ where: { seq: null } });
      if (!n) return;
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK})`;
        const rows = await tx.auditLog.findMany({ where: { seq: null }, orderBy: [{ at: 'asc' }, { id: 'asc' }] });
        const last = await tx.auditLog.findFirst({ where: { seq: { not: null } }, orderBy: { seq: 'desc' }, select: { seq: true, hash: true } });
        let seq = last?.seq ?? 0, prev = last?.hash ?? GENESIS;
        for (const r of rows) {
          seq += 1;
          const hash = entryHash(prev, { ...r, seq });
          await tx.auditLog.update({ where: { id: r.id }, data: { seq, prevHash: prev, hash } });
          prev = hash;
        }
      }, { timeout: 120_000 });
      this.log_.log(`chained ${n} earlier audit entries`);
    } catch (e: any) {
      this.log_.warn(`audit backfill skipped: ${e.message}`);
    }
  }

  /** Walk the whole chain. ok=false names the first entry that no longer matches. */
  async verify() {
    let prev = GENESIS, checked = 0, cursor: number | undefined;
    const unchained = await this.prisma.auditLog.count({ where: { seq: null } });
    for (;;) {
      const rows = await this.prisma.auditLog.findMany({ where: { seq: cursor ? { gt: cursor } : { not: null } }, orderBy: { seq: 'asc' }, take: 2000 });
      if (!rows.length) break;
      for (const r of rows) {
        const expectedSeq = checked + 1;
        const problem = r.seq !== expectedSeq ? `entry ${expectedSeq} is missing`
          : r.prevHash !== prev ? 'link to the previous entry was changed'
          : r.hash !== entryHash(prev, r as Entry) ? 'entry content was changed' : null;
        if (problem) return { ok: false, checked, unchained, brokenAt: { seq: expectedSeq, id: r.id, at: r.at, action: r.action, problem } };
        prev = r.hash!; checked += 1;
      }
      cursor = rows[rows.length - 1].seq!;
    }
    return { ok: true, checked, unchained, head: prev, verifiedAt: new Date() };
  }
}
