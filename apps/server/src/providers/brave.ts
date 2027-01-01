import { z } from 'zod';
import { apiJson } from '../net.ts';
import { plainText as plain } from '../page.ts';
import type { SearchProvider } from './types.ts';

const Web = z.object({
  web: z.object({
    results: z.array(z.object({
      title: z.string(), url: z.string(), description: z.string().nullish(),
      meta_url: z.object({ favicon: z.string().nullish() }).nullish(),
    })).default([]),
  }).nullish(),
});
const Videos = z.object({
  results: z.array(z.object({
    title: z.string(), url: z.string(), description: z.string().nullish(), page_age: z.string().nullish(),
    thumbnail: z.object({ src: z.string().nullish() }).nullish(),
    video: z.object({ duration: z.string().nullish(), creator: z.string().nullish() }).nullish(),
  })).default([]),
});

export function braveProvider(key: string, base = 'https://api.search.brave.com/res/v1'): SearchProvider {
  const call = (path: string, query: string, count: number) => {
    const url = new URL(`${base}/${path}/search`);
    // Brave refuse au-delà de 400 caractères ou 50 mots.
    url.searchParams.set('q', query.split(' ').slice(0, 45).join(' ').slice(0, 380));
    url.searchParams.set('count', String(count));
    url.searchParams.set('country', 'FR');
    url.searchParams.set('search_lang', 'fr');
    url.searchParams.set('safesearch', 'moderate');
    return apiJson('Brave Search', url, { headers: { accept: 'application/json', 'x-subscription-token': key } });
  };
  return {
    name: 'Brave Search',
    async web(query, count) {
      const data = Web.parse(await call('web', query, count));
      return (data.web?.results ?? []).map((r) => ({
        title: plain(r.title), url: r.url, snippet: plain(r.description), logoUrl: r.meta_url?.favicon ?? undefined,
      }));
    },
    async videos(query, count) {
      const data = Videos.parse(await call('videos', query, count));
      return data.results.map((r) => ({
        title: plain(r.title), url: r.url, snippet: plain(r.description), channel: r.video?.creator ?? undefined,
        thumbnailUrl: r.thumbnail?.src ?? undefined, duration: r.video?.duration ?? undefined, publishedAt: r.page_age ?? undefined,
      }));
    },
  };
}
