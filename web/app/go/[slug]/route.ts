import { NextRequest, NextResponse } from 'next/server';

const API = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';

/** Tracked campaign link: counts the click (no personal data) and opens the landing page with UTM tags. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = req.nextUrl.searchParams.get('s') ?? 'direct';
  try {
    const r = await fetch(`${API}/public/go/${encodeURIComponent(slug)}?s=${encodeURIComponent(s)}`, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    const j = await r.json();
    if (typeof j?.to === 'string') return NextResponse.redirect(j.to, 302);
  } catch { /* fall through to the home page */ }
  return NextResponse.redirect(new URL('/', req.url), 302);
}
