import test from 'node:test';
import assert from 'node:assert/strict';
import { Island, SHAPES } from '../src/sim/sim.js';
import { SEG } from '../src/sim/phonology.js';
import { CONCEPTS } from '../src/sim/concepts.js';
import { History } from '../src/history.js';
import { Prose } from '../src/prose.js';
import { find } from '../src/stories.js';

const YEARS = 420;
const grow = (seed, y = YEARS, opt) => { const i = new Island(seed, opt); while (i.year < y) i.step(); return i; };
const island = grow('test-gull-1'), h = new History(island), p = new Prose(h);

const fingerprint = (i) => JSON.stringify([i.forms.list, i.events, i.villages.map((v) => [v.site, v.pop, v.top]), i.lexemes.map((x) => x && x.forms)]);

test('the same name grows the same island, whole or in small pieces', () => {
  const a = grow('twin', 150), b = new Island('twin');
  while (b.past < 150) b.advance(0.5);
  // advance() may already have begun the next year; compare finished history only
  const cut = (i) => JSON.stringify(i.events.filter((e) => e.y <= 149)) + JSON.stringify(i.lexemes.slice(0, 800).map((x) => x && [x.year, x.forms[1], x.by]));
  assert.equal(cut(a), cut(b));
  assert.equal(fingerprint(grow('twin', 60)), fingerprint(grow('twin', 60)));
  assert.notEqual(fingerprint(grow('twin', 20)), fingerprint(grow('other', 20)));
});

test('people who start with nothing come to understand one another', () => {
  const heard = island.villages[0].heard;
  assert.ok(heard[0] < .3, `first year ${heard[0]}`);
  assert.ok(heard[40] > .7, `year 41 ${heard[40]}`);
});

test('without learning they never do', () => {
  const i = grow('test-gull-1', 30, { learning: 0 });
  assert.ok(i.villages[0].heard[28] < .05);
});

test('sound change is regular: all words of a village obey it at once', () => {
  let checked = 0;
  for (const v of island.villages) for (const d of v.done) {
    const c = island.changes[d];
    if (c.v !== v.id || c.hit === 0) continue;
    const n = [...island.lexemes].filter((x) => x && x.v === v.id && x.forms.some((f, k) => k % 3 === 2 && f === d)).length;
    assert.ok(n >= c.hit * .9, `${n} of ${c.hit}`);
    checked++;
  }
  assert.ok(checked > 3);
});

test('history is consistent', () => {
  for (const x of island.lexemes) {
    if (!x) continue;
    for (let k = 3; k < x.forms.length; k += 3) assert.ok(x.forms[k] >= x.forms[k - 3]);
    if (x.from) for (const f of x.from) assert.ok(island.lexemes[f].year <= x.year);
    for (const s of island.forms.get(x.forms[1])) assert.ok(SEG[s]);
  }
  for (const v of h.villages(300)) for (let c = 0; c < CONCEPTS.length; c += 9) {
    const l = h.usual(v, c, 300);
    if (l) { assert.equal(island.lexemes[l].v, v.id); assert.ok(h.word(l, 300).length); assert.ok(h.life(l, 300).length); }
  }
});

test('nothing it says about itself is broken', () => {
  for (const t of [100, 250, YEARS]) for (const s of find(h, p, t)) assert.doesNotMatch(s.text, /undefined|NaN|\[object|null/, s.text);
  for (const pr of island.proverbs) {
    const e = p.english(pr);
    assert.doesNotMatch(e, /undefined|[{}]/, e);
    for (const k of p.order(pr)) assert.ok(pr.ls[k], SHAPES[pr.shape].en);
  }
});
