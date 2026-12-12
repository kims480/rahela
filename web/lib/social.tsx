'use client';
import { API_URL, ApiError, getToken } from './api';

export const NETS = ['FACEBOOK', 'INSTAGRAM', 'TIKTOK', 'SNAPCHAT', 'WHATSAPP'] as const;
export type Net = (typeof NETS)[number];
export const NET_NAME: Record<Net, string> = { FACEBOOK: 'Facebook', INSTAGRAM: 'Instagram', TIKTOK: 'TikTok', SNAPCHAT: 'Snapchat', WHATSAPP: 'WhatsApp' };
export const LIMITS: Record<Net, number> = { FACEBOOK: 63206, INSTAGRAM: 2200, TIKTOK: 2200, SNAPCHAT: 160, WHATSAPP: 900 };

/** Post and delivery states: label + badge colour. */
export const POST_STATUS: Record<string, [string, string]> = {
  DRAFT: ['Draft', 'muted'], SCHEDULED: ['Scheduled', 'info'], PUBLISHING: ['Publishing', 'purple'],
  PUBLISHED: ['Published', 'ok'], PARTIAL: ['Partly published', 'warn'], FAILED: ['Not published', 'warn'],
};
export const DELIVERY_STATUS: Record<string, [string, string]> = {
  PENDING: ['Waiting', 'muted'], PROCESSING: ['Processing', 'purple'], PUBLISHED: ['Live', 'ok'], FAILED: ['Failed', 'warn'],
};
export const OBJECTIVES: [string, string][] = [['AWARENESS', 'Awareness'], ['SIGNUPS', 'New sign-ups'], ['BOOKINGS', 'More bookings'], ['REACTIVATION', 'Win back shippers']];
export const ACTIVITY: [string, string][] = [['any', 'All shippers'], ['new', 'Signed up, never booked'], ['active', 'Booked in the last 30 days'], ['lapsed', 'No booking in 60 days']];

/** Small brand marks (simplified shapes in brand colours, drawn here so no third-party assets are loaded). */
export function NetIcon({ n, size = 22 }: { n: Net | string; size?: number }) {
  const s = { width: size, height: size, flex: 'none' as const, display: 'block' };
  switch (n) {
    case 'FACEBOOK': return (<svg viewBox="0 0 24 24" style={s} aria-hidden="true"><rect width="24" height="24" rx="6" fill="#1877F2" /><path d="M13.3 20v-6.4h2.2l.3-2.5h-2.5V9.5c0-.7.2-1.2 1.2-1.2h1.4V6.1a18 18 0 0 0-2-.1c-2 0-3.3 1.2-3.3 3.4v1.7H8.4v2.5h2.2V20z" fill="#fff" /></svg>);
    case 'INSTAGRAM': return (<svg viewBox="0 0 24 24" style={s} aria-hidden="true"><defs><linearGradient id="igg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#FEC053" /><stop offset=".5" stopColor="#E1306C" /><stop offset="1" stopColor="#5B51D8" /></linearGradient></defs><rect width="24" height="24" rx="6" fill="url(#igg)" /><rect x="6" y="6" width="12" height="12" rx="3.6" fill="none" stroke="#fff" strokeWidth="1.7" /><circle cx="12" cy="12" r="2.9" fill="none" stroke="#fff" strokeWidth="1.7" /><circle cx="15.6" cy="8.4" r=".9" fill="#fff" /></svg>);
    case 'TIKTOK': return (<svg viewBox="0 0 24 24" style={s} aria-hidden="true"><rect width="24" height="24" rx="6" fill="#111" /><path d="M14.2 5.5c.3 1.6 1.3 2.7 2.9 2.9v2.2a5 5 0 0 1-2.9-.9v4.4a3.9 3.9 0 1 1-3.9-3.9h.4v2.3a1.7 1.7 0 1 0 1.3 1.6V5.5z" fill="#25F4EE" transform="translate(-.6 -.4)" /><path d="M14.2 5.5c.3 1.6 1.3 2.7 2.9 2.9v2.2a5 5 0 0 1-2.9-.9v4.4a3.9 3.9 0 1 1-3.9-3.9h.4v2.3a1.7 1.7 0 1 0 1.3 1.6V5.5z" fill="#FE2C55" transform="translate(.6 .4)" /><path d="M14.2 5.5c.3 1.6 1.3 2.7 2.9 2.9v2.2a5 5 0 0 1-2.9-.9v4.4a3.9 3.9 0 1 1-3.9-3.9h.4v2.3a1.7 1.7 0 1 0 1.3 1.6V5.5z" fill="#fff" /></svg>);
    case 'SNAPCHAT': return (<svg viewBox="0 0 24 24" style={s} aria-hidden="true"><rect width="24" height="24" rx="6" fill="#FFFC00" /><path d="M12 5.2c2.3 0 3.8 1.8 3.8 3.9v1.6c.4.2.9 0 1.3-.1.4 0 .6.4.3.7-.4.3-1 .5-1.4.7.5 1.3 1.5 2.3 2.7 2.7.3.1.3.5 0 .6-.6.3-1.3.3-1.6.6-.2.3 0 .8-.5.8-.6 0-1.2-.3-1.9 0-.8.3-1.5 1.1-2.7 1.1s-1.9-.8-2.7-1.1c-.7-.3-1.3 0-1.9 0-.5 0-.3-.5-.5-.8-.3-.3-1-.3-1.6-.6-.3-.1-.3-.5 0-.6 1.2-.4 2.2-1.4 2.7-2.7-.4-.2-1-.4-1.4-.7-.3-.3-.1-.7.3-.7.4.1.9.3 1.3.1V9.1c0-2.1 1.5-3.9 3.8-3.9z" fill="#fff" stroke="#111" strokeWidth=".9" /></svg>);
    case 'WHATSAPP': return (<svg viewBox="0 0 24 24" style={s} aria-hidden="true"><rect width="24" height="24" rx="6" fill="#25D366" /><path d="M12 5.5a6.4 6.4 0 0 0-5.5 9.7l-.9 3.3 3.4-.9A6.4 6.4 0 1 0 12 5.5z" fill="none" stroke="#fff" strokeWidth="1.5" /><path d="M9.7 9.2c.2-.4.4-.4.6-.4h.4c.1 0 .3 0 .4.3l.6 1.3c0 .1 0 .3-.1.4l-.4.5c-.1.1-.1.2 0 .4.4.7 1.1 1.4 1.9 1.8.2.1.3.1.4 0l.5-.6c.1-.1.3-.2.4-.1l1.3.6c.2.1.3.2.3.3 0 .3 0 .9-.4 1.2-.4.4-1 .6-1.6.5-1.9-.4-3.8-2.1-4.6-3.9-.3-.8-.2-1.6.3-2.3z" fill="#fff" /></svg>);
    default: return null;
  }
}

/** Upload a picture or video for a post (up to 200 MB). */
export async function uploadMedia(file: File): Promise<{ url: string; type: 'IMAGE' | 'VIDEO' }> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(`${API_URL}/ops/social/media`, { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` }, body: fd });
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, j?.message ?? 'Upload failed');
  return j;
}

export const num = (n?: number | null) => (n == null ? '–' : n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : n.toLocaleString('en-US'));
/** datetime-local value for a Date. */
export const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
