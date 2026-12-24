import test from 'node:test';
import assert from 'node:assert/strict';
import { synth, makeVoice, phrasing, RATE } from '../src/voice/synth.js';
import { SEG, ID, parse } from '../src/sim/phonology.js';

const power = (x, f) => { // Goertzel, on a windowed slice
  let a = 0, b = 0; const w = 2 * Math.cos(2 * Math.PI * f / RATE);
  for (let i = 0; i < x.length; i++) { const c = x[i] * (.5 - .5 * Math.cos(2 * Math.PI * i / x.length)) + w * a - b; b = a; a = c; }
  return a * a + b * b - w * a * b;
};
const band = (x, lo, hi) => { let s = 0, n = 0; for (let f = lo; f < hi; f += 25) { s += power(x, f); n++; } return s / n; };
const middle = (word, from, to) => { const s = synth(parse(word), { voice: { ...makeVoice(null), f0: 110, tract: 1 } }); return s.slice(Math.floor(s.length * from), Math.floor(s.length * to)); };

test('every sound can be spoken without the voice blowing up', () => {
  for (const g of SEG) for (const segs of [[g.id], [ID.a, g.id, ID.i], [g.id, ID.u]]) {
    const s = synth(segs, { voice: makeVoice({ id: g.id, age: 70 }) });
    assert.ok(s.every((x) => Number.isFinite(x) && Math.abs(x) <= .81), g.ipa);
  }
});
test('vowels have their resonances in the right places', () => {
  const i = middle('iː', .3, .6), a = middle('a: '.trim().replace(':', 'ː'), .3, .6);
  assert.ok(band(i, 2000, 2500) > band(i, 900, 1500) * 4, 'i is high in front');
  assert.ok(band(a, 600, 1400) > band(a, 1900, 2400) * 4, 'a is open');
});
test('s hisses higher than sh', () => {
  const s = middle('a s a', .42, .52), sh = middle('a ʃ a', .42, .52);
  const tilt = (x) => band(x, 5500, 8000) / band(x, 2200, 3600);
  assert.ok(tilt(s) > tilt(sh) * 4);
});
test('the same person says the same thing the same way', () => {
  const v = makeVoice({ id: 12, age: 40 });
  assert.deepEqual(synth(parse('m a t a'), { voice: v }), synth(parse('m a t a'), { voice: v }));
});
test('voices come out about as loud as each other, however much they hiss', () => {
  const loud = (w) => { const s = synth(parse(w), { voice: makeVoice({ id: 5, age: 30 }) }), r = []; for (let i = 0; i + 441 <= s.length; i += 441) r.push(Math.sqrt(s.slice(i, i + 441).reduce((a, x) => a + x * x, 0) / 441)); return r.sort((a, b) => b - a)[Math.floor(r.length * .15)]; };
  const all = ['m a m a', 's a s a', 'ʃ i ʃ i', 'k u t o', 'l a r e'].map(loud);
  assert.ok(Math.max(...all) / Math.min(...all) < 1.6, all.map((x) => x.toFixed(2)).join(' '));
});
test('the voice comes down over a saying', () => {
  const v = { ...makeVoice(null), f0: 120, rough: 0, shake: 0, breath: 0 };
  const hz = (tone) => { // autocorrelation toward the end of a long vowel
    const s = synth(parse('aː'), { voice: v, tone }), x = s.slice(Math.floor(s.length * .6), Math.floor(s.length * .6) + RATE * .073);
    let best = 0, at = 0; for (let k = Math.round(RATE / 184); k < RATE / 73; k++) { let c = 0; for (let i = 0; i + RATE / 73 < x.length; i++) c += x[i] * x[i + k]; if (c > best) { best = c; at = k; } } return RATE / at;
  };
  assert.ok(hz(phrasing(4)[0]) > hz(phrasing(4)[3]) * 1.1);
});
