import { createHash } from 'node:crypto';
import rateLimit from '@fastify/rate-limit';
import { CRITERIA, REPORT_REASONS, type ApiError, type Quota, type ReportReason, type SearchResponse, type ServerStatus } from '@findit/core';
import Fastify, { type FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Config } from './config.ts';
import type { Search } from './engine.ts';
import { UpstreamError } from './net.ts';
import type { Store } from './store.ts';

export interface AppDeps {
  config: Pick<Config, 'freeDaily' | 'premiumDaily' | 'globalDaily' | 'trustProxy'>;
  store: Store;
  status: ServerStatus;
  /** Absent tant qu'aucun moteur de recherche n'est configuré. */
  search?: Search;
  log?: (line: string) => void;
}

const SearchBody = z.object({
  query: z.string().trim().min(2).max(400),
  mode: z.enum(['web', 'video']).optional(),
  criteria: z.array(z.enum(CRITERIA)).max(CRITERIA.length).optional(),
  deep: z.boolean().optional(),
});
const ReportBody = z.object({
  url: z.url({ protocol: /^https?$/ }).max(2000),
  reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]]),
});
const GLOBAL = '*';

class HttpError extends Error {
  constructor(readonly status: number, readonly code: ApiError['error'], message: string) {
    super(message);
  }
}

export async function buildApp({ config, store, status, search, log = console.log }: AppDeps) {
  // Pas de journal des requêtes : les recherches et les adresses IP ne sont jamais écrites.
  const app = Fastify({ logger: false, bodyLimit: 16_384, trustProxy: config.trustProxy ? (_ip: string, hop: number) => hop < config.trustProxy : false });
  await app.register(rateLimit, {
    max: 60, timeWindow: '1 minute',
    errorResponseBuilder: () => new HttpError(429, 'busy', 'Trop de demandes à la suite. Réessayez dans une minute.'),
  });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.code, message: err.message } satisfies ApiError);
    if (err instanceof z.ZodError || (err as { statusCode?: number }).statusCode! < 500) return reply.code(400).send({ error: 'invalid', message: 'Demande invalide.' } satisfies ApiError);
    if (err instanceof UpstreamError) {
      log(`[fournisseur] ${err.message}`);
      return reply.code(502).send({ error: 'upstream', message: `${err.service} ne répond pas pour le moment. Réessayez plus tard.` } satisfies ApiError);
    }
    log(`[erreur] ${err instanceof Error ? err.name : 'inconnue'}`);
    return reply.code(500).send({ error: 'internal', message: 'Une erreur est survenue sur le serveur.' } satisfies ApiError);
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'invalid', message: 'Adresse inconnue.' } satisfies ApiError));

  const deviceOf = (req: FastifyRequest) => {
    const id = req.headers['x-findit-device'];
    if (typeof id !== 'string' || !/^[\w-]{20,64}$/.test(id)) throw new HttpError(400, 'invalid', 'Identifiant d\'installation manquant.');
    return createHash('sha256').update(id).digest('hex');
  };
  const today = () => new Date().toISOString().slice(0, 10);
  const planOf = async (device: string): Promise<Pick<Quota, 'plan' | 'limit'>> =>
    (await store.premiumUntil(device)) ? { plan: 'premium', limit: config.premiumDaily } : { plan: 'free', limit: config.freeDaily };

  app.get('/v1/status', async () => status);
  app.get('/v1/quota', async (req): Promise<Quota> => {
    const device = deviceOf(req);
    return { ...(await planOf(device)), used: await store.used(device, today()) };
  });

  app.post('/v1/search', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req): Promise<SearchResponse> => {
    const device = deviceOf(req);
    const body = SearchBody.parse(req.body);
    if (!search) throw new HttpError(503, 'not_configured', 'Le moteur de recherche n\'est pas encore configuré sur ce serveur.');
    const plan = await planOf(device);
    if (body.deep && plan.plan !== 'premium') throw new HttpError(403, 'premium_required', 'La recherche approfondie fait partie de Findit Premium.');

    const day = today();
    const used = await store.take(device, day, plan.limit);
    if (used === null) throw new HttpError(429, 'quota_exceeded', `Vous avez utilisé vos ${plan.limit} recherches du jour. Le compteur repart à zéro à minuit (UTC).`);
    if ((await store.take(GLOBAL, day, config.globalDaily)) === null) {
      await store.giveBack(device, day);
      throw new HttpError(503, 'busy', 'Findit a atteint sa capacité du jour. Réessayez demain.');
    }
    try {
      const found = await search(body);
      return { ...found, quota: { ...plan, used } };
    } catch (err) {
      // Une recherche ratée n'est pas décomptée à l'utilisateur. Le plafond global, lui, compte les appels déjà payés.
      await store.giveBack(device, day);
      throw err;
    }
  });

  app.post('/v1/reports', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    await store.addReport({ device: deviceOf(req), ...ReportBody.parse(req.body) });
    return reply.code(204).send();
  });
  app.delete('/v1/me', async (req, reply) => {
    await store.forget(deviceOf(req));
    return reply.code(204).send();
  });
  // L'achat n'est pas ouvert : aucun chemin du code ne peut accorder Premium pour l'instant.
  app.post('/v1/billing/google-play', async () => {
    throw new HttpError(501, 'not_configured', 'Les abonnements ne sont pas encore disponibles.');
  });
  return app;
}
