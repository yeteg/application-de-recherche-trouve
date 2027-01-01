/** Moteur complet contre de vrais serveurs HTTP locaux qui imitent le format des API. Aucune API réelle n'est appelée. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import type { WebResult } from '@findit/core';
import { buildApp } from '../src/app.ts';
import { claudeAssistant } from '../src/ai.ts';
import { createEngine, type EngineDeps } from '../src/engine.ts';
import { Agent } from 'undici';
import { createFetcher } from '../src/net.ts';
import { braveProvider } from '../src/providers/brave.ts';
import { webRisk } from '../src/providers/reputation.ts';
import { youtubeDirectory } from '../src/providers/youtube.ts';
import { memoryStore, postgresStore, type Store } from '../src/store.ts';

let server: Server;
let base = '';
let aiMode: 'ok' | 'down' = 'ok';
const seen: string[] = [];
const hosts = { bon: 'bon.localhost', essai: 'essai.localhost', muet: 'muet.localhost', mort: 'mort.localhost', piege: 'piege.localhost', interdit: 'interdit.localhost' };
const port = () => (server.address() as AddressInfo).port;
const at = (h: string, path = '/') => `http://${h}:${port()}${path}`;
const html = (b: string) => `<html lang="fr"><title>T</title><body><p>Le service pour créer votre CV avec des modèles dans le navigateur, pour vous et pour les autres</p>${b}</body></html>`;

before(async () => {
  server = createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    const host = (req.headers.host ?? '').split(':')[0]!;
    const url = new URL(req.url!, 'http://x');
    const json = (v: unknown) => res.setHeader('content-type', 'application/json').end(JSON.stringify(v));
    const page = (b: string) => res.setHeader('content-type', 'text/html; charset=utf-8').end(html(b));
    seen.push(host + url.pathname);
    if (url.pathname === '/robots.txt') return res.end(host === hosts.interdit ? 'User-agent: *\nDisallow: /' : '');
    if (host === hosts.bon) return page('<p>100 % gratuit et sans inscription</p>');
    if (host === hosts.essai) return page('<p>Essai gratuit de 7 jours</p><p>12 € par mois</p>');
    if (host === hosts.muet) return page('<p>Des CV élégants</p>');
    if (host === hosts.mort) { res.statusCode = 404; return page('introuvable'); }
    if (host === hosts.piege) return page('<p>100 % gratuit et sans inscription</p>');
    if (url.pathname === '/brave/web/search') {
      if (url.searchParams.get('q')!.includes('panne')) { res.statusCode = 500; return res.end(); }
      if (url.searchParams.get('q')!.includes('introuvable')) return json({ type: 'search' });
      return json({ web: { results: Object.values(hosts).map((h) => ({ title: `Créer un <strong>CV</strong> ${h}`, url: at(h), description: 'CV gratuit' })) } });
    }
    if (url.pathname === '/brave/videos/search') return json({ results: [
      { title: 'Ferrari rouge sur circuit', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', video: { creator: 'X' } },
      { title: 'Vidéo supprimée', url: 'https://www.youtube.com/watch?v=bbbbbbbbbbb' },
      { title: 'Ferrari ailleurs', url: 'https://vimeo.com/123' } ] });
    if (url.pathname === '/yt/videos') return json({ items: [{ id: 'aaaaaaaaaaa', snippet: { title: 'Ferrari rouge : essai sur circuit', channelTitle: 'Chaîne officielle', publishedAt: '2024-01-01T00:00:00Z', thumbnails: { medium: { url: 'https://i.ytimg.com/x.jpg' } } }, contentDetails: { duration: 'PT5M1S' } }] });
    if (url.pathname === '/risk/uris:search') return json(url.searchParams.get('uri')!.includes('piege') ? { threat: { threatTypes: ['SOCIAL_ENGINEERING'] } } : {});
    if (url.pathname === '/v1/messages') {
      if (aiMode === 'down') { res.statusCode = 400; return json({ type: 'error', error: { type: 'invalid_request_error', message: 'x' } }); }
      const ask = JSON.parse(body);
      const schema = JSON.stringify(ask.output_config);
      const data = JSON.parse(ask.messages[0].content.split('\n')[1]);
      let out: unknown = { required: ['free'], optional: [], queries: ['requête IA'] };
      if (schema.includes('serviceType')) out = { items: data.pages.map((p: { index: number; url: string }) => ({ index: p.index, relevance: 80, serviceType: 'Éditeur de CV', description: 'Crée des CV.', claims: [
        { criterion: 'free', status: 'yes', quote: p.url.includes('bon') ? '100 % gratuit' : 'gratuit pour toujours (inventé)', note: 'Annoncé gratuit.' } ] })) };
      else if (schema.includes('relevance')) out = { items: data.videos.map((v: { index: number }) => ({ index: v.index, relevance: 90 - v.index })) };
      return json({ id: 'm', type: 'message', role: 'assistant', model: ask.model, stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: JSON.stringify(out) }] });
    }
    res.statusCode = 404;
    res.end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${port()}`;
});
after(() => { server.closeAllConnections(); server.close(); });

const engine = (extra: Partial<EngineDeps> = {}) => createEngine({
  search: braveProvider('k', `${base}/brave`), videos: youtubeDirectory('k', `${base}/yt`), reputation: [webRisk('k', `${base}/risk`)],
  fetchPage: createFetcher({ allowPrivate: true, dispatcher: new Agent({ connect: { lookup: (_h, o, cb) => (o.all ? (cb as Function)(null, [{ address: '127.0.0.1', family: 4 }]) : cb(null, '127.0.0.1', 4)) } }) }), ...extra,
});
const Q = 'Trouve-moi un site gratuit pour créer un CV sans inscription.';
const by = (rs: unknown[], h: string) => (rs as WebResult[]).find((r) => r.domain === h)!;

test('recherche web sans IA : chaque site reçoit la bonne catégorie', async () => {
  const { results } = await engine()({ query: Q });
  assert.equal(by(results, hosts.bon).category, 'match');
  assert.equal(by(results, hosts.bon).checks.find((c) => c.criterion === 'free')!.evidence!.quote, '100 % gratuit et sans inscription');
  assert.equal(by(results, hosts.essai).category, 'excluded');
  assert.equal(by(results, hosts.muet).category, 'unverified');
  assert.equal(by(results, hosts.mort), undefined, 'lien mort retiré');
  assert.equal(by(results, hosts.piege).safety.level, 'high');
  assert.equal(results.at(-1)!.domain, hosts.piege, 'le site dangereux passe en dernier');
  assert.ok(!seen.includes(`${hosts.interdit}/`), 'robots.txt respecté');
  assert.equal(by(results, hosts.interdit).verifiedAt, undefined);
  assert.equal(by(results, hosts.bon).title, `Créer un CV ${hosts.bon}`);
});

test('recherche web avec IA : ses preuves inventées ne comptent pas', async () => {
  aiMode = 'ok';
  const { results, parsed, warnings } = await engine({ ai: claudeAssistant('k', 'claude-opus-5-6', base) })({ query: Q });
  assert.equal(parsed.queries[0], 'requête IA');
  assert.deepEqual(parsed.required, ['free', 'no_signup']);
  assert.deepEqual(warnings, []);
  assert.equal(by(results, hosts.bon).category, 'match');
  assert.equal(by(results, hosts.bon).checks.find((c) => c.criterion === 'free')!.confidence, 'high');
  assert.equal(by(results, hosts.bon).serviceType, 'Éditeur de CV');
  assert.equal(by(results, hosts.muet).category, 'unverified');
  assert.equal(by(results, hosts.essai).category, 'excluded');
});

test('IA en panne : la recherche continue et le dit', async () => {
  aiMode = 'down';
  const { results, warnings } = await engine({ ai: claudeAssistant('k', 'claude-opus-5-6', base) })({ query: Q });
  assert.equal(by(results, hosts.bon).category, 'match');
  assert.equal(warnings.length, 2);
});

test('vidéos : données officielles, vidéo inexistante retirée', async () => {
  const { results, warnings } = await engine()({ query: 'Je cherche une vidéo YouTube où un homme conduit une Ferrari rouge sur un circuit.' });
  assert.deepEqual(results.map((r) => r.url), ['https://www.youtube.com/watch?v=aaaaaaaaaaa', 'https://vimeo.com/123']);
  const first = results[0]!;
  assert.ok(first.kind === 'video' && first.confirmed && first.channel === 'Chaîne officielle' && first.duration === '5:01');
  assert.ok(results[1]!.kind === 'video' && !results[1]!.confirmed);
  assert.deepEqual(warnings, []);
  const noKey = await engine({ videos: undefined })({ query: 'une vidéo de Ferrari' });
  assert.equal(noKey.warnings.length, 1);
});

const device = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const headers = { 'x-findit-device': device };
const status = { webSearch: true, videoConfirm: true, ai: false, reputation: true, billing: false };
const api = (store: Store, over = {}, search: ReturnType<typeof engine> | undefined = engine()) => buildApp({ config: { freeDaily: 2, premiumDaily: 9, globalDaily: 100, trustProxy: 0, ...over }, store, status, search, log: () => {} });

async function apiScenario(store: Store) {
  const app = await api(store);
  const post = (payload: object, url = '/v1/search') => app.inject({ method: 'POST', url, headers, payload });
  assert.equal((await app.inject({ method: 'POST', url: '/v1/search', payload: { query: Q } })).statusCode, 400);
  assert.equal((await post({ query: 'x' })).statusCode, 400);
  assert.equal((await post({ query: Q, deep: true })).json().error, 'premium_required');

  const broken = await post({ query: 'panne' });
  assert.equal(broken.statusCode, 502);
  assert.ok(!broken.body.includes('localhost'), 'aucune adresse interne dans l\'erreur');
  assert.equal((await app.inject({ url: '/v1/quota', headers })).json().used, 0, 'recherche ratée non décomptée');

  const empty = await post({ query: 'introuvable' });
  assert.deepEqual([empty.statusCode, empty.json().results], [200, []]);
  assert.deepEqual((await post({ query: Q })).json().quota, { plan: 'free', used: 2, limit: 2 });
  assert.equal((await post({ query: Q })).json().error, 'quota_exceeded');

  assert.equal((await post({ url: 'https://a.fr/', reason: 'dead_link' }, '/v1/reports')).statusCode, 204);
  assert.equal((await post({ url: 'javascript:alert(1)', reason: 'dead_link' }, '/v1/reports')).statusCode, 400);
  assert.equal((await app.inject({ method: 'DELETE', url: '/v1/me', headers })).statusCode, 204);
  const buy = await post({ token: 'faux' }, '/v1/billing/google-play');
  assert.equal(buy.statusCode, 501);
  assert.equal((await app.inject({ url: '/v1/quota', headers })).json().plan, 'free');
  await app.close();
}
test('API en mémoire', async () => {
  const store = memoryStore();
  await apiScenario(store);
  assert.equal(store.reports.length, 0);
});
test('API avec PostgreSQL', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const store = await postgresStore(process.env.TEST_DATABASE_URL!);
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await pool.query('truncate usage_daily, reports, subscriptions');
  await apiScenario(store);
  assert.equal((await pool.query('select * from reports')).rowCount, 0);
  await pool.end();
  await store.close();
});
test('plafond global et serveur sans moteur', async () => {
  const capped = await api(memoryStore(), { globalDaily: 1, freeDaily: 5 });
  const go = (a: typeof capped) => a.inject({ method: 'POST', url: '/v1/search', headers, payload: { query: 'introuvable' } });
  assert.equal((await go(capped)).statusCode, 200);
  assert.equal((await go(capped)).json().error, 'busy');
  const bare = await buildApp({ config: { freeDaily: 5, premiumDaily: 9, globalDaily: 9, trustProxy: 0 }, store: memoryStore(), status, log: () => {} });
  assert.equal((await go(bare as typeof capped)).json().error, 'not_configured');
});
