'use client';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const getToken = () => (typeof window === 'undefined' ? null : localStorage.getItem('wasl_token'));
export const setToken = (t: string | null) => (t ? localStorage.setItem('wasl_token', t) : localStorage.removeItem('wasl_token'));

export async function api<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: init.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth')) {
    setToken(null);
    window.location.href = '/login';
  }
  if (!res.ok) {
    const m = data?.message;
    throw new ApiError(res.status, Array.isArray(m) ? m.join(', ') : m ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const omr = (v: number | string | null | undefined) =>
  v == null ? '—' : `OMR ${Number(v).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
export const when = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

export const STATUS: Record<string, [string, string]> = {
  REQUESTED: ['Needs quote', 'warn'], QUOTED: ['Quote sent', 'info'], BOOKED: ['Booked · awaiting driver', 'purple'],
  ASSIGNED: ['Truck confirmed', 'info'], AT_PICKUP: ['At pickup', 'info'], LOADED: ['Loaded', 'info'],
  IN_TRANSIT: ['In transit', 'info'], AT_DROPOFF: ['At drop-off', 'info'], DELIVERED: ['Delivered', 'ok'], CANCELLED: ['Cancelled', 'muted'],
};
export const TRUCK: Record<string, string> = { RIGID_7T: 'Rigid 7 t', FLATBED_12M: 'Flatbed 12 m', TRAILER: 'Trailer' };
export const CARGO: Record<string, string> = { STEEL: 'Steel', BUILDING_MATERIALS: 'Building materials', PIPES: 'Pipes', PALLETISED: 'Palletised', OTHER: 'Other' };
