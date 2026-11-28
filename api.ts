const BASE = '/api';

export type Rol = 'ADMIN' | 'RECEPCIONISTA' | 'MEDICO' | 'CAJERO' | 'PACIENTE';
export interface User { id: number; username: string; nombre: string; rol: Rol }

const store = {
  get access() { return localStorage.getItem('access'); },
  get refresh() { return localStorage.getItem('refresh'); },
  set(a: string, r?: string) { localStorage.setItem('access', a); if (r) localStorage.setItem('refresh', r); },
  clear() { localStorage.removeItem('access'); localStorage.removeItem('refresh'); },
};

let onUnauthorized: () => void = () => {};
export const setOnUnauthorized = (fn: () => void) => { onUnauthorized = fn; };
export const tokens = store;

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function raw(method: string, path: string, body?: unknown) {
  return fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(store.access ? { Authorization: `Bearer ${store.access}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function refresh(): Promise<boolean> {
  if (!store.refresh) return false;
  const r = await fetch(BASE + '/auth/refresh', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: store.refresh }),
  });
  if (!r.ok) return false;
  const d = await r.json();
  store.set(d.accessToken, d.refreshToken);
  return true;
}

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  let r = await raw(method, path, body);
  if (r.status === 401 && path !== '/auth/login' && (await refresh())) r = await raw(method, path, body);
  if (r.status === 401 && path !== '/auth/login') { store.clear(); onUnauthorized(); }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(r.status, data?.error ?? `Error ${r.status}`);
  return data as T;
}

export const get = <T = any>(p: string) => api<T>('GET', p);
export const post = <T = any>(p: string, b?: unknown) => api<T>('POST', p, b ?? {});
export const put = <T = any>(p: string, b?: unknown) => api<T>('PUT', p, b ?? {});
export const patch = <T = any>(p: string, b?: unknown) => api<T>('PATCH', p, b ?? {});
