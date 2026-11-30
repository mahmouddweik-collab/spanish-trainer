import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasVosotros } from '../js/latam.js';

const D = JSON.parse(readFileSync(new URL('../data/dialogues.json', import.meta.url)));
const SC = ['smalltalk','transport','hotel','restaurant','directions','shopping','health','plans'];

test('hasVosotros port', () => {
  assert.ok(hasVosotros('¿Queréis venir?')); assert.ok(hasVosotros('Os espero.'));
  assert.ok(!hasVosotros('¿Ustedes quieren venir del país?'));
});
test('16 dialogues, both bands per scenario', () => {
  assert.equal(D.length, 16);
  for (const s of SC) {
    const ds = D.filter(d => d.scenario === s);
    assert.ok(ds.some(d => d.level <= 3) && ds.some(d => d.level >= 4), s);
  }
});
test('shape and Latin American forms', () => {
  for (const d of D) {
    assert.ok(d.id && d.title && d.title_en && d.setting_en);
    assert.ok(d.turns.length >= 4 && d.turns.length <= 6, d.id);
    for (const t of d.turns) {
      assert.ok(t.npc_es && t.npc_en, d.id);
      assert.equal(t.choices.length, 3, d.id);
      assert.equal(t.choices.filter(c => c.ok).length, 1, d.id);
      for (const c of t.choices) {
        assert.ok(c.es && c.en, d.id);
        if (!c.ok) assert.ok(c.why, d.id + ': wrong choice needs why');
      }
      for (const s of [t.npc_es, ...t.choices.map(c => c.es)]) assert.ok(!hasVosotros(s), s);
    }
  }
});
test('hasVosotros extended forms', () => {
  for (const s of ['Cerrad la puerta.', 'Dejasteis la ventana.', '¿Teníais hambre?', 'Sois amables.', '¿Vais a la playa?']) assert.ok(hasVosotros(s), s);
  for (const s of ['Son las dieciséis.', 'Tengo veintiséis años.', 'Vivo en la ciudad.', '¿Usted tiene sed?', 'Es verdad.']) assert.ok(!hasVosotros(s), s);
});
