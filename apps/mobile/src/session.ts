import type { Result, SearchResponse } from '@findit/core';
import { api, type SearchRequest } from './api';
import { getStore } from './store';

/** Résultats de la session, en mémoire seulement : revenir en arrière ne consomme pas une nouvelle recherche. */
const cache = new Map<string, SearchResponse>();
const keyOf = (r: SearchRequest) => JSON.stringify([r.query, r.mode, r.criteria]);

export const cached = (req: SearchRequest) => cache.get(keyOf(req));
export async function runSearch(req: SearchRequest, signal: AbortSignal): Promise<SearchResponse> {
  const res = await api.search(req, signal);
  if (cache.size >= 20) cache.delete(cache.keys().next().value!);
  cache.set(keyOf(req), res);
  return res;
}
export function findResult(id: string): Result | undefined {
  for (const res of [...cache.values()].reverse()) {
    const hit = res.results.find((r) => r.id === id);
    if (hit) return hit;
  }
  return getStore().favorites.find((f) => f.result.id === id)?.result;
}
export const clearSession = () => cache.clear();
