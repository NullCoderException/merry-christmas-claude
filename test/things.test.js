import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fire, drum, flute } from '../src/voice/things.js';
import { Rng } from '../src/sim/rng.js';

const R = 44100, dice = (s) => { const r = new Rng(s); return () => r.float(); };
const peak = (a) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const step = (a) => { let m = 0; for (let i = 1; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - a[i - 1])); return m; };

test('nothing you can pick up is loud, silent or broken', () => {
  for (const make of [drum, flute]) for (const s of ['a', 'b', 'c']) {
    const a = make(R, dice(s)), p = peak(a);
    assert.ok(a.every(Number.isFinite)); assert.ok(p > .1 && p < .5, `peak ${p}`);
    assert.ok(Math.abs(a[0]) < .001 && Math.abs(a.at(-1)) < .003, 'starts and ends at rest');
  }
});

test('a flute note never starts with a click', () => { for (const s of ['a', 'b', 'c']) assert.ok(step(flute(R, dice(s))) < .07); });

test('a fire crackles, and is close to silent between', () => {
  const [l, r] = fire(R, 6, dice('hearth')), loud = [];
  for (let i = 0; i + 882 <= l.length; i += 882) loud.push(Math.hypot(...l.subarray(i, i + 882)) / Math.sqrt(882));
  loud.sort((a, b) => a - b);
  assert.equal(l.length, r.length); assert.ok(peak(l) < .4 && peak(r) < .4);
  assert.ok(loud[loud.length >> 1] < .004, 'no hush under everything');
  // the high part is what is heard as static: take out what changes slowly, and look at the quieter half
  const high = []; for (let i = 1; i + 882 <= l.length; i += 882) { let s = 0; for (let k = i; k < i + 882; k++) s += (l[k] - l[k - 1]) ** 2; high.push(Math.sqrt(s / 882)); }
  high.sort((a, b) => a - b); assert.ok(high[high.length >> 1] < 1e-4, `static ${high[high.length >> 1]}`); assert.ok(peak(l) > 20 * loud[loud.length >> 1], 'ticks stand out');
});
