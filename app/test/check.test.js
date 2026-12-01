import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, checkTyped, distractors } from '../js/check.js';
import { pickVoice } from '../js/voice.js';

test('normalize', () => {
  assert.equal(normalize('¿Dónde  está el BAÑO?'), 'donde esta el bano');
});
test('checkTyped', () => {
  assert.equal(checkTyped('¿Dónde está el baño?', '¿Dónde está el baño?').verdict, 'exact');
  assert.equal(checkTyped('dónde está el baño', '¿Dónde está el baño?').verdict, 'exact');
  const r = checkTyped('donde esta el bano', '¿Dónde está el baño?');
  assert.equal(r.verdict, 'close'); assert.match(r.hint, /accent/i);
  assert.equal(checkTyped('donde esta el bao', '¿Dónde está el baño?').verdict, 'close');
  assert.equal(checkTyped('quiero un café', '¿Dónde está el baño?').verdict, 'wrong');
  assert.equal(checkTyped('', 'Hola.').verdict, 'wrong');
});
test('distractors', () => {
  const bank = Array.from({ length: 30 }, (_, i) => ({ id: i, scenario: i % 2 ? 'hotel' : 'health', level: 1 + (i % 6), en: 'e' + (i % 25), es: 's' + i }));
  for (const it of bank) {
    const d = distractors(it, bank, 3, Math.random);
    assert.equal(d.length, 3);
    assert.ok(d.every(x => x.id !== it.id && x.en !== it.en));
    assert.equal(new Set(d.map(x => x.en)).size, 3);
  }
});
const v = (lang, name = lang) => ({ lang, name });
test('pickVoice preference', () => {
  assert.equal(pickVoice([v('es-ES'), v('es-MX'), v('en-US')]).lang, 'es-MX');
  assert.equal(pickVoice([v('es-ES'), v('es-419')]).lang, 'es-419');
  assert.equal(pickVoice([v('en-US'), v('es-ES')]).lang, 'es-ES');
  assert.equal(pickVoice([v('es_US')]).lang, 'es_US');
  assert.equal(pickVoice([v('en-US')]), null);
  assert.equal(pickVoice([]), null);
});
import { matchChoice } from '../js/check.js';
test('a real but different word is wrong, not a typo', () => {
  const vocab = new Set(['tengo', 'hambre', 'hombre', 'el', 'bano']);
  const r = checkTyped('Tengo hombre', 'Tengo hambre', vocab);
  assert.equal(r.verdict, 'wrong'); assert.match(r.hint, /hombre/); assert.match(r.hint, /hambre/);
  assert.equal(checkTyped('Tengo hambr', 'Tengo hambre', vocab).verdict, 'close');
  assert.equal(checkTyped('tengo hambre', 'Tengo hambre', vocab).verdict, 'exact');
  assert.equal(checkTyped('Tengo hombre', 'Tengo hambre').verdict, 'close'); // no vocab given: old behaviour
});
test('matchChoice maps a spoken reply to a choice', () => {
  const choices = [{ es: 'Sí, llegué ayer. ¿Y tú?' }, { es: 'Sí, me quedo a la izquierda.' }, { es: 'No, gracias, ya comí.' }];
  assert.equal(matchChoice('si llegue ayer y tu', choices), 0);
  assert.equal(matchChoice('no gracias ya comí', choices), 2);
  assert.equal(matchChoice('me gusta el fútbol', choices), -1);
  assert.equal(matchChoice('', choices), -1);
});
