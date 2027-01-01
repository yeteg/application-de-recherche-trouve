const str = (name: string) => process.env[name]?.trim() || undefined;
const num = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function loadConfig() {
  return {
    port: num('PORT', 8787),
    host: str('HOST') ?? '0.0.0.0',
    databaseUrl: str('DATABASE_URL'),
    braveKey: str('BRAVE_API_KEY'),
    tavilyKey: str('TAVILY_API_KEY'),
    youtubeKey: str('YOUTUBE_API_KEY'),
    webRiskKey: str('WEB_RISK_API_KEY'),
    urlhausKey: str('URLHAUS_AUTH_KEY'),
    anthropicKey: str('ANTHROPIC_API_KEY'),
    model: str('FINDIT_MODEL') ?? 'claude-opus-5-6',
    /** Pays où tourne ce serveur, tel qu'affiché à l'utilisateur (ex. « France »). */
    region: str('SERVER_COUNTRY'),
    /** Nombre de proxys de confiance devant le serveur (1 chez la plupart des hébergeurs). */
    trustProxy: Number(process.env.TRUST_PROXY_HOPS ?? 0) || 0,
    freeDaily: num('FREE_DAILY_SEARCHES', 15),
    premiumDaily: num('PREMIUM_DAILY_SEARCHES', 150),
    /** Plafond tous utilisateurs confondus : protège la facture des API. */
    globalDaily: num('GLOBAL_DAILY_SEARCHES', 200),
  };
}
export type Config = ReturnType<typeof loadConfig>;
