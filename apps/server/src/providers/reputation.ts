import { z } from 'zod';
import { apiJson } from '../net.ts';
import type { ReputationProvider } from './types.ts';

const LABEL: Record<string, string> = { SOCIAL_ENGINEERING: 'hameçonnage', SOCIAL_ENGINEERING_EXTENDED_COVERAGE: 'hameçonnage', MALWARE: 'logiciel malveillant', UNWANTED_SOFTWARE: 'logiciel indésirable' };
const Risk = z.object({ threat: z.object({ threatTypes: z.array(z.string()) }).optional() });

export function webRisk(key: string, base = 'https://webrisk.googleapis.com/v1'): ReputationProvider {
  return {
    name: 'Google Web Risk',
    async check(target) {
      const url = new URL(`${base}/uris:search`);
      for (const t of ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE']) url.searchParams.append('threatTypes', t);
      url.searchParams.set('uri', target);
      const data = Risk.parse(await apiJson('Web Risk', url, { headers: { 'x-goog-api-key': key } }, 4000));
      return { threats: [...new Set((data.threat?.threatTypes ?? []).map((t) => LABEL[t] ?? t))] };
    },
  };
}

const Haus = z.object({ query_status: z.string(), urls: z.array(z.object({ url_status: z.string().optional() })).optional() });
/** Interroge par nom d'hôte. Usage commercial soumis à un accord avec abuse.ch / Spamhaus. */
export function urlhaus(key: string, base = 'https://urlhaus-api.abuse.ch/v1'): ReputationProvider {
  return {
    name: 'URLhaus',
    async check(target) {
      const data = Haus.parse(await apiJson('URLhaus', `${base}/host/`, { method: 'POST', headers: { 'auth-key': key }, body: new URLSearchParams({ host: new URL(target).hostname }) }, 4000));
      if (!['ok', 'no_results'].includes(data.query_status)) throw new Error('URLhaus: réponse inattendue');
      return { threats: data.urls?.some((u) => u.url_status === 'online') ? ['logiciel malveillant'] : [] };
    },
  };
}
