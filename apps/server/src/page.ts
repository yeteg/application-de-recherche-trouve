import { fold } from '@findit/core';
import { Parser } from 'htmlparser2';
import type { Page } from './net.ts';

export interface PageText {
  url: string;
  title: string;
  description: string;
  text: string;
  language?: 'fr' | 'other';
  hasFrenchVersion: boolean;
  /** Page de tarifs du même site, si la page y mène. */
  pricingUrl?: string;
}

const FR = new Set('le la les des une est pour dans vous votre avec sur pas qui que nos notre sans plus et du au'.split(' '));
const OTHER = new Set('the and of to is for you your with on not that our are this der die und das ist los las una por con que para il di che'.split(' '));

const SKIP = new Set('script style noscript template svg iframe'.split(' '));
const INLINE = new Set('a abbr b bdi bdo cite code em font i mark q s small span strong sub sup time u wbr'.split(' '));
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Lecture en flux, sans construire d'arbre : le temps reste proportionnel à la taille,
 * même pour une page écrite exprès pour bloquer l'analyseur.
 */
export function readPage(page: Page): PageText {
  const origin = new URL(page.finalUrl);
  let lang = '';
  let hasFrenchVersion = false;
  let title = '';
  let inTitle = false;
  let metaDescription = '';
  let ogDescription = '';
  let pricingUrl: string | undefined;
  let link: { href: string; label: string } | undefined;
  const body: string[] = [];
  let line = '';
  let skipping = '';
  let depth = 0;
  let nesting = 0;
  const flush = () => {
    const l = clean(line);
    if (l.length > 1) body.push(l);
    line = '';
  };
  const considerLink = () => {
    if (!link || pricingUrl) return;
    const { href, label } = link;
    link = undefined;
    if (!/\b(?:tarifs?|prix|abonnements?|pricing|plans?|premium)\b/.test(fold(`${label} ${href}`))) return;
    try {
      const u = new URL(href, origin);
      u.hash = '';
      if (u.hostname === origin.hostname && u.pathname !== origin.pathname && /^https?:$/.test(u.protocol)) pricingUrl = u.href;
    } catch { /* lien mal formé */ }
  };

  const parser = new Parser({
    onopentag(name, attrs) {
      nesting++;
      if (name === 'html') lang = (attrs.lang ?? '').toLowerCase();
      if (name === 'link' && /^fr\b/i.test(attrs.hreflang ?? '')) hasFrenchVersion = true;
      if (name === 'meta' && attrs.name?.toLowerCase() === 'description') metaDescription ||= attrs.content ?? '';
      if (name === 'meta' && attrs.property === 'og:description') ogDescription ||= attrs.content ?? '';
      if (name === 'title' && !title && skipping !== 'svg') inTitle = true;
      if (skipping) {
        if (name === skipping) depth++;
        return;
      }
      if (SKIP.has(name)) {
        skipping = name;
        depth = 1;
        return;
      }
      if (name === 'a' && attrs.href) link = { href: attrs.href, label: '' };
      if (!INLINE.has(name)) flush();
    },
    ontext(text) {
      if (inTitle) title += text;
      if (skipping || inTitle) return;
      line += text;
      if (link && link.label.length < 200) link.label += text;
    },
    onclosetag(name) {
      nesting--;
      if (name === 'title') inTitle = false;
      if (skipping) {
        if (name === skipping && --depth === 0) skipping = '';
        return;
      }
      if (name === 'a') {
        considerLink();
        line += ' ';
      }
      if (!INLINE.has(name)) flush();
    },
  });
  // Aucune vraie page n'imbrique 1500 balises : au-delà, c'est un piège qui coûterait un temps quadratique.
  for (let i = 0; i < page.html.length && nesting < 1500; i += 16_384) parser.write(page.html.slice(i, i + 16_384));
  parser.end();
  flush();
  title = clean(title);
  const description = clean(metaDescription || ogDescription);
  const text = [...new Set([title, description, ...body])].filter(Boolean).join('\n').slice(0, 60_000);

  const words = fold(text).split(/[^a-z]+/);
  const fr = words.filter((w) => FR.has(w)).length;
  const other = words.filter((w) => OTHER.has(w)).length;
  let language: PageText['language'];
  if (fr + other >= 12) language = fr > other * 1.3 ? 'fr' : other > fr * 1.3 ? 'other' : undefined;
  else if (lang) language = lang.startsWith('fr') ? 'fr' : 'other';
  return { url: page.finalUrl, title, description, text, language, hasFrenchVersion, pricingUrl };
}

const USEFUL = /gratuit|free|payer|payant|paid|prix|tarif|pric|abonn|subscri|inscri|sign ?up|regist|compte|account|essai|trial|install|telecharg|download|navigateur|browser|premium|€|\$ ?\d|\/mo|par mois/;

/** Réduit une page à son début et aux lignes utiles à la vérification, pour limiter ce qui est envoyé à l'IA. */
export function excerpts(text: string, max = 2600): string {
  const lines = text.split('\n');
  const picked = new Set<number>();
  let size = 0;
  const add = (i: number) => {
    if (i >= lines.length || picked.has(i) || size > max) return;
    picked.add(i);
    size += Math.min(lines[i]!.length, 400);
  };
  for (let i = 0; i < lines.length && size < 500; i++) add(i);
  lines.forEach((l, i) => USEFUL.test(fold(l)) && add(i));
  return [...picked].sort((a, b) => a - b).map((i) => lines[i]!.slice(0, 400)).join('\n');
}

const squash = (s: string) => fold(s).replace(/[\s\u00a0]+/g, ' ').replace(/[«»"“”]/g, '').trim();
/** La citation doit se trouver mot pour mot dans le texte réellement lu. */
export function quoteIsReal(quote: string, source: string): boolean {
  const q = squash(quote);
  return q.length >= 4 && squash(source).includes(q);
}

export function plainText(html?: string | null): string {
  let out = '';
  const parser = new Parser({ ontext: (t) => { out += t; } });
  parser.write(html ?? '');
  parser.end();
  return clean(out);
}
