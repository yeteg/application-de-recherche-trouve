import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSensitive } from '../src/index.ts';
test('recherches sensibles', () => {
  for (const q of ['symptômes du cancer', 'que faire en cas de dépression', 'divorce sans avocat']) assert.equal(isSensitive(q), true, q);
  for (const q of ['créer un CV', 'site pour modifier un PDF', 'une Ferrari rouge', 'un jeu de violon']) assert.equal(isSensitive(q), false, q);
});
