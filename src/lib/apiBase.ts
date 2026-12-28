import { Capacitor } from '@capacitor/core';

const DEFAULT_NATIVE_BACKEND_URL =
  'https://jarvis-rehan-rza.onrender.com';
const STORAGE_KEY = 'jarvis_backend_url';

function normalizeBaseUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/\/+$/, '');
}

export function isNativeCapacitorApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getBackendBaseUrl(): string {
  if (typeof window === 'undefined') return '';

  const stored = normalizeBaseUrl(window.localStorage.getItem(STORAGE_KEY));
  if (stored) return stored;

  const envUrl = normalizeBaseUrl(
    import.meta.env.VITE_JARVIS_BACKEND_URL as string | undefined
  );

  if (isNativeCapacitorApp()) {
    return envUrl || DEFAULT_NATIVE_BACKEND_URL;
  }

  return '';
}

export function setBackendBaseUrl(url: string): void {
  if (typeof window === 'undefined') return;
  const clean = normalizeBaseUrl(url);
  if (!clean) {
    window.localStorage.removeItem(STORAGE_KEY);
  } else {
    window.localStorage.setItem(STORAGE_KEY, clean);
  }
}

export function getCandidateBackendUrls(): string[] {
  if (typeof window === 'undefined') return [];
  const list: string[] = [];
  const add = (raw?: string | null) => {
    const clean = normalizeBaseUrl(raw);
    if (clean && !list.includes(clean)) {
      list.push(clean);
    }
  };
  add(window.localStorage.getItem(STORAGE_KEY));
  add(import.meta.env.VITE_JARVIS_BACKEND_URL as string | undefined);
  if (isNativeCapacitorApp()) {
    add(DEFAULT_NATIVE_BACKEND_URL);
  }
  return list;
}

export async function wakeUpBackend(timeoutMs = 12000): Promise<boolean> {
  const target = resolveApiUrl('/api/health');
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await window.fetch(target, {
      cache: 'no-store',
      signal: controller.signal,
    });
    return resp.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export function resolveApiUrl(path: string): string {
  if (!path.startsWith('/')) return path;
  const base = getBackendBaseUrl();
  return base ? `${base}${path}` : path;
}

export function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  return window.fetch(resolveApiUrl(input), init);
}

export function getLiveWebSocketUrl(): string {
  const base = getBackendBaseUrl();
  if (base) {
    const wsBase = base
      .replace(/^https:\/\//i, 'wss://')
      .replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/live`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/live`;
}

let proxyInstalled = false;

export function installCapacitorFetchProxy(): void {
  if (proxyInstalled || typeof window === 'undefined') return;
  proxyInstalled = true;

  // Never override window.fetch on standard web browsers (some environments expose fetch as getter-only).
  if (!isNativeCapacitorApp()) return;

  try {
    const originalFetch = window.fetch.bind(window);
    const wrappedFetch = (input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof input === 'string' && input.startsWith('/api/')) {
        return originalFetch(resolveApiUrl(input), init);
      }
      if (input instanceof Request) {
        const reqUrl = input.url;
        const originPrefix = `${window.location.origin}/api/`;
        if (reqUrl.startsWith(originPrefix)) {
          const rel = reqUrl.slice(window.location.origin.length);
          const resolved = resolveApiUrl(rel);
          if (resolved !== rel) {
            return originalFetch(new Request(resolved, input), init);
          }
        }
      }
      return originalFetch(input, init);
    };

    const desc =
      Object.getOwnPropertyDescriptor(window, 'fetch') ||
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(window), 'fetch');

    if (desc && desc.configurable === false && !desc.writable) {
      return;
    }

    Object.defineProperty(window, 'fetch', {
      value: wrappedFetch,
      configurable: true,
      writable: true,
    });
  } catch {
    // Fallback handled directly by apiFetch(...) callers
  }
}

export interface ClientTimeContext {
  timeZone: string;
  utcOffsetMinutes: number;
  localDateTime: string;
  localTime: string;
  localDate: string;
  isoNow: string;
}

export function getClientTimeContext(): ClientTimeContext {
  const now = new Date();
  let timeZone = 'Asia/Kolkata';
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && resolved.trim()) {
      timeZone = resolved.trim();
    }
  } catch {
    // Fallback handled below
  }
  const utcOffsetMinutes = -now.getTimezoneOffset();
  return {
    timeZone,
    utcOffsetMinutes,
    localDateTime: now.toLocaleString('en-US', {
      dateStyle: 'full',
      timeStyle: 'medium',
      timeZone,
    }),
    localTime: now.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone,
    }),
    localDate: now.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone,
    }),
    isoNow: now.toISOString(),
  };
}

