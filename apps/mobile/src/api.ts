import type { ApiError, CriterionId, Mode, ReportReason, SearchResponse, ServerStatus } from '@findit/core';
import { getStore } from './store';

export class ApiFailure extends Error {
  constructor(readonly code: ApiError['error'] | 'no_server' | 'network' | 'timeout', message: string) {
    super(message);
  }
}

const BUILT_IN = process.env.EXPO_PUBLIC_API_URL ?? '';
export function serverUrl(custom = getStore().settings.serverUrl): string {
  return (custom || BUILT_IN).replace(/\/+$/, '');
}
/** Renvoie l'adresse nettoyée, ou null si elle est inutilisable. */
export function normalizeServerUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    const local = __DEV__ && url.protocol === 'http:';
    if (url.protocol !== 'https:' && !local) return null;
    return url.origin;
  } catch {
    return null;
  }
}

async function call<T>(path: string, init: { method?: string; body?: unknown; timeout?: number; base?: string; signal?: AbortSignal } = {}): Promise<T> {
  const base = init.base ?? serverUrl();
  if (!base) throw new ApiFailure('no_server', 'Findit n\'est pas encore relié à son moteur de recherche.');
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, init.timeout ?? 15_000);
  const stop = () => controller.abort();
  init.signal?.addEventListener('abort', stop);
  try {
    const res = await fetch(`${base}${path}`, {
      method: init.method ?? 'GET',
      signal: controller.signal,
      headers: { 'x-findit-device': getStore().deviceId, ...(init.body ? { 'content-type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      const err = data as ApiError | null;
      throw new ApiFailure(err?.error ?? 'internal', err?.message ?? 'Le serveur a renvoyé une réponse inattendue.');
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiFailure) throw err;
    if (timedOut) throw new ApiFailure('timeout', 'La recherche a pris trop de temps. Réessayez.');
    throw new ApiFailure('network', 'Connexion impossible. Vérifiez votre accès à Internet, puis réessayez.');
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', stop);
  }
}

export interface SearchRequest {
  query: string;
  mode?: Mode;
  criteria?: CriterionId[];
}
export const api = {
  status: (base?: string) => call<ServerStatus>('/v1/status', { base, timeout: 60_000 }),
  search: (body: SearchRequest, signal: AbortSignal) => call<SearchResponse>('/v1/search', { method: 'POST', body, timeout: 90_000, signal }),
  report: (url: string, reason: ReportReason) => call<void>('/v1/reports', { method: 'POST', body: { url, reason } }),
  eraseMe: () => call<void>('/v1/me', { method: 'DELETE' }),
};
