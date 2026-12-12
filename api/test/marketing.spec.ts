import { FacebookAdapter, InstagramAdapter, TikTokAdapter, makeAdapter } from '../src/marketing/networks';
import { promoDiscount } from '../src/marketing/promotions';

const res = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('promoDiscount', () => {
  const p = (kind: 'PERCENT' | 'FIXED', value: number, maxDiscount: number | null = null, minSubtotal: number | null = null) => ({ kind, value, maxDiscount, minSubtotal } as any);
  it('percent with a cap', () => { expect(promoDiscount(p('PERCENT', 10, 40), 250)).toBe(25); expect(promoDiscount(p('PERCENT', 50, 40), 250)).toBe(40); });
  it('fixed never above the price', () => { expect(promoDiscount(p('FIXED', 5), 100)).toBe(5); expect(promoDiscount(p('FIXED', 500), 100)).toBe(100); });
  it('respects the minimum price', () => { expect(promoDiscount(p('FIXED', 5, null, 200), 150)).toBe(0); });
});

describe('social adapters', () => {
  const cfg = { SOCIAL_MODE: 'live', META_PAGE_ID: '111', META_PAGE_TOKEN: 'tok', IG_USER_ID: '222', TIKTOK_CLIENT_KEY: 'k', TIKTOK_CLIENT_SECRET: 's', TIKTOK_REFRESH_TOKEN: 'r1' };
  const post = { title: 'Launch', text: 'Hello', media: { type: 'IMAGE' as const, urls: ['https://x.om/a.jpg'] }, link: 'https://x.om/go/c?s=facebook' };

  it('Facebook posts a photo with the caption and link', async () => {
    const calls: any[] = [];
    const fb = new FacebookAdapter(cfg, (async (url: string, init: any) => { calls.push([url, JSON.parse(init.body)]); return res({ id: '9', post_id: '111_9' }); }) as any);
    const r = await fb.publish(post);
    expect(r).toMatchObject({ status: 'PUBLISHED', externalId: '111_9' });
    expect(calls[0][0]).toContain('/111/photos');
    expect(calls[0][1].caption).toContain('https://x.om/go/c?s=facebook');
  });

  it('Instagram creates a container then publishes it', async () => {
    const seq = [res({ id: 'c1' }), res({ status_code: 'FINISHED' }), res({ id: 'm1' }), res({ permalink: 'https://instagram.com/p/x' })];
    const ig = new InstagramAdapter(cfg, (async () => seq.shift()!) as any);
    expect(await ig.publish(post)).toMatchObject({ status: 'PUBLISHED', externalId: 'm1', url: 'https://instagram.com/p/x' });
  });

  it('Instagram refuses text-only and PNG posts', () => {
    const ig = new InstagramAdapter(cfg);
    expect(ig.check({ ...post, media: { type: 'NONE', urls: [] } })).toBeTruthy();
    expect(ig.check({ ...post, media: { type: 'IMAGE', urls: ['https://x.om/a.png'] } })).toBeTruthy();
  });

  it('TikTok refreshes the token, saves the rotated one and starts a photo post', async () => {
    const saved: string[] = [];
    const seq = [res({ access_token: 'a', refresh_token: 'r2' }), res({ data: { privacy_level_options: ['SELF_ONLY'] }, error: { code: 'ok' } }), res({ data: { publish_id: 'p1' }, error: { code: 'ok' } })];
    const bodies: any[] = [];
    const tt = new TikTokAdapter(cfg, (async (_u: string, init: any) => { bodies.push(init.body); return seq.shift()!; }) as any, async (t) => saved.push(t));
    expect(await tt.publish(post)).toMatchObject({ status: 'PROCESSING', jobId: 'p1' });
    expect(saved).toEqual(['r2']);
    expect(JSON.parse(bodies[2]).post_info.privacy_level).toBe('SELF_ONLY');
  });

  it('demo mode never calls the network', async () => {
    const a = makeAdapter('FACEBOOK', { SOCIAL_MODE: 'demo' }, (async () => { throw new Error('network!'); }) as any);
    expect((await a.publish(post)).status).toBe('PUBLISHED');
  });
});
