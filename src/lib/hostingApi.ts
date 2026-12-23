/**
 * Client HTTP untuk PHP REST API + MySQL di Shared Hosting cPanel.
 * - Jika VITE_API_BASE_URL kosong, aplikasi berjalan dalam Mode Pratinjau Lokal (localStorage).
 * - Token sesi Bearer disimpan HANYA di memori JS (bukan localStorage) dan juga
 *   didukung melalui cookie HttpOnly dari server.
 */

const rawBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';

export const apiBaseUrl = rawBase.replace(/\/+$/, '');
export const isHostingApiConfigured = apiBaseUrl.length > 0;

let inMemoryBearerToken: string | null = null;

export function setSessionToken(token: string | null) {
  inMemoryBearerToken = token && token.trim().length > 0 ? token.trim() : null;
}

export function clearSessionToken() {
  inMemoryBearerToken = null;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  if (!isHostingApiConfigured) {
    throw new ApiError(0, 'Database hosting MySQL belum dikonfigurasi.');
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${apiBaseUrl}${normalizedPath}`;

  const headers = new Headers(options.headers || {});
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  headers.set('X-Requested-With', 'KinerjaKu');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryBearerToken) {
    headers.set('Authorization', `Bearer ${inMemoryBearerToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  let payload: Record<string, unknown> | null = null;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const msg =
      (payload && typeof payload.error === 'string' && payload.error) ||
      `Terjadi kesalahan server (${response.status}).`;
    throw new ApiError(response.status, msg);
  }

  return payload as T;
}
