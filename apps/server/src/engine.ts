import { createHash } from 'node:crypto';
import { categorize, fold, keywords, parseQuery, sortResults, type CriterionId, type Mode, type ParsedQuery, type Result, type Safety, type VideoResult, type WebResult } from '@findit/core';
import { parse as parseDomain } from 'tldts';
import type { Assistant, ReviewItem } from './ai.ts';
import { FetchError, type FetchPage, type Page } from './net.ts';
import { excerpts, readPage, type PageText } from './page.ts';
import { youtubeId } from './providers/youtube.ts';
import type { ReputationProvider, SearchProvider, VideoDirectory, VideoHit, WebHit } from './providers/types.ts';
import { checkSafety } from './safety.ts';
import { verify } from './verify.ts';

export interface EngineDeps {
  search: SearchProvider;
  videos?: VideoDirectory;
  ai?: Assistant;
  reputation: ReputationProvider[];
  fetchPage: FetchPage;
  region?: string;
  /** Reçoit le nom de l'étape et le type d'erreur, jamais la recherche. */
  onError?: (step: string, err: unknown) => void;
}
export interface SearchInput {
  query: string;
  mode?: Mode;
  /** Présent seulement si l'utilisateur a choisi lui-même ses critères. */
  criteria?: CriterionId[];
  deep?: boolean;
}

const idOf = (url: string) => createHash('sha256').update(url).digest('base64url').slice(0, 16);
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const isHttp = (u: string) => {
  try {
    return /^https?:$/.test(new URL(u).protocol);
  } catch {
    return false;
  }
};

function overlap(subject: string, text: string): number {
  const words = [...new Set(keywords(subject).map((w) => fold(w).replace(/(?:es|s|e)$/, '')))].filter((w) => w.length > 2);
  if (!words.length) return 50;
  const hay = fold(text);
  return (100 * words.filter((w) => hay.includes(w)).length) / words.length;
}

/** Fusionne plusieurs listes : un résultat bien placé dans plusieurs recherches remonte. */
export function merge<T extends { url: string }>(lists: T[][], keyOf: (hit: T) => string): { hit: T; score: number }[] {
  const byKey = new Map<string, { hit: T; score: number }>();
  lists.forEach((list) => {
    const seen = new Set<string>();
    list.forEach((hit, rank) => {
      if (!isHttp(hit.url)) return;
      const key = keyOf(hit);
      if (seen.has(key)) return;
      seen.add(key);
      const points = 1 / (10 + rank);
      const known = byKey.get(key);
      if (known) known.score += points;
      else byKey.set(key, { hit, score: points });
    });
  });
  return [...byKey.values()].sort((a, b) => b.score - a.score);
}

export function createEngine(deps: EngineDeps) {
  const fail = (step: string) => (err: unknown) => {
    deps.onError?.(step, err);
    return undefined;
  };

  async function understand(input: SearchInput, warnings: string[]): Promise<ParsedQuery> {
    const parsed = parseQuery(input.query, { mode: input.mode, criteria: input.criteria });
    if (!deps.ai) return parsed;
    const smart = await deps.ai.understand(parsed.raw, parsed.mode).catch(fail('compréhension'));
    if (!smart) {
      warnings.push('L\'analyse avancée n\'a pas répondu : la recherche utilise des règles simples.');
      return parsed;
    }
    const required = input.criteria ?? [...new Set([...parsed.required, ...smart.required.filter((c) => !parsed.optional.includes(c))])];
    const ordered = parseQuery(input.query, { mode: parsed.mode, criteria: required });
    const queries = [...new Set([...smart.queries.map((q) => q.trim()).filter(Boolean), ...ordered.queries])].slice(0, 3);
    return { ...ordered, queries, optional: [...new Set([...ordered.optional, ...smart.optional])].filter((c) => !required.includes(c)) };
  }

  /** Lance toutes les requêtes ; une seule qui répond suffit pour continuer. */
  async function runAll<T>(queries: string[], run: (q: string) => Promise<T[]>): Promise<T[][]> {
    const settled = await Promise.allSettled(queries.map(run));
    const ok = settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []));
    if (!ok.length) throw (settled[0] as PromiseRejectedResult).reason;
    return ok;
  }

  async function searchWeb(parsed: ParsedQuery, deep: boolean, warnings: string[]): Promise<Result[]> {
    const lists = await runAll(parsed.queries, (q) => deps.search.web(q, deep ? 20 : 12));
    const siteKey = (h: WebHit) => parseDomain(h.url).domain ?? new URL(h.url).hostname;
    const hits = merge(lists, siteKey).slice(0, deep ? 16 : 8);

    const visited = await Promise.all(hits.map(async ({ hit, score }) => {
      let page: Page | undefined;
      let chain: string[] | undefined;
      const pages: PageText[] = [];
      try {
        page = await deps.fetchPage(hit.url);
        chain = page.chain;
        if (page.status < 400) {
          const main = readPage(page);
          if (main.text.length > 80) {
            pages.push(main);
            if (main.pricingUrl) {
              const pricing = await deps.fetchPage(main.pricingUrl, 4000).catch(() => undefined);
              if (pricing && pricing.status < 400) pages.push(readPage(pricing));
            }
          }
        }
      } catch (err) {
        if (err instanceof FetchError) chain = err.chain.length > 1 ? err.chain : undefined;
      }
      const safety = await checkSafety({ url: hit.url, chain }, deps.reputation);
      return { hit, score, page, pages, safety };
    }));

    // Une page introuvable est un lien mort : elle n'est pas proposée.
    const alive = visited.filter((v) => v.page?.status !== 404 && v.page?.status !== 410);

    let reviews: ReviewItem[] | undefined;
    const readable = alive.flatMap((v, index) => (v.pages.length && v.safety.level !== 'high' ? [{ index, url: v.pages[0]!.url, title: v.pages[0]!.title, text: v.pages.map((p, i) => excerpts(p.text, i ? 1200 : 2600)).join('\n') }] : []));
    if (deps.ai && readable.length) {
      reviews = await deps.ai.review(parsed.raw, readable).catch(fail('vérification'));
      if (!reviews) warnings.push('L\'analyse avancée n\'a pas répondu : les critères sont vérifiés par des règles simples.');
    }

    const now = new Date().toISOString();
    const best = alive[0]?.score || 1;
    const ranked = alive.map((v, index) => {
      const review = reviews?.find((r) => r.index === index);
      const text = `${v.hit.title} ${v.hit.snippet}`;
      const { checks, facts } = verify({
        pages: v.pages,
        snippet: { url: v.hit.url, text },
        claims: review?.claims,
        reachable: v.page ? (v.page.status < 400 ? 'yes' : 'unknown') : 'unknown',
        region: deps.region,
      });
      const shown = new Set([...parsed.required, ...parsed.optional]);
      const result: WebResult = {
        kind: 'web',
        id: idOf(v.hit.url),
        title: v.hit.title || v.pages[0]?.title || new URL(v.hit.url).hostname,
        description: review?.description || v.pages[0]?.description || v.hit.snippet,
        url: v.hit.url,
        domain: new URL(v.hit.url).hostname.replace(/^www\./, ''),
        logoUrl: v.hit.logoUrl,
        serviceType: review?.serviceType || undefined,
        category: categorize(parsed.required, checks),
        // Gratuité et inscription sont toujours indiquées, demandées ou non.
        checks: checks.filter((c) => shown.has(c.criterion) || c.criterion === 'free' || c.criterion === 'no_signup'),
        facts,
        safety: v.safety,
        verifiedAt: v.pages.length ? now : undefined,
      };
      const relevance = review ? clamp(review.relevance) : 0.6 * overlap(parsed.subject, `${text} ${v.pages[0]?.title ?? ''}`) + 40 * (v.score / best);
      return { result, relevance, reviewed: Boolean(review) };
    });
    return sortResults(ranked.filter((r) => !r.reviewed || r.relevance >= 20));
  }

  async function searchVideos(parsed: ParsedQuery, deep: boolean, warnings: string[]): Promise<Result[]> {
    const [lists, direct] = await Promise.all([
      runAll(parsed.queries, (q) => deps.search.videos(q, deep ? 30 : 15)),
      // La recherche YouTube officielle a un quota très faible : réservée au mode approfondi.
      deep && deps.videos ? deps.videos.search(parsed.queries[0]!, 15).catch(fail('recherche YouTube')) : undefined,
    ]);
    if (direct) lists.push(direct.map((id) => ({ title: '', url: `https://www.youtube.com/watch?v=${id}`, snippet: '' })));
    let hits = merge(lists, (h) => youtubeId(h.url) ?? h.url.replace(/[#?].*$/, '')).slice(0, deep ? 40 : 20);

    let confirmed: Map<string, VideoHit> | undefined;
    if (deps.videos) {
      confirmed = await deps.videos.lookup(hits.flatMap((h) => youtubeId(h.hit.url) ?? [])).catch(fail('vérification YouTube'));
      // YouTube a répondu et ne connaît pas l'identifiant : vidéo supprimée, privée ou fausse.
      if (confirmed) hits = hits.filter((h) => !youtubeId(h.hit.url) || confirmed!.has(youtubeId(h.hit.url)!));
    }
    if (!confirmed) warnings.push('L\'existence des vidéos n\'a pas pu être confirmée auprès de YouTube.');
    const merged = hits.map((h) => {
      const official = confirmed?.get(youtubeId(h.hit.url) ?? '');
      return { hit: official ?? h.hit, confirmed: Boolean(official), score: h.score };
    }).filter((h) => h.hit.title);

    const ranks = deps.ai && merged.length
      ? await deps.ai.rankVideos(parsed.raw, merged.map((m, index) => ({ index, title: m.hit.title, channel: m.hit.channel, description: m.hit.snippet.slice(0, 200) }))).catch(fail('classement des vidéos'))
      : undefined;
    const best = merged[0]?.score || 1;
    const scored = merged
      .map((m, index) => {
        const ai = ranks?.find((r) => r.index === index)?.relevance;
        return { ...m, ai, relevance: ai !== undefined ? clamp(ai) : 0.7 * overlap(parsed.queries.at(-1)!, `${m.hit.title} ${m.hit.snippet} ${m.hit.channel ?? ''}`) + 30 * (m.score / best) };
      })
      .filter((m) => m.ai === undefined || m.ai >= 10)
      .sort((a, b) => b.relevance - a.relevance)
      .slice(0, deep ? 20 : 10);

    const now = new Date().toISOString();
    const results = await Promise.all(scored.map(async (m) => {
      const safety: Safety = await checkSafety({ url: m.hit.url }, deps.reputation);
      const result: VideoResult = {
        kind: 'video', id: idOf(m.hit.url), title: m.hit.title, description: m.hit.snippet, url: m.hit.url,
        domain: new URL(m.hit.url).hostname.replace(/^www\./, ''), channel: m.hit.channel, thumbnailUrl: m.hit.thumbnailUrl,
        publishedAt: m.hit.publishedAt, duration: m.hit.duration, confirmed: m.confirmed, safety, verifiedAt: m.confirmed ? now : undefined,
      };
      return { result, relevance: m.relevance };
    }));
    return sortResults(results);
  }

  return async function search(input: SearchInput): Promise<{ parsed: ParsedQuery; results: Result[]; warnings: string[] }> {
    const warnings: string[] = [];
    const parsed = await understand(input, warnings);
    const results = await (parsed.mode === 'video' ? searchVideos : searchWeb)(parsed, Boolean(input.deep), warnings);
    return { parsed, results, warnings };
  };
}
export type Search = ReturnType<typeof createEngine>;
