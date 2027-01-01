import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encyclopediaSubject, findGuide, firstResultLink, guideUrls, parseQuery, readEncyclopedia } from '../src/index.ts';

const topic = (q: string) => findGuide(parseQuery(q))?.title;
const subject = (q: string) => encyclopediaSubject(parseQuery(q));

test('le guide reconnaît les demandes courantes', () => {
  for (const [q, title] of [
    ['Un site gratuit pour créer un CV sans inscription', 'Créer un CV'],
    ['Un outil gratuit pour modifier un PDF sans téléchargement', 'Modifier un PDF'],
    ['Un convertisseur de fichiers gratuit sans inscription', 'Convertir un fichier'],
    ['convertir un pdf en word', 'Convertir un fichier'],
    ['Un site pour retoucher une photo sans inscription', 'Retoucher une photo'],
    ['Un logiciel de montage vidéo gratuit en français', 'Monter une vidéo'],
    ["Un site pour apprendre l'anglais sans payer", "Apprendre l'anglais"],
    ['traduire un texte en anglais', 'Traduire un texte'],
    ['Un site pour apprendre à coder gratuitement en français', 'Apprendre à coder'],
    ['Un site pour acheter des places de concert', 'Trouver des places de concert'],
  ] as const) assert.equal(topic(q), title, q);
});
test('le guide se tait quand il ne sait pas', () => {
  for (const q of ['Une vidéo où un homme conduit une Ferrari rouge', 'programme tv ce soir', 'recette de crêpes', 'photos de chats']) assert.equal(topic(q), undefined, q);
});
test('un site qui contredit un critère passe en dernier', () => {
  const sites = findGuide(parseQuery('créer un CV sans inscription'))!.sites;
  assert.ok(sites.at(-1)!.no.includes('no_signup'));
});
test('toutes les adresses du guide sont en https et valides', () => {
  for (const u of guideUrls()) assert.equal(new URL(u).href, u);
  for (const u of guideUrls()) assert.equal(new URL(u).protocol, 'https:');
});
test('sujet de la question', () => {
  assert.equal(subject("C'est quoi la photosynthèse ?"), 'photosynthèse');
  assert.equal(subject("Qu'est-ce que le réchauffement climatique ?"), 'réchauffement climatique');
  assert.equal(subject("Qu'est-ce qu'un trou noir"), 'trou noir');
  assert.equal(subject('Qui est Marie Curie ?'), 'Marie Curie');
  assert.equal(subject('Qui était Napoléon'), 'Napoléon');
  assert.equal(subject("Quelle est la capitale de l'Australie ?"), "capitale de l'Australie");
  assert.equal(subject('Un site gratuit pour créer un CV'), undefined);
  assert.equal(subject('une vidéo de Ferrari rouge'), undefined);
});
test('une page hors sujet, ambiguë ou mal formée ne sert jamais de réponse', () => {
  const page = (title: string, extract: string, more = {}) => ({ index: 1, title, extract, fullurl: 'https://fr.wikipedia.org/wiki/X', ...more });
  const read = (...pages: object[]) => readEncyclopedia({ query: { pages } }, 'photosynthèse');
  const good = page('Photosynthèse', 'La photosynthèse est un processus qui permet aux plantes de produire de la matière.');
  assert.equal(read({ ...good, index: 2 }, page('Football', 'Le football est un sport collectif qui se joue avec un ballon.'))?.title, 'Photosynthèse');
  assert.equal(read({ ...good, pageprops: { disambiguation: '' } }), undefined);
  assert.equal(read({ ...good, fullurl: 'https://ailleurs.example/' }), undefined);
  for (const bad of [null, {}, { query: {} }, { query: { pages: [null, {}] } }]) assert.equal(readEncyclopedia(bad, 'x'), undefined);
});
test('lien vers le premier résultat', () => assert.equal(new URL(firstResultLink('recette & crêpes')).searchParams.get('q'), '\\recette & crêpes'));
