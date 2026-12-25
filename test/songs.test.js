import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Island } from '../src/sim/sim.js';
import { SHAPES } from '../src/sim/songs.js';
import { fit, sing } from '../src/voice/sing.js';
import { syllables } from '../src/sim/phonology.js';
import { History } from '../src/history.js';
import { Prose } from '../src/prose.js';
import { SongPages } from '../src/songs.js';
import { find } from '../src/stories.js';

const grow = (seed, y, opt) => { const i = new Island(seed, opt); while (i.year < y) i.step(); return i; };
const island = grow('ember', 520), h = new History(island), pages = new SongPages(h, new Prose(h)), { e } = pages, S = island.songs;
const clean = (s) => assert.doesNotMatch(s, /undefined|NaN|\[object|null/);

test('songs never touch the island they are sung on', () => {
  const print = (i) => JSON.stringify([i.events, i.forms.list, i.villages.map((v) => [v.top, v.pop, v.heard, v.lang]), i.lexemes.map((x) => x && x.forms), i.grammar.events, i.grammar.markers, i.kinds.events, i.kinds.words]);
  assert.equal(print(grow('ember', 240, { songs: 0 })), print(grow('ember', 240)));
});

// Shared links show these too, so they are held to what they were when they first went out.
test('the same name grows the same songs', () => {
  const i = grow('quiet-heron-417', 260), s = i.songs;
  assert.equal(createHash('sha1').update(JSON.stringify([s.events, s.songs, s.versions, s.tunes, s.forms.list, s.of.map((x) => x && [...x.track])])).digest('hex'), '3ae630920b6cfff0b2ca416467ef9530c33d4e1d');
});

test('a song changes less than the talk around it, and in the end is not understood', () => {
  let old = 0, lost = 0;
  for (const v of h.villages(520)) for (const x of e.here(v, 520)) if (520 - S.songs[x.song].year > 250) { const [ok, of] = e.clear(x.ver, v, 520); old++; if (ok < of / 2) lost++; }
  assert.ok(old > 20); assert.ok(lost > old * .8, `${lost} of ${old}`);
  for (const s of S.songs) { const [ok, of] = e.clear(s.first, h.i.villages[s.v], s.year); assert.ok(ok <= of); }
});

test('every version comes from an earlier one of the same song, with a form and notes for every word', () => {
  for (const x of S.versions) {
    if (x.from >= 0) { const was = S.versions[x.from]; assert.equal(was.song, x.song); assert.ok(was.year <= x.year); }
    const { words } = S.songs[x.song]; assert.equal(x.forms.length, words.length); assert.equal(S.tunes[x.tune].length, words.length);
  }
  for (const s of S.songs) for (const l of s.lines) assert.ok(SHAPES[l.s]);
});

test('a word that has lost or gained a syllable still fills its place in the tune', () => {
  const notes = [[0, 1], [2, .5], [4, 1.5]], beats = (n) => n.flat().reduce((a, x) => a + x[1], 0);
  for (const n of [1, 2, 3, 4, 5]) { const got = fit(n, notes); assert.equal(got.length, n); assert.ok(got.every((g) => g.length)); assert.ok(Math.abs(beats(got) - 3) < 1e-9); }
});

test('with no mouths to sing with it says so, and the page can speak instead', () => {
  const x = S.songs[0]; assert.equal(sing(e.score(x.first, 0, x.stress), { voice: undefined }), null);
  assert.ok(syllables(e.segs(x.first, 0)) >= 1);
});

test('every page about songs can be read in any year', () => {
  for (const t of [10, 60, 130, 300, 520]) {
    clean(pages.ask(t));
    for (const v of h.villages(t)) clean(pages.village(v, t));
    for (const s of find(h, pages.p, t, null, null, pages)) clean(s.title + s.text);
    for (const { song } of pages.most(t, 6)) for (const v of h.villages(t).slice(0, 5)) clean(pages.page(song, v.id, t));
  }
  for (const s of S.songs) { clean(pages.page(s.id, s.v, s.year)); clean(pages.page(s.id, s.v, 520)); }
  let told = 0; for (const x of S.events) { const l = pages.news(x); if (l) { told++; clean(l[0]); } }
  assert.ok(told > 5);
});
