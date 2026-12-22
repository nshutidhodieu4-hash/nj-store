let inMemoryCsrfToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setCsrfToken(token: string | null) {
  inMemoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorizedHandler = handler;
}

export async function apiRequest<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'NJStoreClient');

  if (
    inMemoryCsrfToken &&
    method !== 'GET' &&
    method !== 'HEAD' &&
    method !== 'OPTIONS'
  ) {
    headers.set('X-CSRF-Token', inMemoryCsrfToken);
  }

  const res = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'same-origin',
  });

  if (res.status === 401 && url.startsWith('/api/admin/') && !url.startsWith('/api/admin/auth/')) {
    inMemoryCsrfToken = null;
    if (onUnauthorizedHandler) onUnauthorizedHandler();
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    throw new Error(`Request failed (${res.status})`);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export async function downloadProtectedCsv(url: string, fallbackFilename: string) {
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { 'X-Requested-With': 'NJStoreClient' },
  });
  if (res.status === 401 && onUnauthorizedHandler) {
    inMemoryCsrfToken = null;
    onUnauthorizedHandler();
    throw new Error('Please sign in again.');
  }
  if (!res.ok) {
    throw new Error('Unable to export CSV file.');
  }
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') || '';
  const match = cd.match(/filename="([^"]+)"/i);
  const filename = match?.[1] || fallbackFilename;
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}
