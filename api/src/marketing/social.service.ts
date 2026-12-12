import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, SocialNetwork, SocialPost } from '@prisma/client';
import { createHmac } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { MessagingService } from '../notifications/messaging.service';
import { SettingsService } from '../settings/settings.service';
import { Cfg, LIMITS, makeAdapter, Metrics, Net, PostInput, PublishResult, SOCIAL_KEYS } from './networks';

export const NETWORKS: Net[] = ['FACEBOOK', 'INSTAGRAM', 'TIKTOK', 'SNAPCHAT', 'WHATSAPP'];
type Social = Exclude<Net, 'WHATSAPP'>;
const DAY = 86_400_000;

export interface AudienceFilters { cities?: string[]; languages?: string[]; truckTypes?: string[]; activity?: 'any' | 'new' | 'active' | 'lapsed' }

/**
 * Social media and marketing: posts to the networks, scheduling, results, WhatsApp broadcasts to opted-in shippers,
 * tracked links and campaign results. A 30-second tick publishes due posts and broadcasts, follows posts still
 * processing on a network and refreshes results. Every step claims its row atomically, so two API copies never
 * publish the same thing twice.
 */
@Injectable()
export class SocialService implements OnModuleInit, OnModuleDestroy {
  private log = new Logger('Social');
  private timer?: NodeJS.Timeout;
  private busy = false;
  private secret = process.env.SETTINGS_KEY ?? process.env.JWT_SECRET ?? 'dev-secret';

  constructor(private prisma: PrismaService, private settings: SettingsService, private messaging: MessagingService) {}

  onModuleInit() {
    if (process.env.SOCIAL_TICK === 'off' || process.env.JEST_WORKER_ID) return;
    this.timer = setInterval(() => this.tick().catch((e) => this.log.warn(`tick: ${e.message}`)), 30_000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  // ---------- configuration ----------
  async cfg(): Promise<Cfg> { return this.settings.snapshot(SOCIAL_KEYS); }
  private async site() { return ((await this.settings.get('SITE_URL')) || 'https://rahela.dandywaves.com').replace(/\/$/, ''); }
  private adapter(net: Social, c: Cfg) {
    return makeAdapter(net, c, fetch, (key, v) => this.settings.save({ [key]: v }, 'system'));
  }

  async connections() {
    const c = await this.cfg();
    const mode = c.SOCIAL_MODE ?? 'demo';
    const wa = await this.settings.get('WHATSAPP_PROVIDER');
    return {
      mode,
      networks: NETWORKS.map((n) => n === 'WHATSAPP'
        ? { network: n, connected: !!wa && wa !== 'log', detail: wa && wa !== 'log' ? `Broadcasts via ${wa}` : 'Set a WhatsApp provider in Settings > WhatsApp and SMS', channelUrl: c.WA_CHANNEL_URL ?? null, template: c.WA_MARKETING_TEMPLATE ?? null }
        : { network: n, connected: makeAdapter(n as Social, { ...c, SOCIAL_MODE: 'live' }).configured(), detail: null }),
    };
  }

  async test(net: string) {
    if (net === 'WHATSAPP') {
      const wa = await this.settings.get('WHATSAPP_PROVIDER');
      return wa && wa !== 'log' ? { ok: true, account: `WhatsApp via ${wa}` } : { ok: false, error: 'No WhatsApp provider is set' };
    }
    if (!NETWORKS.includes(net as Net)) throw new BadRequestException('Unknown network');
    const c = await this.cfg();
    const a = this.adapter(net as Social, c);
    if (!a.configured()) return { ok: false, error: 'Not connected. Add the account in Settings > Social media.' };
    return a.test();
  }

  // ---------- links ----------
  async trackedLink(campaign: { slug: string } | null | undefined, source: string) {
    const site = await this.site();
    return campaign ? `${site}/go/${campaign.slug}?s=${source.toLowerCase()}` : `${site}/?utm_source=${source.toLowerCase()}&utm_medium=social`;
  }

  /** Where a tracked link goes; counts the click (no IP or personal data). */
  async click(slug: string, source = 'direct') {
    const site = await this.site();
    const c = await this.prisma.campaign.findUnique({ where: { slug } });
    if (!c) return { to: `${site}/` };
    const src = source.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20) || 'direct';
    await this.prisma.campaignClick.create({ data: { campaignId: c.id, source: src } });
    const path = c.landing.startsWith('/') ? c.landing : `/${c.landing}`;
    const sep = path.includes('?') ? '&' : '?';
    return { to: `${site}${path}${sep}utm_source=${src}&utm_medium=${src === 'whatsapp' ? 'whatsapp' : 'social'}&utm_campaign=${encodeURIComponent(c.slug)}` };
  }

  // ---------- posts ----------
  caption(p: Pick<SocialPost, 'textEn' | 'textAr' | 'textUr' | 'primaryLang'>) {
    const by: Record<string, string> = { en: p.textEn.trim(), ar: p.textAr.trim(), ur: p.textUr.trim() };
    const parts = p.primaryLang === 'all' ? [by.ar, by.en, by.ur]
      : p.primaryLang === 'ar+en' ? [by.ar, by.en] : [by[p.primaryLang] || by.ar || by.en || by.ur];
    return parts.filter(Boolean).join('\n\n');
  }

  private async input(post: SocialPost & { campaign: { slug: string } | null }, net: Net): Promise<PostInput> {
    const site = await this.site();
    return {
      title: post.title,
      text: this.caption(post),
      media: { type: post.mediaType as PostInput['media']['type'], urls: post.mediaUrls.map((u) => (u.startsWith('http') ? u : `${site}${u}`)) },
      link: post.addLink ? await this.trackedLink(post.campaign, net) : undefined,
      lang: post.primaryLang.startsWith('ar') ? 'ar' : post.primaryLang === 'ur' ? 'ur' : 'en',
    };
  }

  /** Problems that would stop each network, shown in the composer before publishing. */
  async preflight(post: Pick<SocialPost, 'textEn' | 'textAr' | 'textUr' | 'primaryLang' | 'mediaType' | 'mediaUrls' | 'networks' | 'audienceId' | 'waTemplate' | 'title' | 'addLink'>) {
    const c = await this.cfg();
    const text = this.caption(post);
    const out: Record<string, string | null> = {};
    for (const n of post.networks) {
      if (n === 'WHATSAPP') {
        out[n] = !post.audienceId ? 'Choose who receives it on WhatsApp' : !(post.waTemplate || c.WA_MARKETING_TEMPLATE) ? 'Choose an approved marketing template' : null;
        continue;
      }
      const a = this.adapter(n as Social, c);
      const live = (c.SOCIAL_MODE ?? 'demo') === 'live';
      if (live && !a.configured()) { out[n] = 'Not connected. Add the account in Settings > Social media.'; continue; }
      const why = a.check({ title: post.title, text, media: { type: post.mediaType as any, urls: post.mediaUrls }, link: post.addLink ? 'x' : undefined });
      out[n] = why ?? (text.length > LIMITS[n] ? `Text is longer than ${LIMITS[n]} characters and will be shortened` : null);
    }
    return out;
  }

  /** Publish now (or retry the networks that failed). */
  async publish(id: string, actorId?: string) {
    const claimed = await this.prisma.socialPost.updateMany({ where: { id, status: { in: ['DRAFT', 'SCHEDULED', 'FAILED', 'PARTIAL'] } }, data: { status: 'PUBLISHING' } });
    if (!claimed.count) {
      const p = await this.prisma.socialPost.findUnique({ where: { id } });
      if (!p) throw new NotFoundException('Post not found');
      throw new BadRequestException(p.status === 'PUBLISHING' ? 'This post is being published' : 'This post is already published');
    }
    const post = await this.prisma.socialPost.findUniqueOrThrow({ where: { id }, include: { campaign: true, deliveries: true } });
    if (!post.networks.length) { await this.prisma.socialPost.update({ where: { id }, data: { status: 'DRAFT' } }); throw new BadRequestException('Choose at least one network'); }
    const c = await this.cfg();
    const live = (c.SOCIAL_MODE ?? 'demo') === 'live';
    for (const net of post.networks) {
      const prev = post.deliveries.find((d) => d.network === net);
      if (prev && (prev.status === 'PUBLISHED' || prev.status === 'PROCESSING')) continue;
      let r: PublishResult;
      if (net === 'WHATSAPP') r = await this.whatsappFromPost(post, actorId);
      else {
        const a = this.adapter(net as Social, c);
        const inp = await this.input(post, net);
        const why = live && !a.configured() ? 'Not connected. Add the account in Settings > Social media.' : a.check(inp);
        r = why ? { status: 'FAILED', error: why } : await a.publish(inp);
      }
      await this.saveResult(post.id, net, r, !live && net !== 'WHATSAPP');
    }
    return this.settle(id);
  }

  private async saveResult(postId: string, net: SocialNetwork, r: PublishResult, demo: boolean) {
    const data = {
      status: r.status, externalId: r.externalId ?? null, jobId: r.jobId ?? null, url: r.url ?? null, error: r.error?.slice(0, 500) ?? null, demo,
      ...(r.status === 'PUBLISHED' ? { publishedAt: new Date() } : {}),
    };
    await this.prisma.socialDelivery.upsert({ where: { postId_network: { postId, network: net } }, create: { postId, network: net, ...data }, update: data });
  }

  /** Post status from its networks. */
  private async settle(id: string) {
    const ds = await this.prisma.socialDelivery.findMany({ where: { postId: id } });
    const post = await this.prisma.socialPost.findUniqueOrThrow({ where: { id } });
    const mine = ds.filter((d) => post.networks.includes(d.network));
    const ok = mine.filter((d) => d.status === 'PUBLISHED').length;
    const wait = mine.some((d) => d.status === 'PROCESSING' || d.status === 'PENDING');
    const status = wait ? 'PUBLISHING' : ok === mine.length && ok > 0 ? 'PUBLISHED' : ok > 0 ? 'PARTIAL' : 'FAILED';
    return this.prisma.socialPost.update({ where: { id }, data: { status, ...(ok && !post.publishedAt ? { publishedAt: new Date() } : {}) }, include: { deliveries: true, campaign: true } });
  }

  private async whatsappFromPost(post: SocialPost & { campaign: { id: string } | null }, actorId?: string): Promise<PublishResult> {
    const template = post.waTemplate || (await this.settings.get('WA_MARKETING_TEMPLATE'));
    if (!post.audienceId || !template) return { status: 'FAILED', error: !post.audienceId ? 'Choose who receives it on WhatsApp' : 'Choose an approved marketing template' };
    const b = await this.prisma.broadcast.create({ data: {
      name: post.title, campaignId: post.campaign?.id ?? null, postId: post.id, audienceId: post.audienceId, template,
      params: ['{name}', this.caption({ ...post, primaryLang: post.primaryLang === 'all' || post.primaryLang === 'ar+en' ? 'ar' : post.primaryLang }).slice(0, 900), '{link}'],
      createdById: actorId ?? null,
    } });
    const done = await this.sendBroadcast(b.id);
    return done.sent > 0 || done.total === 0
      ? { status: 'PUBLISHED', externalId: b.id, ...(done.total === 0 ? { error: 'Nobody in this audience has opted in yet' } : {}) }
      : { status: 'FAILED', externalId: b.id, error: done.lastError ?? 'Not delivered' };
  }

  async schedule(id: string, at: Date) {
    if (!(at.getTime() > Date.now() + 30_000)) throw new BadRequestException('Pick a time in the future');
    const r = await this.prisma.socialPost.updateMany({ where: { id, status: { in: ['DRAFT', 'SCHEDULED', 'FAILED'] } }, data: { status: 'SCHEDULED', scheduledAt: at } });
    if (!r.count) throw new BadRequestException('Only drafts can be scheduled');
    return this.prisma.socialPost.findUnique({ where: { id } });
  }

  async refreshInsights(where: Prisma.SocialDeliveryWhereInput, take = 30) {
    const c = await this.cfg();
    const ds = await this.prisma.socialDelivery.findMany({ where: { status: 'PUBLISHED', externalId: { not: null }, network: { not: 'WHATSAPP' }, ...where }, take, orderBy: { metricsAt: { sort: 'asc', nulls: 'first' } } });
    for (const d of ds) {
      const a = d.demo ? makeAdapter(d.network as Social, { SOCIAL_MODE: 'demo' }) : this.adapter(d.network as Social, c);
      const m: Metrics | null = (await a.insights?.(d.externalId!).catch(() => null)) ?? null;
      await this.prisma.socialDelivery.update({ where: { id: d.id }, data: { metricsAt: new Date(), ...(m ? { metrics: m } : {}) } });
    }
    return ds.length;
  }

  /** Background work, safe to run on every API copy. */
  async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      const due = await this.prisma.socialPost.findMany({ where: { status: 'SCHEDULED', scheduledAt: { lte: new Date() } }, select: { id: true }, take: 10 });
      for (const p of due) await this.publish(p.id).catch((e) => this.log.warn(`post ${p.id}: ${e.message}`));

      const c = await this.cfg();
      const proc = await this.prisma.socialDelivery.findMany({ where: { status: 'PROCESSING', updatedAt: { lt: new Date(Date.now() - 20_000) } }, take: 20 });
      for (const d of proc) {
        const claim = await this.prisma.socialDelivery.updateMany({ where: { id: d.id, status: 'PROCESSING', updatedAt: d.updatedAt }, data: { status: 'PENDING' } });
        if (!claim.count || !d.jobId) continue;
        const a = d.demo ? makeAdapter(d.network as Social, { SOCIAL_MODE: 'demo' }) : this.adapter(d.network as Social, c);
        const old = Date.now() - +d.updatedAt > DAY;
        const r = old ? { status: 'FAILED' as const, error: 'The network did not finish processing within a day' } : await a.poll!(d.jobId);
        await this.saveResult(d.postId, d.network, r.status === 'PROCESSING' ? { ...r, jobId: d.jobId } : r, d.demo);
        await this.settle(d.postId);
      }

      const bs = await this.prisma.broadcast.findMany({ where: { status: 'SCHEDULED', scheduledAt: { lte: new Date() } }, select: { id: true }, take: 5 });
      for (const b of bs) await this.sendBroadcast(b.id).catch((e) => this.log.warn(`broadcast ${b.id}: ${e.message}`));

      await this.refreshInsights({ publishedAt: { gte: new Date(Date.now() - 30 * DAY) }, OR: [{ metricsAt: null }, { metricsAt: { lt: new Date(Date.now() - 6 * 3_600_000) } }] }, 10);
    } finally { this.busy = false; }
  }

  // ---------- audiences and WhatsApp broadcasts ----------
  audienceWhere(f: AudienceFilters, optedInOnly = true): Prisma.UserWhereInput {
    const now = Date.now();
    const company: Prisma.CompanyWhereInput = { type: 'SHIPPER', ...(f.cities?.length ? { city: { in: f.cities } } : {}) };
    const and: Prisma.CompanyWhereInput[] = [];
    if (f.truckTypes?.length) and.push({ shipments: { some: { truckType: { in: f.truckTypes as any } } } });
    const booked = { status: { notIn: ['REQUESTED', 'QUOTED', 'CANCELLED'] as any } };
    if (f.activity === 'new') and.push({ shipments: { none: booked } });
    if (f.activity === 'active') and.push({ shipments: { some: { createdAt: { gte: new Date(now - 30 * DAY) } } } });
    if (f.activity === 'lapsed') and.push({ shipments: { some: booked } }, { shipments: { none: { createdAt: { gte: new Date(now - 60 * DAY) } } } });
    return {
      role: 'SHIPPER', active: true,
      ...(optedInOnly ? { marketingOptIn: true } : {}),
      ...(f.languages?.length ? { language: { in: f.languages } } : {}),
      company: { ...company, ...(and.length ? { AND: and } : {}) },
    };
  }

  async audienceSize(f: AudienceFilters) {
    const [optedIn, all] = await Promise.all([this.prisma.user.count({ where: this.audienceWhere(f) }), this.prisma.user.count({ where: this.audienceWhere(f, false) })]);
    return { optedIn, all };
  }

  optOutToken(userId: string) { return `${userId}.${createHmac('sha256', this.secret).update(`optout:${userId}`).digest('base64url').slice(0, 16)}`; }
  async unsubscribe(token: string) {
    const [id, sig] = token.split('.');
    if (!id || !sig || this.optOutToken(id) !== token) throw new BadRequestException('This link is not valid');
    await this.prisma.user.update({ where: { id }, data: { marketingOptIn: false } }).catch(() => { throw new BadRequestException('This link is not valid'); });
    return { ok: true };
  }

  /** Send to every opted-in member who has not had it yet. Safe to call again: it only sends to the rest. */
  async sendBroadcast(id: string) {
    const claim = await this.prisma.broadcast.updateMany({ where: { id, status: { in: ['DRAFT', 'SCHEDULED', 'FAILED'] } }, data: { status: 'SENDING' } });
    if (!claim.count) throw new BadRequestException('This broadcast is already sending or sent');
    const b = await this.prisma.broadcast.findUniqueOrThrow({ where: { id }, include: { audience: true, campaign: true } });
    const where = this.audienceWhere(b.audience.filters as AudienceFilters);
    const users = await this.prisma.user.findMany({ where: { ...where, broadcastMessages: { none: { broadcastId: id, status: 'SENT' } } }, select: { id: true, name: true, phone: true, language: true } });
    const link = await this.trackedLink(b.campaign, 'whatsapp');
    const code = b.campaignId ? (await this.prisma.promotion.findFirst({ where: { campaignId: b.campaignId, active: true }, select: { code: true } }))?.code ?? '' : '';
    const site = await this.site();
    let lastError: string | undefined;
    for (const u of users) {
      const optout = `${site}/unsubscribe/${this.optOutToken(u.id)}`;
      const fill = (s: string) => s.replace(/\{name\}/g, u.name.split(' ')[0]).replace(/\{link\}/g, link).replace(/\{code\}/g, code).replace(/\{optout\}/g, optout);
      const vars = Object.fromEntries(b.params.map((p, i) => [String(i + 1), fill(p)]));
      const template = (u.language === 'ur' && b.templateUr) || (u.language === 'ar' && b.templateAr) || b.template;
      const text = `${Object.values(vars).join('\n')}\n\nStop offers: ${optout}`;
      const r = await this.messaging.marketing(u.phone, template, vars, text, u.language);
      if (!r.ok) lastError = r.error;
      await this.prisma.broadcastMessage.upsert({ where: { broadcastId_userId: { broadcastId: id, userId: u.id } },
        create: { broadcastId: id, userId: u.id, status: r.ok ? 'SENT' : 'FAILED', error: r.error?.slice(0, 300) },
        update: { status: r.ok ? 'SENT' : 'FAILED', error: r.error?.slice(0, 300) ?? null, at: new Date() } });
    }
    const [sent, failed] = await Promise.all([
      this.prisma.broadcastMessage.count({ where: { broadcastId: id, status: 'SENT' } }),
      this.prisma.broadcastMessage.count({ where: { broadcastId: id, status: 'FAILED' } }),
    ]);
    const total = sent + failed;
    await this.prisma.broadcast.update({ where: { id }, data: { status: total && !sent ? 'FAILED' : 'SENT', sentAt: new Date(), total, sent, failed } });
    return { total, sent, failed, lastError };
  }

  // ---------- results ----------
  async campaignResults(ids?: string[]) {
    const cs = await this.prisma.campaign.findMany({ where: ids ? { id: { in: ids } } : {}, orderBy: { createdAt: 'desc' },
      include: { _count: { select: { clicks: true, companies: true, posts: true, broadcasts: true } }, promotions: { select: { id: true, code: true } } } });
    const out = [];
    for (const c of cs) {
      const promoIds = c.promotions.map((p) => p.id);
      const ships = await this.prisma.shipment.findMany({
        where: { OR: [{ shipper: { campaignId: c.id } }, ...(promoIds.length ? [{ redemption: { promotionId: { in: promoIds } } }] : [])] },
        select: { id: true, status: true, invoice: { select: { subtotal: true } }, quotes: { where: { status: 'ACCEPTED' }, select: { price: true }, take: 1 } },
      });
      const booked = ships.filter((s) => !['REQUESTED', 'QUOTED', 'CANCELLED'].includes(s.status));
      // Invoiced amount, or the accepted quote while the job is still running (both before VAT).
      const revenue = booked.reduce((a, s) => a + Number(s.invoice?.subtotal ?? s.quotes[0]?.price ?? 0), 0);
      const disc = promoIds.length ? await this.prisma.promotionRedemption.aggregate({ where: { promotionId: { in: promoIds } }, _sum: { discount: true }, _count: true }) : null;
      const ds = await this.prisma.socialDelivery.findMany({ where: { post: { campaignId: c.id }, status: 'PUBLISHED' }, select: { metrics: true } });
      const m = sumMetrics(ds.map((d) => d.metrics as Metrics | null));
      const bc = await this.prisma.broadcast.aggregate({ where: { campaignId: c.id }, _sum: { sent: true } });
      const budget = c.budget == null ? null : Number(c.budget);
      out.push({
        id: c.id, name: c.name, slug: c.slug, objective: c.objective, landing: c.landing, startsAt: c.startsAt, endsAt: c.endsAt, budget, notes: c.notes, active: c.active, createdAt: c.createdAt,
        codes: c.promotions.map((p) => p.code),
        posts: c._count.posts, reach: m.reach, engagement: m.engagement,
        clicks: c._count.clicks, signups: c._count.companies, whatsappSent: bc._sum.sent ?? 0,
        shipments: booked.length, revenue: Math.round(revenue * 1000) / 1000,
        discounts: Number(disc?._sum.discount ?? 0), redemptions: disc?._count ?? 0,
        costPerSignup: budget && c._count.companies ? Math.round((budget / c._count.companies) * 1000) / 1000 : null,
      });
    }
    return out;
  }

  async overview() {
    const since = new Date(Date.now() - 30 * DAY);
    const [conn, upcoming, recent, published, clicks, signups, campaigns, promos] = await Promise.all([
      this.connections(),
      this.prisma.socialPost.findMany({ where: { status: 'SCHEDULED' }, orderBy: { scheduledAt: 'asc' }, take: 5, include: { campaign: { select: { name: true } } } }),
      this.prisma.socialPost.findMany({ where: { status: { not: 'DRAFT' } }, orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { updatedAt: 'desc' }], take: 6, include: { deliveries: true, campaign: { select: { name: true } } } }),
      this.prisma.socialDelivery.findMany({ where: { status: 'PUBLISHED', publishedAt: { gte: since } }, select: { network: true, metrics: true } }),
      this.prisma.campaignClick.count({ where: { at: { gte: since } } }),
      this.prisma.company.count({ where: { campaignId: { not: null }, createdAt: { gte: since } } }),
      this.campaignResults(),
      this.prisma.promotionRedemption.aggregate({ where: { createdAt: { gte: since } }, _sum: { discount: true }, _count: true }),
    ]);
    const m = sumMetrics(published.map((d) => d.metrics as Metrics | null));
    const byNet = NETWORKS.filter((n) => n !== 'WHATSAPP').map((n) => {
      const s = sumMetrics(published.filter((d) => d.network === n).map((d) => d.metrics as Metrics | null));
      return { network: n, posts: published.filter((d) => d.network === n).length, reach: s.reach, engagement: s.engagement };
    });
    return {
      connections: conn,
      kpis: { posts: new Set(recent.filter((p) => p.publishedAt && p.publishedAt >= since).map((p) => p.id)).size, deliveries: published.length, reach: m.reach, engagement: m.engagement, clicks, signups,
        revenue: campaigns.reduce((a, c) => a + c.revenue, 0), redemptions: promos._count, discounts: Number(promos._sum.discount ?? 0) },
      byNetwork: byNet,
      campaigns: campaigns.filter((c) => c.active).slice(0, 6),
      upcoming, recent,
    };
  }
}

export function sumMetrics(list: (Metrics | null)[]) {
  let reach = 0; let engagement = 0;
  for (const m of list) {
    if (!m) continue;
    reach += m.reach ?? m.views ?? 0;
    engagement += (m.likes ?? 0) + (m.reactions ?? 0) + (m.comments ?? 0) + (m.shares ?? 0) + (m.saved ?? 0);
  }
  return { reach, engagement };
}
