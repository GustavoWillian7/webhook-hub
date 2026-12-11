const API_BASE = '/api';

const ADMIN_KEY_KEY = 'webhook-hub-admin-key';

export function getAdminKey(): string | null {
  return sessionStorage.getItem(ADMIN_KEY_KEY);
}

export function setAdminKey(key: string): void {
  sessionStorage.setItem(ADMIN_KEY_KEY, key);
}

export function clearAdminKey(): void {
  sessionStorage.removeItem(ADMIN_KEY_KEY);
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: Record<string, unknown>;
  query?: Record<string, string | undefined>;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const adminKey = getAdminKey();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (adminKey) {
    headers['X-Admin-Key'] = adminKey;
  }

  let url = `${API_BASE}${path}`;
  if (options.query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined) params.append(key, value);
    }
    const queryString = params.toString();
    if (queryString) url += `?${queryString}`;
  }

  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (response.status === 401) {
    clearAdminKey();
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(body.error || `HTTP ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function login(key: string): Promise<void> {
  // Valida a chave chamando um endpoint protegido.
  setAdminKey(key);
  await apiRequest('/admin/sources', { method: 'GET' });
}
