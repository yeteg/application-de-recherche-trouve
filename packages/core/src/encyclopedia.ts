import { fold, keywords } from './parse.ts';
import type { ParsedQuery } from './types.ts';

export interface Encyclopedia { title: string; text: string; url: string }

const QUESTION = /^\s*(?:(?:c'est quoi|qu'est[- ]ce (?:que c'est que|que|qu')|(?:c'est|qui est|qui etait|qui sont) ?(?:qui)?|quel(?:le)?s? (?:est|sont|etait)|(?:la )?definition (?:de|du|d')|que (?:signifie|veut dire)|comment (?:fonctionne|marche)|pourquoi|parle[- ]moi (?:de|du|d')|explique[- ]moi)\s*)+/;
const TOOL = /\b(?:sites?|outils?|logiciels?|applis?|applications?|plateformes?|acheter|telecharger)\b/;

/** Le sujet à chercher dans l'encyclopédie, ou undefined si la demande porte sur un site ou une vidéo. */
export function encyclopediaSubject(parsed: ParsedQuery): string | undefined {
  const text = parsed.subject.replace(/[’ʼ]/g, "'").replace(/[?!.\s]+$/, '');
  if (parsed.mode !== 'web' || parsed.required.length || TOOL.test(fold(text))) return undefined;
  const subject = text.slice(QUESTION.exec(fold(text))?.[0].length ?? 0).replace(/^(?:une?|des|de|du|le|la|les|l'|d')\s*/i, '').trim();
  return keywords(subject).length ? subject : undefined;
}
export function encyclopediaUrl(subject: string): string {
  const p = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*', redirects: '1',
    generator: 'search', gsrsearch: subject, gsrlimit: '3',
    prop: 'extracts|info|pageprops', exintro: '1', explaintext: '1', exsentences: '3', exlimit: '3', inprop: 'url', ppprop: 'disambiguation',
  });
  return `https://fr.wikipedia.org/w/api.php?${p}`;
}
/** Garde la première page qui parle vraiment du sujet : mieux vaut aucune réponse qu'une réponse à côté. */
export function readEncyclopedia(data: unknown, subject: string): Encyclopedia | undefined {
  const pages = (data as { query?: { pages?: unknown } } | null)?.query?.pages;
  if (!Array.isArray(pages)) return undefined;
  const words = keywords(subject).map((w) => fold(w).slice(0, 6));
  for (const p of [...pages].sort((a, b) => (a?.index ?? 99) - (b?.index ?? 99))) {
    if (typeof p?.title !== 'string' || typeof p.extract !== 'string' || typeof p.fullurl !== 'string') continue;
    if (p.pageprops?.disambiguation !== undefined || !p.fullurl.startsWith('https://fr.wikipedia.org/')) continue;
    const body = fold(`${p.title} ${p.extract}`);
    const text = p.extract.replace(/\s+/g, ' ').trim();
    if (text.length < 40 || words.filter((w) => body.includes(w)).length < Math.ceil(words.length * 0.6)) continue;
    return { title: p.title, text: text.length > 600 ? `${text.slice(0, 600).replace(/\s\S*$/, '')}…` : text, url: p.fullurl };
  }
  return undefined;
}
