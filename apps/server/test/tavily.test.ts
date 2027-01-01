import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { tavilyProvider } from '../src/providers/tavily.ts';

test('Tavily : requête, lecture et erreurs', async () => {
  const seen: { auth?: string; body: any }[] = [];
  let status = 200;
  const srv = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d)).on('end', () => {
      seen.push({ auth: req.headers.authorization, body: JSON.parse(raw) });
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ results: [{ title: 'Un <b>CV</b>', url: 'https://a.example/', content: 'Gratuit', favicon: 'http://a.example/i.png' }, { title: null, url: 'https://b.example/' }] }));
    });
  }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  try {
    const p = tavilyProvider('cle-test', `http://127.0.0.1:${(srv.address() as AddressInfo).port}`);
    const web = await p.web('créer un CV', 30);
    assert.equal(seen[0]!.auth, 'Bearer cle-test');
    assert.equal(seen[0]!.body.max_results, 20);
    assert.equal(seen[0]!.body.include_domains, undefined);
    assert.deepEqual(web.map((h) => [h.title, h.url, h.logoUrl]), [['Un CV', 'https://a.example/', undefined], ['https://b.example/', 'https://b.example/', undefined]]);
    await p.videos('ferrari', 15);
    assert.ok(seen[1]!.body.include_domains.includes('youtube.com'));
    status = 432;
    await assert.rejects(p.web('x', 1), (e: Error) => e.message.includes('432') && !e.message.includes('cle-test'));
  } finally {
    srv.close();
  }
});
