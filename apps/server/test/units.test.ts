import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertSafeUrl, isPublicAddress, parseRobots, createFetcher } from '../src/net.ts';
import { excerpts, quoteIsReal, readPage } from '../src/page.ts';
import { checkByRules, verify } from '../src/verify.ts';
import { checkSafety, imitatedBrand } from '../src/safety.ts';
import { isoDuration, youtubeId } from '../src/providers/youtube.ts';
import { merge } from '../src/engine.ts';

const page = (body: string, head = '<html lang="fr"><title>Outil</title>') => readPage({ requestedUrl: 'https://s.fr/', finalUrl: 'https://s.fr/', status: 200, chain: ['https://s.fr/'], html: `${head}<body>${body}</body></html>` });
const rules = (text: string) => checkByRules([{ url: 'https://s.fr/', text }]);

test('adresses privées refusées', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '::', '64:ff9b::a00:1', '2002:7f00:1::'])
    assert.equal(isPublicAddress(ip), false, ip);
  for (const ip of ['8.8.8.8', '2a00:1450:4007:80c::200e', '::ffff:8.8.8.8']) assert.equal(isPublicAddress(ip), true, ip);
  for (const u of ['http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/', 'file:///etc/passwd', 'ftp://a.fr/', 'http://a.fr:22/', 'http://u:p@a.fr/', 'nope'])
    assert.throws(() => assertSafeUrl(u), { name: 'Error' }, u);
});

test('un nom de domaine qui mène au réseau local est bloqué à la connexion', async () => {
  await assert.rejects(createFetcher()('http://localhost/'), { reason: 'blocked' });
});

test('robots.txt', () => {
  assert.deepEqual(parseRobots('User-agent: *\nDisallow: /prive\nDisallow: /*.pdf$\nDisallow:\n'), ['/prive']);
  assert.deepEqual(parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: FinditBot\nDisallow: /x'), ['/x']);
  assert.deepEqual(parseRobots('User-agent: a\nUser-agent: *\nDisallow: /tous'), ['/tous']);
});

test('gratuité', () => {
  assert.equal(rules('Créez votre CV 100 % gratuitement').checks.free.status, 'yes');
  assert.equal(rules('100% gratuit\nPremium à 9,99 € par mois').checks.free.status, 'partial');
  const trial = rules('Essai gratuit de 7 jours\n12 € par mois');
  assert.equal(trial.checks.free.status, 'no');
  assert.equal(trial.trialOnly, 'yes');
  assert.equal(rules('Livraison gratuite dès 30 achats').checks.free.status, 'unknown');
  assert.equal(rules('Modèles gratuits').checks.free.status, 'partial');
  assert.equal(rules('Un éditeur de CV en ligne').checks.free.status, 'unknown');
  assert.equal(rules('Feel free to contact us').checks.free.status, 'unknown');
  assert.equal(rules('Start your free trial').checks.free.status, 'no');
});

test('inscription, abonnement, téléchargement', () => {
  assert.equal(rules('Utilisable sans inscription').checks.no_signup.status, 'yes');
  assert.equal(rules('No sign-up required').checks.no_signup.status, 'yes');
  assert.equal(rules('Un compte est obligatoire, compte obligatoire').checks.no_signup.status, 'no');
  assert.equal(rules('Connexion').checks.no_signup.status, 'unknown');
  assert.equal(rules('Sans abonnement ni engagement').checks.no_subscription.status, 'yes');
  assert.equal(rules('Fonctionne directement dans votre navigateur').checks.no_download.status, 'yes');
});

test('langue de la page', () => {
  const fr = page('<p>Le site pour créer les documents de votre choix dans le navigateur avec des modèles et sans une installation pour vous</p>');
  assert.equal(fr.language, 'fr');
  const mislabelled = page('<p>The tool for the people and the teams that you work with, not for this or that, is on the web with you and your friends</p>');
  assert.equal(mislabelled.language, 'other');
});

test('une citation inventée par l\'IA est rejetée', () => {
  const p = page('<p>Éditeur de CV en ligne avec de nombreux modèles</p>');
  const out = verify({ pages: [p], snippet: { url: '', text: '' }, reachable: 'yes', claims: [
    { criterion: 'free', status: 'yes', quote: 'Entièrement gratuit à vie', note: '' },
    { criterion: 'no_signup', status: 'yes', quote: '', note: '' },
  ] });
  assert.equal(out.checks.find((c) => c.criterion === 'free')!.status, 'unknown');
  assert.equal(out.checks.find((c) => c.criterion === 'no_signup')!.status, 'unknown');
  assert.ok(quoteIsReal('éditeur de  CV en ligne', p.text));
});

test('un extrait de moteur de recherche ne suffit jamais à dire « oui »', () => {
  const out = verify({ pages: [], snippet: { url: 'https://s.fr', text: '100% gratuit et sans inscription' }, reachable: 'unknown' });
  for (const c of out.checks) assert.notEqual(c.status, 'yes', c.criterion);
});

test('les scripts et styles ne comptent pas, la page de tarifs est trouvée', () => {
  const p = page('<script>var a="100% gratuit"</script><p>Bonjour tout le monde</p><a href="/tarifs">Tarifs</a><a href="https://autre.fr/pricing">x</a>');
  assert.ok(!p.text.includes('gratuit'));
  assert.equal(p.pricingUrl, 'https://s.fr/tarifs');
  assert.ok(excerpts(Array.from({ length: 900 }, (_, i) => `ligne gratuite numero ${i}`).join('\n')).length < 3600);
});

test('imitations de marques', () => {
  for (const h of ['paypa1.com', 'paypal-connexion.xyz', 'secure-login.paypal.evil-site.ru', 'micros0ft.com']) assert.ok(imitatedBrand(h), h);
  for (const h of ['paypal.com', 'www.amazon.fr', 'ilovepdf.com', 'apple.com', 'applesauce.com', 'google.fr']) assert.equal(imitatedBrand(h), undefined, h);
});

test('niveaux de sécurité', async () => {
  const ok = { name: 'A', check: async () => ({ threats: [] as string[] }) };
  const bad = { name: 'B', check: async () => ({ threats: ['hameçonnage'] }) };
  const down = { name: 'C', check: async () => { throw new Error('x'); } };
  const url = 'https://exemple.fr/';
  const level = async (chain: string[] | undefined, p: (typeof ok)[], u = url) => (await checkSafety({ url: u, chain }, p)).level;
  assert.equal(await level([url], [ok]), 'low');
  assert.equal(await level([url], []), 'unavailable');
  assert.equal(await level([url], [down]), 'unavailable');
  assert.equal(await level([url], [ok, bad]), 'high');
  assert.equal(await level([url, 'https://autre.com/'], [ok]), 'suspicious');
  assert.equal(await level([url, 'https://www.exemple.com/'], [ok]), 'low');
  assert.equal(await level(undefined, [ok], 'http://exemple.fr/'), 'suspicious');
});

test('identifiants et durées YouTube', () => {
  assert.equal(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtube.com.evil.ru/watch?v=dQw4w9WgXcQ'), undefined);
  assert.equal(isoDuration('PT1H2M3S'), '1:02:03');
  assert.equal(isoDuration('PT45S'), '0:45');
});

test('regroupement', () => {
  const h = (url: string) => ({ url });
  const out = merge([[h('https://a.fr/1'), h('https://b.fr/')], [h('https://b.fr/x'), h('javascript:alert(1)')]], (x) => new URL(x.url).hostname);
  assert.deepEqual(out.map((o) => o.hit.url), ['https://b.fr/', 'https://a.fr/1']);
});

test('une page piégée ne bloque pas le serveur', () => {
  const t = Date.now();
  page('<div>'.repeat(250_000));
  page('<a href="/x">'.repeat(90_000));
  page('&lt;'.repeat(300_000));
  page('gratuit '.repeat(150_000));
  checkByRules([{ url: 'x', text: 'essai sans '.repeat(6000) }]);
  assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
});
