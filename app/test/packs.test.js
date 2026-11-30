import test from 'node:test';
import assert from 'node:assert/strict';
import { makeClipResolver } from '../js/packs.js';

test('slices a clip out of its pack and fetches each pack once', async () => {
  let fetches = 0;
  const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const fakeFetch = async () => { fetches++; return { ok: true, arrayBuffer: async () => bytes.buffer }; };
  const made = [];
  const resolve = makeClipResolver(fakeFetch, (blob) => { made.push(blob); return 'blob:' + made.length; });
  const a = await resolve({ pack: 'audio/x.bin', offset: 2, length: 3 });
  const b = await resolve({ pack: 'audio/x.bin', offset: 5, length: 3 });
  assert.equal(fetches, 1);
  assert.equal(a, 'blob:1'); assert.equal(b, 'blob:2');
  assert.deepEqual([...new Uint8Array(await made[0].arrayBuffer())], [3, 4, 5]);
  assert.equal(made[0].type, 'audio/mpeg');
  assert.equal(await resolve({ pack: 'audio/x.bin', offset: 2, length: 3 }), 'blob:1'); // cached per item
});
test('a failed pack rejects and can be retried', async () => {
  let n = 0;
  const resolve = makeClipResolver(async () => { n++; return n === 1 ? { ok: false, status: 404 } : { ok: true, arrayBuffer: async () => new Uint8Array(4).buffer }; }, () => 'blob:x');
  await assert.rejects(resolve({ pack: 'audio/y.bin', offset: 0, length: 2 }));
  assert.equal(await resolve({ pack: 'audio/y.bin', offset: 0, length: 2 }), 'blob:x');
});
test('falls back to the item audio path when there is no pack', async () => {
  const resolve = makeClipResolver(async () => { throw new Error('no'); }, () => 'blob:x');
  assert.equal(await resolve({ audio: 'clips/1.mp3' }), 'clips/1.mp3');
});
