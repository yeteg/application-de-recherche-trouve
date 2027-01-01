import type { Safety, SafetyLevel, SafetySignal } from '@findit/core';
import { parse as parseDomain } from 'tldts';
import { isIP } from 'node:net';
import type { ReputationProvider } from './providers/types.ts';

/** Marques souvent imitées, avec leurs domaines officiels. */
const BRANDS: Record<string, string[]> = {
  paypal: ['paypal.com', 'paypal.me'], amazon: [], google: [], microsoft: [], apple: [], facebook: [], instagram: [], netflix: [], whatsapp: [], youtube: [],
  ameli: ['ameli.fr'], impots: ['impots.gouv.fr'], laposte: ['laposte.fr', 'laposte.net'], chronopost: [], leboncoin: ['leboncoin.fr'], ticketmaster: [], vinted: [], binance: [], boursorama: [], 'credit-agricole': [],
};
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}

/** Nom d'une marque que l'adresse semble imiter. Simple indice : ne suffit pas à conclure à une fraude. */
export function imitatedBrand(hostname: string): string | undefined {
  const d = parseDomain(hostname);
  if (!d.domain || !d.domainWithoutSuffix) return undefined;
  const name = d.domainWithoutSuffix;
  const plain = name.replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's');
  for (const [brand, official] of Object.entries(BRANDS)) {
    if (name === brand || official.includes(d.domain)) continue;
    if (plain === brand) return brand;
    if (brand.length >= 6 && Math.abs(name.length - brand.length) <= 1 && distance(name, brand) === 1) return brand;
    const parts = [...name.split('-'), ...(d.subdomain ?? '').split(/[.-]/)];
    if (parts.includes(brand) && /(?:login|connexion|secure|compte|account|verif|support|update|paiement|facture|remboursement|livraison|colis)/.test(hostname)) return brand;
  }
  return undefined;
}

export interface SafetyInput {
  url: string;
  /** Adresses traversées lors de la visite, si elle a eu lieu. */
  chain?: string[];
}

export async function checkSafety({ url, chain }: SafetyInput, providers: ReputationProvider[], now = new Date()): Promise<Safety> {
  const signals: SafetySignal[] = [];
  const last = new URL(chain?.at(-1) ?? url);
  const first = new URL(url);
  // service.com et service.fr portent le même nom : ce changement-là est courant et sans gravité.
  const site = (u: URL) => parseDomain(u.hostname).domainWithoutSuffix || u.hostname;

  // 1. Réputation de l'adresse de départ et d'arrivée, chez chaque fournisseur configuré.
  const targets = [...new Set([url, last.href])];
  const answers = await Promise.allSettled(providers.map(async (p) => ({ p, threats: (await Promise.all(targets.map((t) => p.check(t)))).flatMap((r) => r.threats) })));
  let answered = 0;
  let threat = false;
  answers.forEach((a, i) => {
    const name = providers[i]!.name;
    if (a.status === 'rejected') signals.push({ id: `rep:${name}`, label: `${name} n'a pas répondu`, state: 'unknown' });
    else if (a.value.threats.length) {
      threat = true;
      answered++;
      signals.push({ id: `rep:${name}`, label: `Signalé par ${name} : ${[...new Set(a.value.threats)].join(', ')}`, state: 'bad' });
    } else {
      answered++;
      signals.push({ id: `rep:${name}`, label: `Aucun signalement chez ${name}`, state: 'ok' });
    }
  });
  if (!providers.length) signals.push({ id: 'rep', label: 'Réputation du domaine non contrôlée', state: 'unknown' });

  // 2. Connexion chiffrée.
  signals.push(last.protocol === 'https:' ? { id: 'https', label: 'Connexion chiffrée (HTTPS)', state: 'ok' } : { id: 'https', label: 'Connexion non chiffrée (HTTP)', state: 'warn' });

  // 3. Redirections.
  if (!chain) signals.push({ id: 'redirect', label: 'Redirections non contrôlées', state: 'unknown' });
  else {
    const sites = new Set(chain.map((u) => site(new URL(u))));
    if (sites.size > 2) signals.push({ id: 'redirect', label: `Passe par ${sites.size} sites différents avant ${last.hostname}`, state: 'warn' });
    else if (site(first) !== site(last)) signals.push({ id: 'redirect', label: `Redirige vers un autre site : ${last.hostname}`, state: 'warn' });
    else signals.push({ id: 'redirect', label: 'Pas de redirection vers un autre site', state: 'ok' });
  }

  // 4. Forme de l'adresse.
  const hosts = [...new Set([first.hostname, last.hostname])];
  const brand = hosts.map(imitatedBrand).find(Boolean);
  if (brand) signals.push({ id: 'lookalike', label: `L'adresse ressemble à celle de « ${brand} » sans être la sienne`, state: 'warn' });
  else if (hosts.some((h) => isIP(h.replace(/^\[|\]$/g, '')))) signals.push({ id: 'lookalike', label: 'Adresse numérique à la place d\'un nom de site', state: 'warn' });
  else if (hosts.some((h) => h.includes('xn--'))) signals.push({ id: 'lookalike', label: 'Adresse contenant des caractères spéciaux pouvant prêter à confusion', state: 'warn' });
  else signals.push({ id: 'lookalike', label: 'Pas d\'imitation de marque repérée', state: 'ok' });

  const level: SafetyLevel = threat ? 'high' : signals.some((s) => s.state === 'warn') ? 'suspicious' : answered ? 'low' : 'unavailable';
  return { level, signals, checkedAt: now.toISOString() };
}
