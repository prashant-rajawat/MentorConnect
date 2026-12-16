function normalizeUrl(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/\/+$/, '');
}

export function getApiBaseUrl(): string {
  const apiUrl = normalizeUrl(import.meta.env.VITE_API_URL);
  if (apiUrl) return apiUrl;

  const socketUrl = normalizeUrl(import.meta.env.VITE_SOCKET_URL);
  if (socketUrl) return socketUrl;

  return '';
}

export function getSocketBaseUrl(): string {
  const socketUrl = normalizeUrl(import.meta.env.VITE_SOCKET_URL);
  if (socketUrl) return socketUrl;

  const apiUrl = normalizeUrl(import.meta.env.VITE_API_URL);
  if (apiUrl) return apiUrl;

  if (typeof window !== 'undefined') {
    return normalizeUrl(window.location.origin);
  }
  return 'http://localhost:3000';
}

export function getAppOrigin(): string {
  const configured = normalizeUrl(import.meta.env.VITE_APP_URL);
  if (configured) return configured;

  if (typeof window !== 'undefined') {
    return normalizeUrl(window.location.origin);
  }
  return 'http://localhost:3000';
}
