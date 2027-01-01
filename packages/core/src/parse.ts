import { CRITERIA, type CriterionId, type Mode, type ParsedQuery } from './types.ts';

/** Minuscule, sans accents, apostrophes droites. Conserve la longueur du texte d'origine. */
export function fold(text: string): string {
  return Array.from(text.normalize('NFC'))
    .map((c) => {
      const base = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      return base.length === c.length ? base : c;
    })
    .join('')
    .replace(/[’ʼ`]/g, "'");
}

const PATTERNS: Record<CriterionId, RegExp[]> = {
  free: [
    /\b(?:100 ?% |totalement |entierement |completement )?gratuit(?:e|s|es|ement)?\b/g,
    /\bsans (?:rien )?(?:payer|debourser)\b/g,
    /\bfree\b/g,
  ],
  no_signup: [
    /\bsans (?:aucune |devoir |avoir a |avoir besoin de )?(?:inscription|compte|enregistrement|m'inscrire|s'inscrire|(?:me |se )?creer (?:de |un )?compte|creation de compte|creer de compte|email|e-mail|connexion)\b/g,
  ],
  no_subscription: [/\bsans (?:aucun )?(?:abonnement|engagement|m'abonner|s'abonner)\b/g],
  french: [/\b(?:en|version) francaise?\b/g, /\bfrancophones?\b/g],
  no_download: [
    /\bsans (?:rien )?(?:telechargement|telecharger|installation|installer)(?: (?:de |d'|un |une )?(?:logiciel|application|appli))?\b/g,
  ],
};
const OPTIONAL_MARK = /(?:si possible|de preference|idealement|si c'est possible|ce serait bien|eventuellement)/;
const NEGATED = /(?:pas (?:forcement|obligatoirement|necessairement|besoin que ce soit)|meme (?:si )?(?:pas|non))\s*$/;

interface Hit {
  id: CriterionId;
  start: number;
  end: number;
  optional: boolean;
  ignored: boolean;
}

function findCriteria(folded: string): Hit[] {
  const hits: Hit[] = [];
  for (const id of CRITERIA) {
    for (const re of PATTERNS[id]) {
      for (const m of folded.matchAll(re)) {
        const start = m.index;
        const end = start + m[0].length;
        if (hits.some((h) => start < h.end && end > h.start)) continue;
        // « si possible » ne porte que sur la proposition qui contient le critère.
        const before = folded.slice(0, start);
        const after = folded.slice(end);
        const clauseBefore = before.slice(Math.max(...[',', '.', ';', ' et '].map((s) => before.lastIndexOf(s))) + 1);
        const clauseAfter = after.split(/[,.;]| et /)[0] ?? '';
        hits.push({
          id,
          start,
          end,
          optional: OPTIONAL_MARK.test(clauseBefore) || OPTIONAL_MARK.test(clauseAfter),
          ignored: NEGATED.test(before) || (id === 'free' && /^ ou (?:payant|non)/.test(after)),
        });
      }
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}

const LEAD =
  /^\s*(?:(?:bonjour|salut|hello|stp|svp|s'il (?:te|vous) plait)[ ,!]*)*(?:(?:peux[- ]tu|pouvez[- ]vous|est[- ]ce que tu peux) )?(?:(?:me )?(?:re)?trouve(?:r|s|z)?(?:[- ]moi)?|(?:je |j')?(?:re)?cherche(?: a (?:re)?trouver| a)?|(?:je (?:voudrais|veux)|j'aimerais|j'ai besoin d(?:e |'))(?: (?:re)?trouver)?|aide[- ]moi a (?:re)?trouver|il me faut)\s*/;
const ARTICLE = /^(?:une?|des|de|du|le|la|les|l'|d')\s*/;
const VIDEO_WORD = /\b(?:videos?|youtube|clips?|vlogs?|courts?-metrages?)\b/;

/** « une vidéo où… » est une recherche de vidéo ; « un outil pour monter une vidéo » n'en est pas une. */
export function detectMode(text: string): Mode {
  const body = fold(text).replace(LEAD, '').replace(ARTICLE, '');
  const m = VIDEO_WORD.exec(body);
  if (!m) return 'web';
  const before = body.slice(0, m.index);
  if (/\b(?:pour|afin|site|outil|logiciel|appli|application|convertir|telecharger|monter|modifier|editer)\b/.test(before)) return 'web';
  const after = body.slice(m.index + m[0].length);
  if (/^ *(?:en ligne )?(?:converter|editor|editeur)/.test(after)) return 'web';
  return before.split(/\s+/).filter(Boolean).length <= 5 ? 'video' : 'web';
}

const STOP = new Set(
  "a au aux avec ce ces cet cette dans de des du elle elles en est et etait il ils j je l la laquelle le lequel les lesquels leur lui ma mais me mes moi mon ne nous on ou par pas pour qu que qui sa se ses son sur ta te tes ton tu un une vous y c d n s ai as avait avoir etre fait faire dont quand comme plus tres".split(' '),
);
const VAGUE = new Set('homme femme mec type gars fille garcon personne quelqu quelqu\'un gens chose truc voit voir vu vue moment parle parlait video videos youtube site'.split(' '));

export function keywords(text: string): string[] {
  return text
    .split(/[^\p{L}\p{N}+#%-]+/u)
    .filter((w) => w.length > 1 && !STOP.has(fold(w)));
}

const unique = (list: string[]) => [...new Map(list.map((q) => q.replace(/\s+/g, ' ').trim()).filter(Boolean).map((q) => [fold(q), q])).values()];

export function parseQuery(raw: string, opts: { mode?: Mode; criteria?: CriterionId[] } = {}): ParsedQuery {
  const text = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  const folded = fold(text);
  const mode = opts.mode ?? detectMode(text);
  const hits = findCriteria(folded);

  const active = hits.filter((h) => !h.ignored);
  const detected = [...new Set(active.filter((h) => !h.optional).map((h) => h.id))];
  const required = CRITERIA.filter((c) => (opts.criteria ?? detected).includes(c));
  const optional = CRITERIA.filter((c) => !required.includes(c) && active.some((h) => h.id === c && h.optional));

  // Retire les critères du sujet, de la fin vers le début pour garder les positions valides.
  let subject = text;
  for (const h of [...hits].reverse()) subject = subject.slice(0, h.start) + ' ' + subject.slice(h.end);
  const cut = (re: RegExp) => {
    const m = re.exec(fold(subject));
    if (m && m.index === 0) subject = subject.slice(m[0].length);
  };
  subject = subject.replace(/\s+/g, ' ').trim();
  cut(LEAD);
  cut(ARTICLE);
  subject = subject
    .replace(/(?:,? *(?:et )?(?:si possible|de pr[ée]f[ée]rence|id[ée]alement|[ée]ventuellement))/gi, ' ')
    .replace(/\s+([,.;])/g, '$1')
    .replace(/(?:[\s,.;:!?]|\b(?:et|ou|mais)\b)+$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!subject) subject = text;

  let queries: string[];
  if (mode === 'video') {
    const words = keywords(subject);
    const precise = words.filter((w) => !['video', 'videos', 'youtube'].includes(fold(w)));
    const core = precise.filter((w) => !VAGUE.has(fold(w)));
    queries = unique([precise.join(' '), core.join(' '), core.slice(0, 3).join(' ')]);
  } else {
    const words = { free: 'gratuit', no_signup: 'sans inscription', no_subscription: 'sans abonnement', french: 'en français', no_download: 'en ligne sans téléchargement' };
    const terms = required.map((c) => words[c]).join(' ');
    const core = keywords(subject).join(' ');
    queries = unique([`${subject} ${terms}`, `${core} ${terms}`, terms ? core : `meilleur ${core}`]);
  }
  if (!queries.length) queries = [text];
  return { raw: text, mode, subject, required, optional, queries: queries.slice(0, 3) };
}

const SENSITIVE =
  /\b(?:cancer|vih|sida|ist|mst|avortement|ivg|enceinte|grossesse|depression|suicid\w*|anorexi\w*|addiction|drogue|alcoolisme|psychiatr\w*|maladie|symptomes?|viol|violences? conjugales?|harcelement|divorce|surendettement|dettes?|garde a vue|casier judiciaire|sans[- ]papiers|asile|homosexu\w*|transgenre|coming out|religion|syndicat|porno\w*|sexe|sexuel\w*)\b/;
/** Santé, vie intime, justice, opinions : ces recherches ne sont pas gardées dans l'historique par défaut. */
export const isSensitive = (query: string): boolean => SENSITIVE.test(fold(query));
