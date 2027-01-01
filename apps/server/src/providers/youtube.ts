import { z } from 'zod';
import { apiJson } from '../net.ts';
import type { VideoDirectory, VideoHit } from './types.ts';

const Thumb = z.object({ url: z.string() }).optional();
const List = z.object({
  items: z.array(z.object({
    id: z.string(),
    snippet: z.object({
      title: z.string(), description: z.string().default(''), channelTitle: z.string(), publishedAt: z.string(),
      thumbnails: z.object({ medium: Thumb, high: Thumb, default: Thumb }).default({}),
    }),
    contentDetails: z.object({ duration: z.string().optional() }).optional(),
  })).default([]),
});
const Search = z.object({ items: z.array(z.object({ id: z.object({ videoId: z.string().optional() }) })).default([]) });

export function youtubeId(raw: string): string | undefined {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return undefined;
  }
  const host = url.hostname.replace(/^(?:www|m|music)\./, '');
  const id = host === 'youtu.be' ? url.pathname.slice(1) : host === 'youtube.com' ? (url.searchParams.get('v') ?? /^\/(?:shorts|embed|live)\/([^/]+)/.exec(url.pathname)?.[1]) : undefined;
  return id && /^[\w-]{11}$/.test(id) ? id : undefined;
}
export function isoDuration(iso?: string): string | undefined {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? '');
  if (!m) return undefined;
  const [d, h, min, s] = m.slice(1).map((v) => Number(v ?? 0)) as [number, number, number, number];
  const hours = d * 24 + h;
  if (!hours && !min && !s) return undefined;
  const two = (n: number) => String(n).padStart(2, '0');
  return hours ? `${hours}:${two(min)}:${two(s)}` : `${min}:${two(s)}`;
}

export function youtubeDirectory(key: string, base = 'https://www.googleapis.com/youtube/v3'): VideoDirectory {
  const call = (path: string, params: Record<string, string>) => {
    const url = new URL(`${base}/${path}`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    return apiJson('YouTube', url, { headers: { 'x-goog-api-key': key } });
  };
  return {
    async lookup(ids) {
      const found = new Map<string, VideoHit>();
      if (!ids.length) return found;
      const data = List.parse(await call('videos', { part: 'snippet,contentDetails', id: ids.slice(0, 50).join(',') }));
      for (const v of data.items) {
        const t = v.snippet.thumbnails;
        found.set(v.id, {
          title: v.snippet.title, url: `https://www.youtube.com/watch?v=${v.id}`, snippet: v.snippet.description.slice(0, 300),
          channel: v.snippet.channelTitle, publishedAt: v.snippet.publishedAt, duration: isoDuration(v.contentDetails?.duration),
          thumbnailUrl: (t.medium ?? t.high ?? t.default)?.url,
        });
      }
      return found;
    },
    async search(query, count) {
      const data = Search.parse(await call('search', { part: 'id', type: 'video', q: query, maxResults: String(count), regionCode: 'FR', relevanceLanguage: 'fr', safeSearch: 'moderate' }));
      return data.items.flatMap((i) => (i.id.videoId ? [i.id.videoId] : []));
    },
  };
}
