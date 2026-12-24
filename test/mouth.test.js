import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SEG, parse } from '../src/sim/phonology.js';
import { synth, makeVoice } from '../src/voice/synth.js';
import { addMouth, unpack } from '../src/voice/mouth.js';

const index = (name) => JSON.parse(fs.readFileSync(new URL(`../mouths/${name}.json`, import.meta.url)));
const consonants = SEG.filter((g) => !g.v && g.ipa !== 'ʔ').map((g) => g.ipa), vowels = [...new Set(SEG.filter((g) => g.v).map((g) => g.q))];

for (const name of ['low', 'high']) test(`the ${name} mouth has every pair of sounds, with its edges in order`, () => {
  const m = index(name), units = unpack(m.units);
  for (const c of consonants) for (const v of vowels) {
    const u = units[`${c}|${v}`]; assert.ok(u, `${c}|${v} is missing`);
    const [at, n, c0, c1, d0, d1, marks] = u;
    assert.ok(c0 >= 0 && c0 < c1 && c1 < d0 && d0 < d1 && d1 * 110 <= n + 110, `${c}|${v} edges ${[c0, c1, d0, d1]}`);
    assert.ok(at >= 0 && at + n <= m.length && marks.every((x, i) => x >= 0 && x <= n && (!i || x > marks[i - 1])), `${c}|${v} marks`);
  }
});

for (const name of ['low', 'high']) test(`the ${name} mouth ends its words with real endings`, () => {
  const m = index(name), units = unpack(m.units), ends = Object.keys(units).filter((k) => k.endsWith('$')); assert.ok(ends.length > 320, `${ends.length} endings`);
  for (const k of ends) { const [at, n, c0, c1, d0, , marks] = units[k]; assert.ok(units[k.slice(0, -1)] && c0 >= 0 && c0 < c1 && (d0 - c1) * 5 > 120 && d0 * 110 <= n + 110, k); assert.ok(at >= 0 && at + n <= m.length && marks.every((x, i) => x >= 0 && x <= n && (!i || x > marks[i - 1])), `${k} marks`); }
});

// Stand-in sound: a buzz that pulses exactly on each pitch mark.
for (const [name, tract] of [['low', 1], ['high', 1.15]]) {
  const m = index(name), units = unpack(m.units), sound = new Float32Array(m.length);
  for (const [at, , , , , , marks] of Object.values(units)) for (const x of marks) for (let i = 0; i < 60; i++) if (at + x + i < m.length) sound[at + x + i] += .5 * Math.exp(-i / 14) * Math.cos(i * .4);
  addMouth(name, { sound, units, tract });
}
const pitch = (s, rate = 44100) => { let best = 0, at = 1; for (let k = 100; k < 700; k++) { let c = 0; for (let i = 0; i < 2200; i++) c += s[i] * s[i + k]; if (c > best * 1.02) { best = c; at = k; } } return rate / at; };

test('any sound can be said, in any place in a word', () => {
  for (const g of SEG) for (const w of [[g.id], [parse('a')[0], g.id, parse('i')[0]], [g.id, parse('u')[0]], [parse('a')[0], g.id], [parse('a')[0], g.id, g.id, parse('a')[0]]]) for (const id of [3, 4]) {
    const s = synth(w, { voice: makeVoice({ id, age: 70 }) }); assert.ok(s.length > 2000 && s.every((x) => Number.isFinite(x) && Math.abs(x) <= .81), g.ipa);
  }
});
test('the melody is the villager\'s, not the clip\'s', () => {
  const at = (f0) => { const s = synth(parse('m aː m a'), { voice: { ...makeVoice(null), f0, tract: 1, rough: 0, shake: 0 } }); return pitch(s.slice(Math.floor(s.length * .3))); };
  const low = at(100), high = at(150); assert.ok(high / low > 1.35 && high / low < 1.65, `${low} ${high}`);
});
test('the same person says the same thing the same way with a mouth too', () => {
  const v = makeVoice({ id: 12, age: 40 }); assert.deepEqual(synth(parse('m a t a'), { voice: v }), synth(parse('m a t a'), { voice: v }));
});
