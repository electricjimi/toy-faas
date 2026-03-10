const API_KEY_STORAGE_KEY = 'serveless-api-key'

export function getApiKey(): string | null {
  return localStorage.getItem(API_KEY_STORAGE_KEY)
}

export function setApiKey(key: string): void {
  localStorage.setItem(API_KEY_STORAGE_KEY, key)
}

export function clearApiKey(): void {
  localStorage.removeItem(API_KEY_STORAGE_KEY)
}

async function request(url: string, options: RequestInit = {}): Promise<Response> {
  const apiKey = getApiKey()
  const headers = new Headers(options.headers)
  
  if (apiKey) {
    headers.set('Authorization', `Bearer ${apiKey}`)
  }
  
  return fetch(url, { ...options, headers })
}

export const api = {
  get: (url: string) => request(url),
  post: (url: string, body?: unknown) => request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }),
  put: (url: string, body?: unknown) => request(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }),
  delete: (url: string) => request(url, { method: 'DELETE' }),
}
