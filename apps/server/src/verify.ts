import { CRITERIA, fold, type Check, type CheckStatus, type Confidence, type CriterionId, type Facts } from '@findit/core';
import { quoteIsReal, type PageText } from './page.ts';

export interface Source {
  url: string;
  text: string;
}
/** Ce que l'IA affirme d'une page. Rien n'est repris sans citation retrouvée dans la page. */
export interface Claim {
  criterion: 'free' | 'no_signup' | 'no_subscription' | 'no_download';
  status: CheckStatus;
  quote: string;
  note: string;
}

const RE = {
  freeStrong: /(?:100 ?% gratuit|(?:totalement|entierement|completement) gratuit|gratuitement|gratuit(?:e|s|es)? et sans|100 ?% free|(?:completely|totally|entirely) free|free forever|for free\b|free and open)/,
  freeWeak: /\b(?:gratuit(?:e|s|es)?|free)\b/,
  notFree: /(?:essais?|livraison|devis|periode|version d'essai|retours?|appel|numero|consultation|demo) gratuit|free (?:trial|shipping|delivery|demo|quote|returns?|consultation)|(?:sugar|royalty|ad|stress|hands|gluten)[- ]free|feel free|\d+ (?:jours?|mois) gratuit|gratuit(?:e|ement)? pendant|pas gratuit|not free/,
  trial: /(?:essai gratuit|essayer gratuitement|essayez gratuitement|free trial|try (?:it )?for free|periode d'essai|\d+[- ](?:jours?|days?) (?:gratuits?|d'essai|free|trial)|gratuit(?:ement)? pendant \d+)/,
  paid: /(?:\d ?€|€ ?\d|\$ ?\d|\/ ?mois|par mois|per month|\/ ?mo\b|version (?:premium|payante|pro)|(?:passer|passez) (?:a |au )?(?:premium|pro)|fonctionnalites? payantes?|upgrade to)/,
  noSignup: /(?:sans (?:aucune )?(?:inscription|compte|creation de compte|creer de compte|enregistrement)|aucune inscription|(?:pas|aucun) besoin de (?:compte|s'inscrire|vous inscrire|creer)|inscription non (?:requise|obligatoire)|no (?:sign[- ]?up|registration|account)(?: (?:needed|required|necessary))?|without (?:an account|sign(?:ing)?[- ]?up|registration|registering))/,
  signup: /(?:(?:compte|inscription) (?:est )?(?:obligatoire|requise?|necessaire)|(?:creez|creer) (?:un|votre) compte (?:gratuit )?pour|inscrivez-vous pour|(?:vous devez|il faut) (?:vous inscrire|s'inscrire|creer un compte|avoir un compte)|account (?:is )?required|(?:sign up|register|create an account) to )/,
  noSub: /(?:sans (?:aucun )?(?:abonnement|engagement)|aucun abonnement|no subscription)/,
  sub: /(?:abonnement (?:est )?(?:obligatoire|requis|necessaire)|(?:reserve|accessible)s? (?:aux|uniquement aux) abonnes|subscription (?:is )?required)/,
  noDownload: /(?:sans (?:rien )?(?:telecharg|install)|aucun(?:e)? (?:telechargement|installation|logiciel a installer)|rien a (?:installer|telecharger)|(?:directement )?(?:dans|depuis) (?:votre|le|ton) navigateur|no (?:download|install)|in your browser)/,
  download: /(?:telechargez (?:le logiciel|l'application|l'appli) pour|telechargement (?:obligatoire|requis|necessaire)|download (?:is )?required|you (?:must|need to) (?:download|install))/,
};

interface Found {
  quote: string;
  url: string;
}
function find(sources: Source[], re: RegExp, except?: RegExp): Found | undefined {
  for (const s of sources) {
    for (const line of s.text.split('\n')) {
      const f = fold(line);
      const m = re.exec(f);
      if (!m || (except && except.test(f))) continue;
      if (line.length <= 180) return { quote: line, url: s.url };
      const from = Math.max(0, line.lastIndexOf(' ', Math.max(0, m.index - 60)) + 1);
      const end = line.indexOf(' ', m.index + m[0].length + 60);
      return { quote: line.slice(from, end < 0 ? undefined : end), url: s.url };
    }
  }
  return undefined;
}
const check = (criterion: CriterionId, status: CheckStatus, confidence: Confidence, note: string, evidence?: Found): Check => ({ criterion, status, confidence, note, ...(evidence && { evidence }) });

/** Vérification par règles : sert seule si l'IA n'est pas disponible, et de garde-fou sinon. */
export function checkByRules(sources: Source[]): { checks: Record<Claim['criterion'], Check>; trialOnly: CheckStatus; paidFeatures: CheckStatus } {
  const strong = find(sources, RE.freeStrong, RE.notFree);
  const weak = strong ?? find(sources, RE.freeWeak, RE.notFree);
  const trial = find(sources, RE.trial);
  const paid = find(sources, RE.paid);

  let free: Check;
  if (strong && !paid && !trial) free = check('free', 'yes', 'medium', 'Le site s\'annonce gratuit, et aucun prix n\'a été trouvé sur les pages lues.', strong);
  else if (weak && (paid || trial)) free = check('free', 'partial', 'medium', 'Une partie est gratuite, mais le site propose aussi des offres payantes.', paid ?? trial);
  else if (weak) free = check('free', 'partial', 'low', 'Le mot « gratuit » apparaît, sans préciser ce qui l\'est.', weak);
  else if (trial) free = check('free', 'no', 'medium', 'Le site propose un essai gratuit, pas un service gratuit.', trial);
  else free = check('free', 'unknown', 'none', paid ? 'Le site affiche des prix. Aucune version gratuite trouvée sur les pages lues.' : 'Aucune information trouvée sur les pages lues.', paid);

  const pair = (criterion: Claim['criterion'], yes: RegExp, no: RegExp, yesNote: string, noNote: string): Check => {
    const y = find(sources, yes);
    const n = find(sources, no);
    if (y && n) return check(criterion, 'partial', 'low', 'Le site donne des informations contradictoires.', n);
    if (y) return check(criterion, 'yes', 'medium', yesNote, y);
    if (n) return check(criterion, 'no', 'medium', noNote, n);
    return check(criterion, 'unknown', 'none', 'Aucune information trouvée sur les pages lues.');
  };
  return {
    checks: {
      free,
      no_signup: pair('no_signup', RE.noSignup, RE.signup, 'Le site annonce une utilisation sans inscription.', 'Le site demande de créer un compte.'),
      no_subscription: pair('no_subscription', RE.noSub, RE.sub, 'Le site annonce une utilisation sans abonnement.', 'Le site demande un abonnement.'),
      no_download: pair('no_download', RE.noDownload, RE.download, 'Le site annonce une utilisation sans téléchargement.', 'Le site demande un téléchargement.'),
    },
    trialOnly: trial ? (weak ? 'partial' : 'yes') : 'unknown',
    paidFeatures: paid ? 'yes' : 'unknown',
  };
}

function checkFrench(page?: PageText): Check {
  if (page?.language === 'fr') return check('french', 'yes', 'high', 'La page lue est en français.');
  if (page?.hasFrenchVersion) return check('french', 'partial', 'medium', 'La page lue n\'est pas en français, mais le site déclare une version française.');
  if (page?.language === 'other') return check('french', 'no', 'medium', 'La page lue n\'est pas en français et aucune version française n\'est déclarée.');
  return check('french', 'unknown', 'none', 'Langue non déterminée.');
}

export interface VerifyInput {
  /** Pages réellement lues. Vide si le site n'a pas pu être ouvert. */
  pages: PageText[];
  /** Extrait fourni par le moteur de recherche, utilisé seulement à défaut de page. */
  snippet: Source;
  claims?: Claim[];
  reachable: CheckStatus;
  region?: string;
}
export function verify({ pages, snippet, claims, reachable, region }: VerifyInput): { checks: Check[]; facts: Facts } {
  const read = pages.length > 0;
  const sources: Source[] = read ? pages : [snippet];
  const rules = checkByRules(sources);

  const checks = CRITERIA.map((id): Check => {
    if (id === 'french') return checkFrench(pages[0]);
    const base = rules.checks[id];
    if (!read) {
      // Un extrait de moteur de recherche ne prouve rien : il ne peut donner qu'un indice.
      return base.status === 'unknown' ? { ...base, note: 'Le site n\'a pas pu être lu.' } : { ...base, status: 'partial', confidence: 'low', note: 'Indice trouvé dans l\'extrait du moteur de recherche. Le site n\'a pas pu être lu.' };
    }
    const claim = claims?.find((c) => c.criterion === id);
    if (!claim || claim.status === 'unknown') return base;
    const source = sources.find((s) => quoteIsReal(claim.quote, s.text));
    if (!source) return base;
    const evidence = { quote: claim.quote.trim(), url: source.url };
    // L'IA et les règles se contredisent frontalement : on ne tranche pas en faveur du « oui ».
    if (claim.status === 'yes' && base.status === 'no') return check(id, 'partial', 'low', 'Le site donne des informations contradictoires.', base.evidence);
    if (id === 'free' && claim.status === 'yes' && rules.paidFeatures === 'yes') return check(id, 'partial', 'medium', 'Une partie est gratuite, mais le site affiche aussi des prix.', evidence);
    return check(id, claim.status, claim.status === base.status ? 'high' : 'medium', claim.note, evidence);
  });
  return { checks, facts: { trialOnly: read ? rules.trialOnly : 'unknown', paidFeatures: read ? rules.paidFeatures : 'unknown', reachable, reachableFrom: region } };
}
