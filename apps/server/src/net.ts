import { lookup as dnsLookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { Agent, fetch as undiciFetch, type Dispatcher } from 'undici';

/** Ce serveur ouvre des adresses venues du Web : il ne doit jamais pouvoir atteindre un réseau privé. */
const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, bits, 'ipv4');

export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return !blocked.check(ip, 'ipv4');
  if (family !== 6) return false;
  const addr = ip.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(addr);
  if (mapped) return isPublicAddress(mapped[1]!);
  // Seules les adresses globales 2000::/3 sont admises, moins les tunnels et la documentation.
  return /^[23][0-9a-f]{3}:/.test(addr) && !/^(?:2002:|2001:0{0,3}:|2001:db8:|2001:0?db8:)/.test(addr);
}

/** Vérifie l'IP au moment même de la connexion, ce qui bloque aussi le « DNS rebinding ». */
const guardedAgent = new Agent({
  connect: {
    timeout: 5000,
    lookup(hostname, options, callback) {
      dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
        if (err) return callback(err, '', 4);
        const list = addresses as unknown as { address: string; family: number }[];
        if (!list.length || list.some((a) => !isPublicAddress(a.address))) {
          return callback(Object.assign(new Error('adresse non publique'), { code: 'EBLOCKED' }), '', 4);
        }
        if (options.all) return (callback as unknown as (e: null, a: typeof list) => void)(null, list);
        callback(null, list[0]!.address, list[0]!.family);
      });
    },
  },
});

export interface Page {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  html: string;
  /** Toutes les adresses traversées, départ et arrivée compris. */
  chain: string[];
}
export class FetchError extends Error {
  constructor(
    readonly reason: 'blocked' | 'network' | 'timeout' | 'robots' | 'redirects' | 'type',
    readonly chain: string[] = [],
  ) {
    super(reason);
  }
}

const UA = 'FinditBot/1.0 (verification de pages a la demande)';
const MAX_BYTES = 1_500_000;

export function assertSafeUrl(raw: string, allowPrivate = false): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchError('blocked');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new FetchError('blocked');
  if (!allowPrivate) {
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (url.port && !['80', '443'].includes(url.port)) throw new FetchError('blocked');
    if (isIP(host) && !isPublicAddress(host)) throw new FetchError('blocked');
  }
  return url;
}

/** `allowPrivate` et `dispatcher` ne servent qu'aux tests. */
export function createFetcher(opts: { allowPrivate?: boolean; dispatcher?: Dispatcher } = {}) {
  const dispatcher: Dispatcher | undefined = opts.allowPrivate ? opts.dispatcher : guardedAgent;
  const robots = new Map<string, { at: number; rules: Promise<string[]> }>();

  async function raw(url: URL, signal: AbortSignal, accept: string) {
    return undiciFetch(url, {
      dispatcher,
      redirect: 'manual',
      signal,
      headers: { 'user-agent': UA, accept, 'accept-language': 'fr-FR,fr;q=0.9,en;q=0.6' },
    });
  }
  async function readLimited(res: Awaited<ReturnType<typeof raw>>) {
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (res.body) {
      for await (const chunk of res.body) {
        chunks.push(chunk as Uint8Array);
        size += (chunk as Uint8Array).length;
        if (size >= MAX_BYTES) break;
      }
    }
    const buf = Buffer.concat(chunks).subarray(0, MAX_BYTES);
    const declared = /charset=["']?([\w-]+)/i.exec(res.headers.get('content-type') ?? '')?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 2048).toString('latin1'))?.[1];
    try {
      return new TextDecoder(declared ?? 'utf-8').decode(buf);
    } catch {
      return buf.toString('utf8');
    }
  }

  function disallowed(origin: string, signal: AbortSignal): Promise<string[]> {
    const known = robots.get(origin);
    if (known && Date.now() - known.at < 3_600_000) return known.rules;
    if (robots.size > 5000) robots.clear();
    const rules = (async () => {
      try {
        const res = await raw(new URL('/robots.txt', origin), signal, 'text/plain');
        return res.ok ? parseRobots(await readLimited(res)) : [];
      } catch {
        return [];
      }
    })();
    robots.set(origin, { at: Date.now(), rules });
    return rules;
  }

  return async function fetchPage(target: string, timeoutMs = 7000): Promise<Page> {
    const signal = AbortSignal.timeout(timeoutMs);
    const chain: string[] = [];
    let url = assertSafeUrl(target, opts.allowPrivate);
    try {
      for (let hop = 0; hop <= 6; hop++) {
        chain.push(url.href);
        const rules = await disallowed(url.origin, signal);
        if (rules.some((r) => (url.pathname + url.search).startsWith(r))) throw new FetchError('robots', chain);
        const res = await raw(url, signal, 'text/html,application/xhtml+xml');
        const location = res.headers.get('location');
        if (res.status >= 300 && res.status < 400 && location) {
          await res.body?.cancel();
          url = assertSafeUrl(new URL(location, url).href, opts.allowPrivate);
          continue;
        }
        const type = res.headers.get('content-type') ?? '';
        if (type && !/html|text\/plain/.test(type)) {
          await res.body?.cancel();
          throw new FetchError('type', chain);
        }
        return { requestedUrl: target, finalUrl: url.href, status: res.status, html: await readLimited(res), chain };
      }
      throw new FetchError('redirects', chain);
    } catch (err) {
      if (err instanceof FetchError) throw err.chain.length ? err : new FetchError(err.reason, chain);
      const cause = (err as { cause?: { code?: string } }).cause;
      if (cause?.code === 'EBLOCKED') throw new FetchError('blocked', chain);
      throw new FetchError(signal.aborted ? 'timeout' : 'network', chain);
    }
  };
}
export type FetchPage = ReturnType<typeof createFetcher>;

/** Règles « Disallow » qui nous concernent. Les motifs à joker sont réduits à leur préfixe fixe, sauf s'il serait trop large. */
export function parseRobots(text: string): string[] {
  const groups: { agents: string[]; rules: string[] }[] = [];
  let open = false;
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(user-agent|disallow)\s*:\s*([^#]*)/i.exec(line);
    if (!m) continue;
    const value = m[2]!.trim();
    if (m[1]!.toLowerCase() === 'user-agent') {
      if (!open) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
    } else {
      open = false;
      if (value && groups.length && !(value.includes('*') && value.indexOf('*') <= 1)) groups.at(-1)!.rules.push(value.split(/[*$]/)[0]!);
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a.startsWith('finditbot')));
  return (mine.length ? mine : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
}

/** Appel JSON vers une API de confiance. L'erreur ne contient jamais l'adresse, qui peut porter une clé. */
export async function apiJson(service: string, url: string | URL, init: RequestInit = {}, timeoutMs = 8000): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new UpstreamError(service, 0);
  }
  if (!res.ok) {
    await res.body?.cancel();
    throw new UpstreamError(service, res.status);
  }
  return res.json();
}
export class UpstreamError extends Error {
  constructor(readonly service: string, readonly status: number) {
    super(`${service}: ${status || 'injoignable'}`);
  }
}
