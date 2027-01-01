import { z } from 'zod';
import { apiJson } from '../net.ts';
import { plainText as plain } from '../page.ts';
import type { SearchProvider } from './types.ts';

const Answer = z.object({
  results: z.array(z.object({
    title: z.string().nullish(), url: z.string(), content: z.string().nullish(), favicon: z.string().nullish(), published_date: z.string().nullish(),
  })).default([]),
});
const VIDEO_SITES = ['youtube.com', 'dailymotion.com', 'vimeo.com'];

/** Une recherche « basic » coûte un crédit. Les dates sont celles de la page trouvée, pas forcément de la vidéo : on ne les affiche pas. */
export function tavilyProvider(key: string, base = 'https://api.tavily.com'): SearchProvider {
  const call = async (query: string, count: number, extra: object) => Answer.parse(await apiJson('Tavily', `${base}/search`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ query: query.slice(0, 380), search_depth: 'basic', topic: 'general', max_results: Math.min(count, 20), country: 'france', include_favicon: true, ...extra }),
  }, 15_000)).results;
  return {
    name: 'Tavily',
    async web(query, count) {
      return (await call(query, count, {})).map((r) => ({
        title: plain(r.title ?? '') || r.url, url: r.url, snippet: plain(r.content ?? '').slice(0, 500),
        logoUrl: r.favicon?.startsWith('https://') ? r.favicon : undefined,
      }));
    },
    async videos(query, count) {
      return (await call(query, count, { include_domains: VIDEO_SITES })).map((r) => ({
        title: plain(r.title ?? '') || r.url, url: r.url, snippet: plain(r.content ?? '').slice(0, 500),
      }));
    },
  };
}
