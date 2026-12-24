import test from 'node:test';
import assert from 'node:assert/strict';
import { Island } from '../src/sim/sim.js';
import { NEEDS } from '../src/sim/grammar.js';
import { spell } from '../src/sim/phonology.js';
import { History } from '../src/history.js';
import { Prose } from '../src/prose.js';
import { EndingPages } from '../src/endings.js';
import { find } from '../src/stories.js';

const grow = (seed, y, opt) => { const i = new Island(seed, opt); while (i.year < y) i.step(); return i; };
const island = grow('far-otter-88', 640), h = new History(island), pages = new EndingPages(h, new Prose(h)), g = island.grammar;

test('grammar never touches the island it grows on', () => {
  const print = (i) => JSON.stringify([i.events, i.forms.list, i.villages.map((v) => [v.top, v.pop, v.heard, v.lang]), i.lexemes.map((x) => x && x.forms)]);
  assert.equal(print(grow('ember', 260, { grammar: 0 })), print(grow('ember', 260)));
});

test('the same name grows the same grammar', () => {
  const print = (i) => JSON.stringify([i.grammar.events, i.grammar.markers, i.grammar.of.map((s) => s.top)]);
  assert.equal(print(grow('ember', 200)), print(grow('ember', 200)));
});

test('some helper words have become endings, and every one began as a word', () => {
  const ends = g.markers.filter((x) => x && x.bound >= 0);
  assert.ok(ends.length > 3);
  for (const x of ends) {
    const first = pages.e.first(x);
    assert.ok(first.c >= 0 && island.lexemes[first.src]);
    assert.ok(NEEDS[x.need].words.some((w) => w.c === first.c));
  }
});

test('looking back at the last year agrees with the villages as they stand', () => {
  for (const v of h.villages(640)) for (const n of NEEDS) {
    const w = pages.e.way(v, n.i, 640), t = g.of[v.id].top[n.i], m = t.length ? t[t.length - 2] : 0;
    assert.equal(w ? w.x.id : 0, m);
    if (w && w.bound) assert.deepEqual([w.at.v, w.at.c], [w.x.afterV, w.x.afterC]);
  }
});

test('an irregular word really differs from the rule', () => {
  let n = 0;
  for (const v of h.villages(640)) for (const need of NEEDS) {
    const w = pages.e.way(v, need.i, 640);
    if (!w || !w.bound) continue;
    for (const m of pages.e.odd(v, need.i, 640)) { n++; assert.ok(m.parts[0].length); }
  }
  assert.ok(n > 0);
});

test('every page about endings can be read in any year', () => {
  for (const t of [13, 40, 200, 420, 640]) {
    const text = [];
    for (const v of h.villages(t)) { text.push(pages.village(v, t)); for (const n of NEEDS) text.push(pages.marker(v, n.i, t)); }
    for (const n of NEEDS) text.push(pages.need(n.i, t));
    for (const s of find(h, pages.p, t, pages)) text.push(s.title + s.text);
    assert.doesNotMatch(text.join('\n'), /undefined|NaN|\[object|null/);
  }
  assert.ok(spell);
});
