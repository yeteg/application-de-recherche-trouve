import { claudeAssistant } from './ai.ts';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createEngine } from './engine.ts';
import { createFetcher, UpstreamError } from './net.ts';
import { braveProvider } from './providers/brave.ts';
import { tavilyProvider } from './providers/tavily.ts';
import { urlhaus, webRisk } from './providers/reputation.ts';
import { youtubeDirectory } from './providers/youtube.ts';
import { memoryStore, postgresStore } from './store.ts';

const config = loadConfig();
const store = config.databaseUrl ? await postgresStore(config.databaseUrl) : memoryStore();
const reputation = [...(config.webRiskKey ? [webRisk(config.webRiskKey)] : []), ...(config.urlhausKey ? [urlhaus(config.urlhausKey)] : [])];

const provider = config.braveKey ? braveProvider(config.braveKey) : config.tavilyKey ? tavilyProvider(config.tavilyKey) : undefined;
const search = provider
  ? createEngine({
      search: provider,
      videos: config.youtubeKey ? youtubeDirectory(config.youtubeKey) : undefined,
      ai: config.anthropicKey ? claudeAssistant(config.anthropicKey, config.model) : undefined,
      reputation,
      fetchPage: createFetcher(),
      region: config.region,
      onError: (step, err) => console.warn(`[${step}] ${err instanceof UpstreamError ? err.message : err instanceof Error ? `${err.name} ${(err as { status?: number }).status ?? ''}` : 'erreur'}`),
    })
  : undefined;

const status = { webSearch: Boolean(provider), videoConfirm: Boolean(config.youtubeKey), ai: Boolean(config.anthropicKey), reputation: reputation.length > 0, billing: false };
const app = await buildApp({ config, store, status, search });
await app.listen({ port: config.port, host: config.host });
console.log(`Findit écoute sur le port ${config.port}`, status, config.databaseUrl ? 'base PostgreSQL' : 'sans base : compteurs et signalements perdus au redémarrage');

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, async () => {
  await app.close();
  await store.close();
  process.exit(0);
});
