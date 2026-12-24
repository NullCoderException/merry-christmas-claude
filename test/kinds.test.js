import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Island } from '../src/sim/sim.js';
import { IDEAS } from '../src/sim/kinds.js';
import { SORTS, picture } from '../src/ui/sorts.js';
import { History } from '../src/history.js';
import { Prose } from '../src/prose.js';
import { KindPages } from '../src/kinds.js';
import { find } from '../src/stories.js';

const grow = (seed, y, opt) => { const i = new Island(seed, opt); while (i.year < y) i.step(); return i; };
const island = grow('ember', 520), h = new History(island), pages = new KindPages(h, new Prose(h)), k = island.kinds;

test('kinds never touch the island they grow on', () => {
  const print = (i) => JSON.stringify([i.events, i.forms.list, i.villages.map((v) => [v.top, v.pop, v.heard, v.lang]), i.lexemes.map((x) => x && x.forms), i.grammar.events, i.grammar.markers]);
  assert.equal(print(grow('ember', 240, { kinds: 0 })), print(grow('ember', 240)));
});

// Shared links show these too, so they are held to what they were when they first went out.
test('the same name grows the same kinds', () => {
  const print = (i) => createHash('sha1').update(JSON.stringify([i.kinds.events, i.kinds.words, i.kinds.forms.list, i.kinds.of.map((s) => s && s.top)])).digest('hex');
  assert.equal(print(grow('quiet-heron-417', 260)), '0b39e1af43fe165d8b77fb77e5416fa892f5f982');
});

test('a village on the sea tells more fish apart, one on the mountain more snow', () => {
  const [fish, , snow] = IDEAS, live = h.villages(520), env = (v) => h.site(v).env, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const n = (I, test) => { const vs = live.filter(test); assert.ok(vs.length); return mean(vs.map((v) => pages.e.many(v, I, 520))); };
  assert.ok(n(fish, (v) => env(v).sea > .5) > n(fish, (v) => env(v).sea < .3) + 1);
  assert.ok(n(snow, (v) => env(v).mountain > .5) > n(snow, (v) => env(v).mountain < .2));
});

test('without learning nobody tells anything apart', () => {
  const i = grow('ember', 120, { learning: 0 });
  assert.ok(i.kinds.of.every((s) => !s || s.top.flat().every((t) => t.every((x, j) => j % 3 !== 1 || !x))));
});

test('looking back at the last count agrees with the villages as they stand', () => {
  for (const v of h.villages(520)) for (const I of IDEAS) for (const r of pages.e.split(v, I, 520)) if (r.w) {
    assert.equal(k.words[r.w].v, v.id);
    assert.equal(pages.e.form(r.w, 520), k.cur(r.w));
    for (const s of r.sorts) { const t = k.of[v.id].top[I.k][s]; assert.equal(t[t.length - 2], r.w); }
  }
});

test('every sort has a picture', () => {
  for (const I of IDEAS) { assert.deepEqual(Object.keys(SORTS[I.id]), I.sorts.map((s) => s.id)); for (const s of I.sorts) assert.doesNotMatch(picture(I.id, s.id, '#fff', s.gloss), /undefined|NaN/); }
});

test('every page about kinds can be read in any year', () => {
  let lines = 0;
  for (const t of [10, 30, 120, 300, 520]) {
    const text = [pages.ask()];
    for (const I of IDEAS) text.push(pages.concept(I.c, t));
    for (const v of h.villages(t)) { text.push(pages.village(v, t)); for (const I of IDEAS) for (const r of pages.e.split(v, I, t)) if (r.w) text.push(pages.word(r.w, t)); }
    for (const s of find(h, pages.p, t, null, pages)) text.push(s.title + s.text);
    assert.doesNotMatch(text.join('\n'), /undefined|NaN|\[object|null/);
  }
  for (const w of k.words.slice(1)) assert.doesNotMatch(pages.word(w.id, 520), /undefined|NaN|\[object|null/);
  for (const e of k.events) { const s = pages.line(e); if (s) { lines++; assert.doesNotMatch(s[0], /undefined|NaN|\[object|null/); } }
  assert.ok(lines > 5);
});
