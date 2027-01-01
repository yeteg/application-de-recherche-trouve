import type { Category, Check, CriterionId, Result } from './types.ts';

/** Un seul critère obligatoire contredit suffit à écarter le résultat. Une absence de preuve n'est jamais un « oui ». */
export function categorize(required: CriterionId[], checks: Check[]): Category {
  if (!required.length) return 'none';
  const status = required.map((c) => checks.find((k) => k.criterion === c)?.status ?? 'unknown');
  if (status.includes('no')) return 'excluded';
  if (status.every((s) => s === 'yes')) return 'match';
  if (status.every((s) => s === 'unknown')) return 'unverified';
  return 'partial';
}

const CATEGORY_ORDER: Record<Category, number> = { match: 0, none: 0, partial: 1, unverified: 2, excluded: 3 };

/** Trie par catégorie, puis par pertinence. Un site à risque élevé passe toujours après les autres. */
export function sortResults<T extends Result>(items: { result: T; relevance: number }[]): T[] {
  const key = (r: Result) => (r.safety.level === 'high' ? 10 : 0) + (r.kind === 'web' ? CATEGORY_ORDER[r.category] : r.confirmed ? 0 : 1);
  return [...items].sort((a, b) => key(a.result) - key(b.result) || b.relevance - a.relevance).map((i) => i.result);
}

/** Recherches à ouvrir dans le navigateur quand aucun serveur Findit n'est disponible. */
export function externalSearchLinks(mode: 'web' | 'video', query: string): { label: string; url: string }[] {
  const q = encodeURIComponent(query);
  const web = [
    { label: 'Google', url: `https://www.google.com/search?q=${q}&hl=fr` },
    { label: 'Brave Search', url: `https://search.brave.com/search?q=${q}` },
    { label: 'DuckDuckGo', url: `https://duckduckgo.com/?q=${q}&kl=fr-fr` },
  ];
  const video = [
    { label: 'YouTube', url: `https://www.youtube.com/results?search_query=${q}` },
    { label: 'Google Vidéos', url: `https://www.google.com/search?q=${q}&tbm=vid&hl=fr` },
  ];
  return mode === 'video' ? video : web;
}

/** DuckDuckGo mène droit au premier résultat quand la recherche commence par « \\ ». Le site d'arrivée n'est pas vérifié. */
export const firstResultLink = (query: string): string => `https://duckduckgo.com/?q=${encodeURIComponent(`\\${query}`)}&kl=fr-fr`;
