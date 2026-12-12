import { createCipheriv, randomBytes } from 'crypto';

/**
 * Social network adapters. Each takes a settings snapshot and an injectable fetch, so tests never touch the network.
 * Only our own posts (text, our images and videos, our links) are sent to these services: no customer data (REG-009 / PDPL).
 *
 * Facebook Pages and Instagram (Graph API, one Meta app, Page access token), TikTok (Content Posting API, Direct Post),
 * Snapchat (Public Profile API, stories / spotlight). WhatsApp has no public posting API for Channels, so WhatsApp
 * "posts" are sent as template broadcasts to opted-in shippers (see marketing.service.ts).
 */
export type Net = 'FACEBOOK' | 'INSTAGRAM' | 'TIKTOK' | 'SNAPCHAT' | 'WHATSAPP';
export type Cfg = Record<string, string | undefined>;
export type Http = typeof fetch;

export interface PostInput {
  title: string;
  text: string;
  media: { type: 'NONE' | 'IMAGE' | 'VIDEO'; urls: string[] }; // absolute, publicly reachable URLs
  link?: string;
  lang?: string;
}
export interface PublishResult { status: 'PUBLISHED' | 'PROCESSING' | 'FAILED'; externalId?: string; jobId?: string; url?: string; error?: string }
export type Metrics = Record<string, number>;

export interface Adapter {
  network: Net;
  /** Credentials present. */
  configured(): boolean;
  /** Why this post cannot go to this network, or null. */
  check(p: PostInput): string | null;
  publish(p: PostInput): Promise<PublishResult>;
  /** Follow up a post that is still processing on the network. */
  poll?(jobId: string): Promise<PublishResult>;
  insights?(externalId: string): Promise<Metrics | null>;
  /** Connection test: who we are connected as. */
  test(): Promise<{ ok: boolean; account?: string; error?: string }>;
}

export const SOCIAL_KEYS = ['SOCIAL_MODE', 'SITE_URL', 'SOCIAL_GRAPH_VERSION', 'META_PAGE_ID', 'META_PAGE_TOKEN', 'IG_USER_ID',
  'TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET', 'TIKTOK_REFRESH_TOKEN', 'TIKTOK_PRIVACY',
  'SNAP_PROFILE_ID', 'SNAP_CLIENT_ID', 'SNAP_CLIENT_SECRET', 'SNAP_REFRESH_TOKEN', 'SNAP_POST_AS', 'WA_CHANNEL_URL', 'WA_MARKETING_TEMPLATE'];

/** Caption limits per network (characters). */
export const LIMITS: Record<Net, number> = { FACEBOOK: 63206, INSTAGRAM: 2200, TIKTOK: 4000, SNAPCHAT: 160, WHATSAPP: 1024 };

const T = 20_000;
const caught = (e: any): PublishResult => ({ status: 'FAILED', error: String(e?.message ?? e).slice(0, 300) });
const errOf = (r: Response, j: any) => `${r.status} ${j?.error?.message ?? j?.error?.code ?? j?.message ?? JSON.stringify(j).slice(0, 200)}`.trim();
const caption = (p: PostInput, max: number) => {
  const full = p.link ? `${p.text}\n\n${p.link}` : p.text;
  return full.length <= max ? full : `${full.slice(0, max - 1)}…`;
};
async function json(r: Response) { return r.json().catch(() => ({})) as Promise<any>; }

// ---------- Facebook Page ----------
export class FacebookAdapter implements Adapter {
  network: Net = 'FACEBOOK';
  constructor(private c: Cfg, private http: Http = fetch) {}
  private get v() { return this.c.SOCIAL_GRAPH_VERSION || 'v26.0'; }
  private url(path: string) { return `https://graph.facebook.com/${this.v}/${path}`; }
  configured() { return !!(this.c.META_PAGE_ID && this.c.META_PAGE_TOKEN); }
  check(p: PostInput) { return p.text.trim() || p.media.urls.length ? null : 'Write some text or add a picture'; }
  private async post(path: string, body: Record<string, unknown>) {
    const r = await this.http(this.url(path), { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, access_token: this.c.META_PAGE_TOKEN }), signal: AbortSignal.timeout(T) });
    const j = await json(r);
    if (!r.ok || j.error) throw new Error(errOf(r, j));
    return j;
  }
  async publish(p: PostInput): Promise<PublishResult> {
    const page = this.c.META_PAGE_ID!;
    const message = caption(p, LIMITS.FACEBOOK);
    try {
      let id: string;
      if (p.media.type === 'VIDEO') id = (await this.post(`${page}/videos`, { file_url: p.media.urls[0], description: message, title: p.title })).id;
      else if (p.media.type === 'IMAGE' && p.media.urls.length === 1) { const j = await this.post(`${page}/photos`, { url: p.media.urls[0], caption: message }); id = j.post_id ?? j.id; }
      else if (p.media.type === 'IMAGE') {
        const ids: string[] = [];
        for (const u of p.media.urls.slice(0, 10)) ids.push((await this.post(`${page}/photos`, { url: u, published: false })).id);
        id = (await this.post(`${page}/feed`, { message, attached_media: ids.map((media_fbid) => ({ media_fbid })) })).id;
      } else id = (await this.post(`${page}/feed`, { message: p.text, ...(p.link ? { link: p.link } : {}) })).id;
      return { status: 'PUBLISHED', externalId: id, url: `https://www.facebook.com/${id}` };
    } catch (e) { return caught(e); }
  }
  async insights(id: string): Promise<Metrics | null> {
    const r = await this.http(this.url(`${id}?fields=shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)&access_token=${encodeURIComponent(this.c.META_PAGE_TOKEN!)}`), { signal: AbortSignal.timeout(T) });
    const j = await json(r);
    if (!r.ok) return null;
    return { reactions: j.reactions?.summary?.total_count ?? 0, comments: j.comments?.summary?.total_count ?? 0, shares: j.shares?.count ?? 0 };
  }
  async test() {
    try {
      const r = await this.http(this.url(`${this.c.META_PAGE_ID}?fields=name,followers_count&access_token=${encodeURIComponent(this.c.META_PAGE_TOKEN!)}`), { signal: AbortSignal.timeout(T) });
      const j = await json(r);
      return r.ok ? { ok: true, account: `${j.name}${j.followers_count != null ? ` · ${j.followers_count} followers` : ''}` } : { ok: false, error: errOf(r, j) };
    } catch (e: any) { return { ok: false, error: e.message }; }
  }
}

// ---------- Instagram professional account (via the Facebook Page) ----------
export class InstagramAdapter implements Adapter {
  network: Net = 'INSTAGRAM';
  constructor(private c: Cfg, private http: Http = fetch) {}
  private get v() { return this.c.SOCIAL_GRAPH_VERSION || 'v26.0'; }
  private url(path: string) { return `https://graph.facebook.com/${this.v}/${path}`; }
  configured() { return !!(this.c.IG_USER_ID && this.c.META_PAGE_TOKEN); }
  check(p: PostInput) {
    if (p.media.type === 'NONE' || !p.media.urls.length) return 'Instagram needs a picture or a video';
    if (p.media.type === 'IMAGE' && p.media.urls.some((u) => !/\.jpe?g(\?|$)/i.test(u))) return 'Instagram takes JPEG pictures only';
    return null;
  }
  private async call(path: string, body?: Record<string, unknown>) {
    const tok = encodeURIComponent(this.c.META_PAGE_TOKEN!);
    const r = body
      ? await this.http(this.url(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, access_token: this.c.META_PAGE_TOKEN }), signal: AbortSignal.timeout(T) })
      : await this.http(this.url(`${path}${path.includes('?') ? '&' : '?'}access_token=${tok}`), { signal: AbortSignal.timeout(T) });
    const j = await json(r);
    if (!r.ok || j.error) throw new Error(errOf(r, j));
    return j;
  }
  async publish(p: PostInput): Promise<PublishResult> {
    const ig = this.c.IG_USER_ID!;
    const cap = caption(p, LIMITS.INSTAGRAM);
    try {
      let container: string;
      if (p.media.type === 'VIDEO') container = (await this.call(`${ig}/media`, { media_type: 'REELS', video_url: p.media.urls[0], caption: cap })).id;
      else if (p.media.urls.length === 1) container = (await this.call(`${ig}/media`, { image_url: p.media.urls[0], caption: cap })).id;
      else {
        const children: string[] = [];
        for (const u of p.media.urls.slice(0, 10)) children.push((await this.call(`${ig}/media`, { image_url: u, is_carousel_item: true })).id);
        container = (await this.call(`${ig}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption: cap })).id;
      }
      return this.poll(container);
    } catch (e) { return caught(e); }
  }
  /** Publish the container once Instagram has processed it (videos take a while). */
  async poll(container: string): Promise<PublishResult> {
    try {
      const st = await this.call(`${container}?fields=status_code,status`);
      if (st.status_code === 'IN_PROGRESS') return { status: 'PROCESSING', jobId: container };
      if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') return { status: 'FAILED', error: `Instagram could not process the media: ${st.status ?? st.status_code}` };
      const pub = await this.call(`${this.c.IG_USER_ID}/media_publish`, { creation_id: container });
      const info = await this.call(`${pub.id}?fields=permalink`).catch(() => ({} as any));
      return { status: 'PUBLISHED', externalId: pub.id, url: info.permalink };
    } catch (e) { return caught(e); }
  }
  async insights(id: string): Promise<Metrics | null> {
    try {
      const base = await this.call(`${id}?fields=like_count,comments_count`);
      const out: Metrics = { likes: base.like_count ?? 0, comments: base.comments_count ?? 0 };
      const ins = await this.call(`${id}/insights?metric=reach,views,shares,saved`).catch(() => null);
      for (const m of ins?.data ?? []) out[m.name] = m.values?.[0]?.value ?? m.total_value?.value ?? 0;
      return out;
    } catch { return null; }
  }
  async test() {
    try { const j = await this.call(`${this.c.IG_USER_ID}?fields=username,followers_count`); return { ok: true, account: `@${j.username}${j.followers_count != null ? ` · ${j.followers_count} followers` : ''}` }; }
    catch (e: any) { return { ok: false, error: e.message }; }
  }
}

// ---------- TikTok (Content Posting API, Direct Post) ----------
export class TikTokAdapter implements Adapter {
  network: Net = 'TIKTOK';
  private access?: string;
  /** Called when TikTok rotates the refresh token, so it can be saved. */
  constructor(private c: Cfg, private http: Http = fetch, private saveRefresh?: (token: string) => Promise<unknown>) {}
  configured() { return !!(this.c.TIKTOK_CLIENT_KEY && this.c.TIKTOK_CLIENT_SECRET && this.c.TIKTOK_REFRESH_TOKEN); }
  check(p: PostInput) { return p.media.type === 'NONE' || !p.media.urls.length ? 'TikTok needs a video or pictures' : null; }
  private async token() {
    if (this.access) return this.access;
    const r = await this.http('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(T),
      body: new URLSearchParams({ client_key: this.c.TIKTOK_CLIENT_KEY!, client_secret: this.c.TIKTOK_CLIENT_SECRET!, grant_type: 'refresh_token', refresh_token: this.c.TIKTOK_REFRESH_TOKEN! }).toString(),
    });
    const j = await json(r);
    if (!r.ok || !j.access_token) throw new Error(`TikTok sign-in: ${j.error_description ?? j.error ?? r.status}`);
    if (j.refresh_token && j.refresh_token !== this.c.TIKTOK_REFRESH_TOKEN) await this.saveRefresh?.(j.refresh_token);
    return (this.access = j.access_token as string);
  }
  private async call(path: string, body: unknown) {
    const r = await this.http(`https://open.tiktokapis.com${path}`, { method: 'POST', signal: AbortSignal.timeout(T),
      headers: { Authorization: `Bearer ${await this.token()}`, 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(body) });
    const j = await json(r);
    if (!r.ok || (j.error?.code && j.error.code !== 'ok')) throw new Error(`${r.status} ${j.error?.code ?? ''} ${j.error?.message ?? ''}`.trim());
    return j.data ?? {};
  }
  async publish(p: PostInput): Promise<PublishResult> {
    try {
      const info = await this.call('/v2/post/publish/creator_info/query/', {});
      const allowed: string[] = info.privacy_level_options ?? [];
      const want = this.c.TIKTOK_PRIVACY || 'PUBLIC_TO_EVERYONE';
      const privacy_level = allowed.length && !allowed.includes(want) ? allowed[0] : want;
      const text = caption(p, 2200);
      const d = p.media.type === 'VIDEO'
        ? await this.call('/v2/post/publish/video/init/', { post_info: { title: text, privacy_level }, source_info: { source: 'PULL_FROM_URL', video_url: p.media.urls[0] } })
        : await this.call('/v2/post/publish/content/init/', { media_type: 'PHOTO', post_mode: 'DIRECT_POST',
            post_info: { title: p.title.slice(0, 90), description: text, privacy_level, auto_add_music: true },
            source_info: { source: 'PULL_FROM_URL', photo_images: p.media.urls.slice(0, 35), photo_cover_index: 0 } });
      return { status: 'PROCESSING', jobId: d.publish_id };
    } catch (e) { return caught(e); }
  }
  async poll(publishId: string): Promise<PublishResult> {
    try {
      const d = await this.call('/v2/post/publish/status/fetch/', { publish_id: publishId });
      if (d.status === 'FAILED') return { status: 'FAILED', error: `TikTok: ${d.fail_reason ?? 'failed'}` };
      if (d.status !== 'PUBLISH_COMPLETE') return { status: 'PROCESSING', jobId: publishId };
      const id = d.publicaly_available_post_id?.[0] ?? d.publicly_available_post_id?.[0];
      return { status: 'PUBLISHED', externalId: id ? String(id) : publishId, url: id ? `https://www.tiktok.com/video/${id}` : undefined };
    } catch (e) { return caught(e); }
  }
  async insights(id: string): Promise<Metrics | null> {
    try {
      const d = await this.call('/v2/video/query/?fields=view_count,like_count,comment_count,share_count', { filters: { video_ids: [id] } });
      const v = d.videos?.[0];
      return v ? { views: v.view_count ?? 0, likes: v.like_count ?? 0, comments: v.comment_count ?? 0, shares: v.share_count ?? 0 } : null;
    } catch { return null; }
  }
  async test() {
    try { const d = await this.call('/v2/post/publish/creator_info/query/', {}); return { ok: true, account: `@${d.creator_username ?? d.creator_nickname ?? 'connected'}` }; }
    catch (e: any) { return { ok: false, error: e.message }; }
  }
}

// ---------- Snapchat Public Profile ----------
export class SnapchatAdapter implements Adapter {
  network: Net = 'SNAPCHAT';
  private access?: string;
  constructor(private c: Cfg, private http: Http = fetch, private saveRefresh?: (token: string) => Promise<unknown>) {}
  configured() { return !!(this.c.SNAP_PROFILE_ID && this.c.SNAP_CLIENT_ID && this.c.SNAP_CLIENT_SECRET && this.c.SNAP_REFRESH_TOKEN); }
  check(p: PostInput) {
    if (p.media.type === 'NONE' || !p.media.urls.length) return 'Snapchat needs a video or a picture';
    if (this.c.SNAP_POST_AS === 'spotlight' && p.media.type !== 'VIDEO') return 'Snapchat Spotlight takes videos only';
    return null;
  }
  private async token() {
    if (this.access) return this.access;
    const r = await this.http('https://accounts.snapchat.com/login/oauth2/access_token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(T),
      body: new URLSearchParams({ client_id: this.c.SNAP_CLIENT_ID!, client_secret: this.c.SNAP_CLIENT_SECRET!, grant_type: 'refresh_token', refresh_token: this.c.SNAP_REFRESH_TOKEN! }).toString(),
    });
    const j = await json(r);
    if (!r.ok || !j.access_token) throw new Error(`Snapchat sign-in: ${j.error_description ?? j.error ?? r.status}`);
    if (j.refresh_token && j.refresh_token !== this.c.SNAP_REFRESH_TOKEN) await this.saveRefresh?.(j.refresh_token);
    return (this.access = j.access_token as string);
  }
  private async call(path: string, init: { json?: unknown; form?: FormData } = {}) {
    const headers: Record<string, string> = { Authorization: `Bearer ${await this.token()}` };
    if (init.json) headers['Content-Type'] = 'application/json';
    const r = await this.http(`https://businessapi.snapchat.com${path.startsWith('/') ? '' : '/'}${path}`, { method: 'POST', headers, signal: AbortSignal.timeout(60_000),
      body: init.form ?? (init.json ? JSON.stringify(init.json) : undefined) });
    const j = await json(r);
    if (!r.ok) throw new Error(errOf(r, j));
    return j;
  }
  /** Media is uploaded encrypted (AES-256-CBC) in up to 32 MB parts, then finalized. */
  private async upload(url: string, type: 'IMAGE' | 'VIDEO') {
    const src = await this.http(url, { signal: AbortSignal.timeout(60_000) });
    if (!src.ok) throw new Error(`Could not read ${url}`);
    const plain = Buffer.from(await src.arrayBuffer());
    const key = randomBytes(32); const iv = randomBytes(16);
    const c = createCipheriv('aes-256-cbc', key, iv);
    const enc = Buffer.concat([c.update(plain), c.final()]);
    const m = await this.call(`/v1/public_profiles/${this.c.SNAP_PROFILE_ID}/media`, { json: { type, name: `rahelah-${Date.now()}`, key: key.toString('base64'), iv: iv.toString('base64') } });
    const PART = 32 * 1024 * 1024;
    for (let i = 0, n = 1; i < enc.length; i += PART, n++) {
      const f = new FormData();
      f.set('action', 'ADD'); f.set('part_number', String(n));
      f.set('file', new Blob([new Uint8Array(enc.subarray(i, i + PART))]), `part${n}`);
      await this.call(m.add_path, { form: f });
    }
    const f = new FormData(); f.set('action', 'FINALIZE');
    await this.call(m.finalize_path, { form: f });
    return m.media_id as string;
  }
  async publish(p: PostInput): Promise<PublishResult> {
    try {
      const mediaId = await this.upload(p.media.urls[0], p.media.type === 'VIDEO' ? 'VIDEO' : 'IMAGE');
      const prof = `/v1/public_profiles/${this.c.SNAP_PROFILE_ID}`;
      const as = this.c.SNAP_POST_AS || 'story';
      const link = p.link ? { link: p.link, link_sticker_text: p.lang === 'ar' ? 'اطلب الآن' : 'Book now' } : {};
      const j = as === 'spotlight'
        ? await this.call(`${prof}/spotlights`, { json: { media_id: mediaId, locale: p.lang === 'ar' ? 'ar_AE' : 'en_US', description: caption({ ...p, link: undefined }, LIMITS.SNAPCHAT), ...link } })
        : as === 'saved'
          ? await this.call(`${prof}/saved_stories`, { json: { saved_stories: [{ title: p.title.slice(0, 45), snap_sources: [{ media_id: mediaId }] }] } })
          : await this.call(`${prof}/stories`, { json: { media_id: mediaId, ...link } });
      const id = j.spotlight?.id ?? j.story?.id ?? j.saved_stories?.[0]?.saved_story?.id ?? j.id ?? mediaId;
      return { status: 'PUBLISHED', externalId: String(id) };
    } catch (e) { return caught(e); }
  }
  async test() {
    try {
      const r = await this.http(`https://businessapi.snapchat.com/v1/public_profiles/${this.c.SNAP_PROFILE_ID}`, { headers: { Authorization: `Bearer ${await this.token()}` }, signal: AbortSignal.timeout(T) });
      const j = await json(r);
      const name = j.public_profiles?.[0]?.public_profile?.display_name ?? j.public_profile?.display_name;
      return r.ok ? { ok: true, account: name ?? 'connected' } : { ok: false, error: errOf(r, j) };
    } catch (e: any) { return { ok: false, error: e.message }; }
  }
}

/** Demo mode: behaves like a network without calling it, so the whole flow can be tried before accounts are approved. */
export class DemoAdapter implements Adapter {
  constructor(public network: Net, private real: Adapter) {}
  configured() { return true; }
  check(p: PostInput) { return this.real.check(p); }
  async publish(): Promise<PublishResult> {
    const id = `demo-${this.network.toLowerCase()}-${Date.now().toString(36)}`;
    return this.network === 'TIKTOK' || (this.network === 'INSTAGRAM') ? { status: 'PROCESSING', jobId: id } : { status: 'PUBLISHED', externalId: id };
  }
  async poll(jobId: string): Promise<PublishResult> { return { status: 'PUBLISHED', externalId: jobId }; }
  async insights(id: string): Promise<Metrics> {
    // Stable pseudo-random numbers per post that grow with time, so the dashboard looks alive.
    let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const ageH = Math.min(240, Math.max(1, (Date.now() - parseInt(id.split('-').pop()!, 36)) / 3_600_000));
    const reach = Math.round((400 + (h % 2600)) * Math.log2(1 + ageH));
    return { reach, views: Math.round(reach * 1.4), likes: Math.round(reach * (0.03 + (h % 7) / 200)), comments: Math.round(reach * 0.004), shares: Math.round(reach * 0.006) };
  }
  async test() { return { ok: true, account: 'Demo mode: nothing is posted' }; }
}

export function makeAdapter(net: Exclude<Net, 'WHATSAPP'>, c: Cfg, http: Http = fetch, save?: (key: string, v: string) => Promise<unknown>): Adapter {
  const real = net === 'FACEBOOK' ? new FacebookAdapter(c, http)
    : net === 'INSTAGRAM' ? new InstagramAdapter(c, http)
    : net === 'TIKTOK' ? new TikTokAdapter(c, http, save && ((t) => save('TIKTOK_REFRESH_TOKEN', t)))
    : new SnapchatAdapter(c, http, save && ((t) => save('SNAP_REFRESH_TOKEN', t)));
  return (c.SOCIAL_MODE ?? 'demo') === 'live' ? real : new DemoAdapter(net, real);
}
