'use client';
import { arrow, getLang, locale, tr } from './i18n';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const getToken = () => (typeof window === 'undefined' ? null : localStorage.getItem('wasl_token'));
const getRefresh = () => (typeof window === 'undefined' ? null : localStorage.getItem('wasl_refresh'));
/** Save (or clear) the session. The access token lasts 15 minutes; the refresh token renews it quietly. */
export const setToken = (t: string | null, refresh?: string | null) => {
  if (t) localStorage.setItem('wasl_token', t); else localStorage.removeItem('wasl_token');
  if (refresh) localStorage.setItem('wasl_refresh', refresh); else if (!t || refresh === null) localStorage.removeItem('wasl_refresh');
};
/** Every sign-in response: store the session if it is one (not a second-step challenge). */
export const saveSession = (r: { token?: string; refreshToken?: string }) => { if (r.token) setToken(r.token, r.refreshToken ?? null); };

let refreshing: Promise<boolean> | null = null;
/** Swap the refresh token for a new pair once, even when several requests hit 401 together. */
export function refreshSession(): Promise<boolean> {
  const rt = getRefresh();
  if (!rt) return Promise.resolve(false);
  refreshing ??= fetch(`${API_URL}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Session': 'refresh' }, body: JSON.stringify({ refreshToken: rt }) })
    .then(async (res) => {
      if (!res.ok) return false;
      const d = await res.json();
      setToken(d.token, d.refreshToken);
      return true;
    })
    .catch(() => false)
    .finally(() => { setTimeout(() => { refreshing = null; }, 0); });
  return refreshing;
}

/** fetch with the session: adds the token, renews it on 401 and retries once. */
export async function authFetch(url: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Session', 'refresh');
  const tok = getToken();
  if (tok) headers.set('Authorization', `Bearer ${tok}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 && retry && tok && (await refreshSession())) return authFetch(url, init, false);
  return res;
}

/** Sign out this browser (ends the session on the server too). */
export async function signOut(everywhere = false) {
  const rt = getRefresh();
  await fetch(`${API_URL}/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) }, body: JSON.stringify({ ...(rt ? { refreshToken: rt } : {}), ...(everywhere ? { everywhere: true } : {}) }) }).catch(() => undefined);
  setToken(null);
}

export async function api<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  // Sign-in steps: no session yet, so no renew-and-retry and no redirect on a wrong code.
  const isAuth = /^\/auth\/(otp|login|register|password|refresh|logout|mfa\/verify)/.test(path);
  const res = await (isAuth ? fetch : authFetch)(`${API_URL}${path}`, {
    method: init.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Session': 'refresh', ...(isAuth && getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.status === 401 && typeof window !== 'undefined' && !isAuth) {
    setToken(null);
    window.location.href = '/login';
  }
  // Staff who must add an authenticator first.
  if (res.status === 403 && data?.code === 'MFA_SETUP_REQUIRED' && typeof window !== 'undefined' && !location.pathname.startsWith('/login')) {
    window.location.href = '/login?setup=mfa';
  }
  if (!res.ok) {
    const m = data?.message;
    throw new ApiError(res.status, Array.isArray(m) ? m.join(', ') : m ?? `Request failed (${res.status})`);
  }
  return data as T;
}

/** Currency label in the current language (OMR / ر.ع.). */
export const cur = () => tr('OMR');
export const omr = (v: number | string | null | undefined) =>
  v == null ? '—' : money(Number(v).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }));
/** Amount with the currency where each language puts it: OMR 12.500 / 12.500 ر.ع. */
export const money = (n: string | number) => (getLang() === 'ar' ? `${n} ${cur()}` : `${cur()} ${n}`);
export const route = (a?: string | null, b?: string | null) => `${city(a)} ${arrow()} ${city(b)}`;
export const when = (d?: string | null) =>
  d ? new Date(d).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
export const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const clock = (d?: string | null) => (d ? new Date(d).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) : '—');
/** Translated label for a lookup value (status, truck, cargo, city). */
export const L = (map: Record<string, string>, k?: string | null) => (k ? tr(map[k] ?? k) : '—');
export const city = (c?: string | null) => (c ? tr(c) : '—');

export const STATUS: Record<string, [string, string]> = {
  REQUESTED: ['Needs quote', 'warn'], QUOTED: ['Quote sent', 'info'], BOOKED: ['Booked · awaiting driver', 'purple'],
  ASSIGNED: ['Truck confirmed', 'purple'], AT_PICKUP: ['At pickup', 'road'], LOADED: ['Loaded', 'road'],
  IN_TRANSIT: ['In transit', 'road'], AT_DROPOFF: ['At drop-off', 'road'], DELIVERED: ['Delivered', 'ok'], CANCELLED: ['Cancelled', 'muted'],
  EN_ROUTE: ['On the way to pickup', 'road'], NO_CARRIER: ['No carrier found', 'bad'], EXPIRED: ['Expired', 'muted'], DISPUTED: ['Disputed', 'bad'],
};
// PRD FR-010 vehicle categories, with the maximum load the API enforces (FR-013/FR-015).
export const TRUCK: Record<string, string> = { PICKUP: 'Pickup truck', CAR_CARRIER: 'Car carrier', DYNA: 'Dyna' };
export const TRUCK_MAX_T: Record<string, number> = { PICKUP: 1.5, CAR_CARRIER: 20, DYNA: 7 };
export const CARGO: Record<string, string> = { STEEL: 'Steel', BUILDING_MATERIALS: 'Building materials', PIPES: 'Pipes', PALLETISED: 'Palletised', VEHICLES: 'Vehicles', OTHER: 'Other' };

export const homeFor = (role?: string) =>
  role === 'SHIPPER' ? '/app' : role === 'CARRIER_ADMIN' ? '/carrier' : role === 'DISPATCHER' || role === 'ADMIN' ? '/ops' : '/login';

/** Approximate city centres for maps when an address has no coordinates. */
export const CITY: Record<string, [number, number]> = {
  Muscat: [23.588, 58.383], Barka: [23.679, 57.886], Sohar: [24.347, 56.709], Nizwa: [22.933, 57.533],
  Duqm: [19.662, 57.704], Salalah: [17.019, 54.089], Sur: [22.566, 59.529], Ibri: [23.226, 56.515], Other: [23.0, 57.5],
};
export const CITIES = ['Muscat', 'Barka', 'Sohar', 'Nizwa', 'Duqm', 'Salalah', 'Sur', 'Ibri', 'Other'];
export const SERVICE: Record<string, string> = {
  Muscat: 'Verified carriers, daily', Barka: 'Verified carriers, daily', Sohar: 'Verified carriers, daily',
  Nizwa: 'Scheduled where supply is confirmed', Duqm: 'Manual quotation, pre-planned', Salalah: 'Pre-booked with local partner',
  Sur: 'Best-effort request for quote', Ibri: 'Best-effort request for quote', Other: 'Best-effort request for quote',
};

export async function upload(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await authFetch(`${API_URL}/files`, { method: 'POST', body: fd });
  if (!res.ok) throw new ApiError(res.status, 'Upload failed');
  return (await res.json()).url;
}
export const fileUrl = (u?: string | null) => (u ? `${API_URL.replace(/\/api\/v1$/, '')}${u}` : '#');
