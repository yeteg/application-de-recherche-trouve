import type { ReportReason } from '@findit/core';
import pg from 'pg';

export interface Report {
  device: string;
  url: string;
  reason: ReportReason;
}
/** Ne contient jamais le texte des recherches. `device` est une empreinte, pas l'identifiant d'origine. */
export interface Store {
  /** Compte une recherche si la limite n'est pas atteinte. Renvoie le nouveau total, ou null si elle l'est. */
  take(key: string, day: string, limit: number): Promise<number | null>;
  giveBack(key: string, day: string): Promise<void>;
  used(key: string, day: string): Promise<number>;
  /** Échéance de l'abonnement vérifié auprès de Google Play, s'il y en a un. */
  premiumUntil(device: string): Promise<Date | null>;
  addReport(report: Report): Promise<void>;
  forget(device: string): Promise<void>;
  close(): Promise<void>;
}

/** Pour le développement : tout est perdu au redémarrage. */
export function memoryStore(): Store & { reports: Report[] } {
  const usage = new Map<string, number>();
  let reports: Report[] = [];
  const id = (k: string, d: string) => `${d}|${k}`;
  return {
    get reports() { return reports; },
    async take(key, day, limit) {
      for (const k of usage.keys()) if (!k.startsWith(day)) usage.delete(k);
      const n = usage.get(id(key, day)) ?? 0;
      if (n >= limit) return null;
      usage.set(id(key, day), n + 1);
      return n + 1;
    },
    async giveBack(key, day) { usage.set(id(key, day), Math.max(0, (usage.get(id(key, day)) ?? 0) - 1)); },
    async used(key, day) { return usage.get(id(key, day)) ?? 0; },
    async premiumUntil() { return null; },
    async addReport(r) { reports.push(r); },
    async forget(device) { reports = reports.filter((r) => r.device !== device); },
    async close() {},
  };
}

export async function postgresStore(url: string): Promise<Store> {
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  pool.on('error', () => { /* une connexion inactive coupée est remplacée par le pool */ });
  await pool.query(`
    create table if not exists usage_daily (device text not null, day date not null, count int not null, primary key (device, day));
    create table if not exists reports (id bigint generated always as identity primary key, created_at timestamptz not null default now(), device text not null, url text not null, reason text not null);
    create index if not exists reports_device on reports (device);
    create table if not exists subscriptions (device text primary key, purchase_token_hash text not null unique, expires_at timestamptz not null, verified_at timestamptz not null);
  `);
  return {
    async take(key, day, limit) {
      await pool.query(`delete from usage_daily where day < $1::date - 1`, [day]);
      const r = await pool.query<{ count: number }>(
        `insert into usage_daily as u (device, day, count) values ($1, $2, 1)
         on conflict (device, day) do update set count = u.count + 1 where u.count < $3 returning count`, [key, day, limit]);
      return r.rows[0]?.count ?? null;
    },
    async giveBack(key, day) { await pool.query(`update usage_daily set count = greatest(count - 1, 0) where device = $1 and day = $2`, [key, day]); },
    async used(key, day) { return (await pool.query<{ count: number }>(`select count from usage_daily where device = $1 and day = $2`, [key, day])).rows[0]?.count ?? 0; },
    async premiumUntil(device) { return (await pool.query<{ expires_at: Date }>(`select expires_at from subscriptions where device = $1 and expires_at > now()`, [device])).rows[0]?.expires_at ?? null; },
    async addReport(r) { await pool.query(`insert into reports (device, url, reason) values ($1, $2, $3)`, [r.device, r.url, r.reason]); },
    async forget(device) { await pool.query(`delete from reports where device = $1`, [device]); },
    async close() { await pool.end(); },
  };
}
