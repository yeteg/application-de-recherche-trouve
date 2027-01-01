import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categorize, detectMode, parseQuery, type Check } from '../src/index.ts';

const req = (q: string) => parseQuery(q).required;

test('les exemples du cahier des charges', () => {
  const cv = parseQuery('Trouve-moi un site gratuit pour créer un CV sans inscription.');
  assert.deepEqual(cv.required, ['free', 'no_signup']);
  assert.equal(cv.mode, 'web');
  assert.equal(cv.subject, 'site pour créer un CV');
  assert.match(cv.queries[0]!, /créer un CV gratuit sans inscription/);

  const ferrari = parseQuery('Je cherche une vidéo YouTube dans laquelle un homme teste une Ferrari rouge.');
  assert.equal(ferrari.mode, 'video');
  assert.equal(ferrari.queries[0], 'homme teste Ferrari rouge');
  assert.ok(ferrari.queries.includes('teste Ferrari rouge'));

  assert.deepEqual(req('Trouve-moi un site pour acheter des places pour un concert.'), []);
  assert.deepEqual(req('Trouve-moi un outil gratuit pour modifier un PDF.'), ['free']);
  const en = parseQuery("Je cherche un site pour apprendre l'anglais sans payer.");
  assert.deepEqual(en.required, ['free']);
  assert.equal(en.subject, "site pour apprendre l'anglais");
});

test('chaque critère, majuscules et variantes', () => {
  assert.deepEqual(req('logiciel GRATUIT SANS INSCRIPTION SANS ABONNEMENT EN FRANÇAIS SANS TÉLÉCHARGEMENT'), ['free', 'no_signup', 'no_subscription', 'french', 'no_download']);
  assert.deepEqual(req('regarder des films sans créer de compte'), ['no_signup']);
  assert.deepEqual(req('retoucher une photo sans rien installer'), ['no_download']);
  assert.deepEqual(req('un jeu d’échecs sans m’inscrire'), ['no_signup']);
});

test('critères facultatifs et niés', () => {
  const p = parseQuery('un éditeur photo gratuit, si possible en français');
  assert.deepEqual(p.required, ['free']);
  assert.deepEqual(p.optional, ['french']);
  assert.equal(p.subject, 'éditeur photo');
  assert.deepEqual(req('un outil pas forcément gratuit pour les PDF'), []);
  assert.deepEqual(req('un outil gratuit ou payant pour les PDF'), []);
});

test('les choix manuels remplacent la détection', () => {
  const p = parseQuery('un outil gratuit pour PDF', { criteria: ['no_signup'] });
  assert.deepEqual(p.required, ['no_signup']);
});

test('vidéo recherchée ou outil vidéo', () => {
  assert.equal(detectMode('Trouve-moi un outil pour monter une vidéo'), 'web');
  assert.equal(detectMode('Je cherche un site pour télécharger une vidéo YouTube'), 'web');
  assert.equal(detectMode('Je cherche une vieille vidéo avec un chat'), 'video');
});

test('entrées vides ou étranges', () => {
  for (const q of ['gratuit', '???', 'a', 'sans inscription', '🎬']) assert.ok(parseQuery(q).queries[0], q);
});

test('catégories', () => {
  const c = (criterion: Check['criterion'], status: Check['status']): Check => ({ criterion, status, confidence: 'medium', note: '' });
  assert.equal(categorize([], []), 'none');
  assert.equal(categorize(['free'], [c('free', 'yes')]), 'match');
  assert.equal(categorize(['free', 'no_signup'], [c('free', 'yes')]), 'partial');
  assert.equal(categorize(['free', 'no_signup'], [c('free', 'yes'), c('no_signup', 'no')]), 'excluded');
  assert.equal(categorize(['free'], [c('free', 'partial')]), 'partial');
  assert.equal(categorize(['free'], []), 'unverified');
});
