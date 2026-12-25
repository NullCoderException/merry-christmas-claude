// How one word comes to be not enough.
//
// Everywhere on the island there is one word for fish. But the sea holds more
// than one sort of fish, and somebody who spends the day among them has to say
// which. Nobody here is told how many words to have. Each place has its own
// sorts of thing about, more of them or fewer. People come across a few together
// and one of them is meant. If the plain word will do, they use it. If it won't,
// they point, or try something: join two words, stretch one, make a noise. The
// other picks one out, rightly or not, and both believe a little more or less.
// How many words a village ends up with, and which sorts share one, is whatever
// is left when that has gone on for a few hundred years.
//
// Like grammar, this listens to the rest of the simulation and never touches it.
// It has its own dice and its own store of words, so an island with kinds has
// exactly the people, words and villages of the same island without.

import { Rng } from './rng.js';
import { Forms, applyRule, formDistance } from './phonology.js';
import { CONCEPTS, CI } from './concepts.js';

// The sorts there are in the world, never the words for them.
// sort | what it is, in English | where it is met with, and how much (0-9)
//      | what it brings to mind
const DATA = {
  fish: `
sprat|the little silver ones that come in thousands|sea9|small many white star
flat|the ones that lie flat on the sand|sea8|sand hand leaf eye
cod|the ones with a big head and a beard|sea8|head mouth hair old
tunny|the great dark ones from far out|sea6|big black sea heavy
red|the red ones from among the rocks|sea6|red stone blood flower
salmon|the ones that come up the river to die|river8 sea3|river red die come
trout|the spotted ones under the stones|river9|stone star river cold
pike|the long one that waits in the reeds|marsh9 river3|tooth reed wait wolf`,
  tree: `
broad|the broad old ones|forest9|old big mother house
pine|the dark ones with needles|mountain7 forest5|mountain black winter hair
birch|the white ones|forest7 mountain3|white skin bone moon
willow|the ones that lean over the water|river6 marsh7|water hair weep river
apple|the ones that can be eaten from|forest8|fruit sweet eat red
dead|the ones that have died standing|forest6 mountain3|bone die ash empty
young|the ones no taller than a child|forest8|small child new green`,
  snow: `
falling|snow in the air|mountain9|feather fall white sky
deep|new snow, deep and soft|mountain9|new feather sleep breast
crust|snow with a crust that bears you|mountain8|skin stone hard bread
wet|heavy wet snow|mountain8|water heavy rain bad
driven|snow the wind has carried|mountain8|wind sand smoke hill
old|grey snow that is still there in summer|mountain7|old ash summer bone`,
  goat: `
kid|the ones born this spring|mountain9|child small new laugh
nanny|the ones that give milk|mountain9|mother breast give good
billy|the old one with the great horns|mountain8|father big head anger
white|the white ones|mountain7|white snow cloud good
black|the black ones|mountain7|black night ash bad
wild|the ones nobody owns, high up|mountain8|stone alone eagle mountain`,
  wave: `
ripple|hardly a wave at all|sea8|small skin sleep breath
swell|the long slow ones from a storm far off|sea9|hill breath old far
breaker|the ones that fall on the sand|sea9|fall white mouth thunder
chop|the short ones the wind throws up|sea8|wind many tooth anger
drag|the water going back out|sea7|go hand foot hold
taker|the one that takes people|sea6|death big mountain wolf`,
  reed: `
shoot|the green tips in spring|marsh9|new green small finger
plume|the tall ones in flower|marsh9|feather flower head hair
dry|the dead ones that rattle all winter|marsh8|bone winter old speak
thatch|the ones cut and tied for a roof|marsh8|house bind hand rope
pipe|the hollow ones a child can blow|marsh7|breath song empty bird
fallen|the ones lying in the water|marsh7|die fall water path`,
};

export const IDEAS = Object.entries(DATA).map(([id, text], k) => ({
  k, id, c: CI[id],
  sorts: text.trim().split('\n').map((line, s) => {
    const [name, gloss, where, like] = line.split('|');
    return { s, id: name, gloss, where: where.split(' ').map((x) => [x.slice(0, -1), +x.slice(-1) / 9]), like: like.split(' ').map((x) => CI[x]).filter((x) => x !== undefined) };
  }),
}));
export const IDEA_OF = new Map(IDEAS.map((I) => [I.c, I]));
// Two sorts are alike if they bring the same things to mind, or live in the same place.
for (const I of IDEAS) I.alike = I.sorts.map((a) => I.sorts.map((b) => (a === b ? 1 : Math.min(.7, .2 * a.like.filter((c) => b.like.includes(c)).length + (a.where[0][0] === b.where[0][0] ? .15 : 0)))));

const HELD = .05, SURE = .12;   // below these nobody would know it, or come out with it
const TRY = .008;               // how often someone stuck for a word makes do with more than pointing
const STRETCH = 10;             // how much sooner they stretch a word they have than make one
const SPREAD = 2;               // how readily a word takes in whatever is much like its thing
const FADE = .82;               // what is left after five years of not saying it
export const sees = (sort, env) => { let m = 0; for (const [e, n] of sort.where) m = Math.max(m, n * Math.min(1, env[e] * 1.3)); return m; };

export class Kinds {
  constructor(island) {
    this.i = island;
    this.rng = new Rng(island.seed + '/kinds');
    this.forms = new Forms();
    this.words = [null];
    this.events = [];
    this.said = [];
    this.of = [];                                // village id -> its state
    this.often = island.opt.often ?? 4;          // which one, for each time the thing itself comes up
    this.sameSorts = island.opt.sameSorts ?? 0;  // every sort to be met with everywhere
    this.sameTalk = island.opt.sameTalk ?? 0;    // everything talked of as much in one place as another
  }

  event(type, data) { this.events.push({ y: this.i.year, type, ...data }); }

  // What is about at one place is never quite what is about at the next.
  around(v) {
    const site = this.i.world.sites[v.site], r = new Rng(`${this.i.seed}/about/${site.id}`);
    return IDEAS.map((I) => I.sorts.map((s) => { const luck = .1 + .9 * r.float(); return this.sameSorts ? .3 : sees(s, site.env) * luck; }));
  }

  state(v) {
    // top: for each sort, what most people say, over time [year, word, share...]; 0 is the plain word
    return this.of[v.id] || (this.of[v.id] = {
      v: v.id, words: new Set(), top: IDEAS.map((I) => I.sorts.map(() => [])),
      near: this.around(v),
    });
  }

  mind(p, k) { const m = p.kinds || (p.kinds = IDEAS.map(() => [])); return m[k]; }

  cur(w) { const f = this.words[w].forms; return f[f.length - 2]; }
  segs(w) { return this.forms.get(this.cur(w)); }

  make(v, k, segs, how, extra) {
    const id = this.words.length;
    this.words.push({ id, v: v.id, k, how, root: id, from: 0, year: this.i.year, by: -1, s: -1, parts: null, forms: [this.i.year, this.forms.id(segs), -1], end: -1, seen: this.i.year, ...extra });
    this.state(v).words.add(id);
    return id;
  }

  setForm(w, segs, change) {
    const form = this.forms.id(segs);
    if (form !== this.cur(w)) this.words[w].forms.push(this.i.year, form, change);
  }

  // --- what a person knows ------------------------------------------------

  learn(p, k, w, s, much) {
    const m = this.mind(p, k), I = IDEAS[k];
    let x = m.find((e) => e.w === w);
    if (!x) m.push(x = { w, a: new Float32Array(I.sorts.length) });
    // A new word might cover more than the one that was pointed at.
    for (let j = 0; j < I.sorts.length; j++) {
      const u = much * I.alike[s][j];
      x.a[j] = x.a[j] < u ? u : x.a[j] + (j === s ? (1 - x.a[j]) * much * .3 : 0);
    }
  }

  // It worked. A word goes on covering whatever is much like the thing it was said
  // of, except what was in plain view and wasn't meant.
  align(p, k, w, s, up, view) {
    const near = IDEAS[k].alike[s];
    for (const x of this.mind(p, k)) {
      if (x.w !== w) { x.a[s] = x.a[s] < .02 ? 0 : x.a[s] * (1 - up * .7); continue; }
      x.a[s] += (1 - x.a[s]) * up;
      for (let j = 0; j < near.length; j++) if (j !== s) { if (view.includes(j)) x.a[j] *= 1 - up; else if (x.a[j] < near[j]) x.a[j] += (near[j] - x.a[j]) * up * SPREAD; }
    }
  }

  // The word that would pick this one out of what is in view, if there is one.
  choose(p, k, s, view) {
    let best = null, b = 0;
    for (const x of this.mind(p, k)) {
      if (x.a[s] <= SURE) continue;
      let all = 0;
      for (const j of view) all += x.a[j];
      const clear = x.a[s] / all;
      if (clear > 1.15 / view.length && x.a[s] * clear > b) { b = x.a[s] * clear; best = x; }
    }
    return best;
  }

  invent(p, v, k, s) {
    const { rng, i } = this, I = IDEAS[k], known = (c) => { const l = i.best(p, c); return l && i.lexV[l] === v.id ? l : 0; };
    const like = I.sorts[s].like.filter(known), plain = known(I.c);
    const mine = this.mind(p, k).map((x) => { let m = 0; I.sorts.forEach((_, j) => { if (j !== s) m = Math.max(m, x.a[j] * I.alike[s][j]); }); return m; });
    const way = rng.weighted([2, plain && like.length ? 4.5 : 0, like.length ? 1.6 : 0, mine.some((m) => m > HELD) ? STRETCH : 0]);
    let made = null;
    if (way === 3) { // "one of those, more or less"
      const x = this.mind(p, k)[rng.weighted(mine)];
      this.learn(p, k, x.w, s, .35);
      return x.w;
    }
    if (way === 1) { // sand-fish
      const c = rng.pick(like), [a, b] = v.headFirst ? [plain, known(c)] : [known(c), plain];
      const segs = a !== b && i.fuse(i.segs(a), i.segs(b), v);
      if (segs) made = [segs, 'compound', { parts: v.headFirst ? [I.c, c] : [c, I.c], of: [a, b] }];
    } else if (way === 2) { // simply 'hand'
      const c = rng.pick(like), l = known(c);
      made = [i.segs(l), 'stretch', { parts: [c], of: [l] }];
    }
    if (!made) { const segs = i.graft([...v.lexemes], rng); if (segs) made = [segs, 'coined', {}]; }
    if (!made) return 0;
    const w = this.make(v, k, made[0], made[1], { by: p.id, s, ...made[2] });
    this.learn(p, k, w, s, .35);
    return w;
  }

  // A word from another village, on its way into this one's mouth.
  adopt(v, w) {
    const x = this.words[w];
    if (x.v === v.id) return w;
    const segs = this.segs(w);
    for (const o of this.state(v).words) if (this.words[o].root === x.root && formDistance(segs, this.segs(o)) < .42) return o;
    return this.make(v, x.k, this.i.nativize(segs, v), 'borrowed', { root: x.root, from: w, s: x.s });
  }

  // --- talking ------------------------------------------------------------

  // What a few of them together would look like, here.
  view(st, k) {
    const out = [];
    st.near[k].forEach((n, s) => { if (this.rng.float() < n * .8) out.push(s); });
    return out;
  }

  talk(s, h, v, k, st, log) {
    const { rng, i } = this, view = this.view(st, k);
    if (view.length < 2) return; // the plain word will do
    const at = rng.pick(view), L = i.opt.learning, hAge = i.age(h), young = hAge < 16;
    let x = this.choose(s, k, at, view), made = 0;
    if (!x) {
      const theirs = this.choose(h, k, at, view); // "what do you call that one?"
      if (theirs) { if (L) this.learn(s, k, theirs.w, at, i.age(s) < 16 ? .4 : .25); return; }
      if (i.age(s) < 6 || s.guest || !rng.chance(TRY * i.opt.innovation)) return; // point, and leave it at that
      made = this.invent(s, v, k, at);
      if (!made) return;
      x = this.mind(s, k).find((e) => e.w === made);
    }
    const guess = this.hears(h, k, x.w, view);
    if (log) this.said.push(i.year, v.id, s.id, x.w, this.cur(x.w), at, made ? 2 : guess === at ? 1 : 0);
    if (L) this.settle(s, h, k, x, at, guess, view, young);
  }

  // Which of the ones in view would this word mean to them? -1 if none.
  hears(h, k, w, view) {
    const form = this.cur(w);
    let guess = -1, g = .04;
    for (const y of this.mind(h, k)) if (y.w === w || this.cur(y.w) === form) for (const j of view) if (y.a[j] > g) { g = y.a[j]; guess = j; }
    return guess;
  }

  // s said x of the one at `at`, and h took it for `guess`. What each believes after.
  // A stranger's words come through here like anyone's.
  settle(s, h, k, x, at, guess, view, young) {
    const { rng } = this, { w } = x;
    if (guess === at) {
      this.align(s, k, w, at, .04, view); this.align(h, k, w, at, young ? .1 : .05, view);
      return;
    }
    x.a[at] *= .92;
    if (guess >= 0) for (const y of this.mind(h, k)) if (y.w === w) y.a[guess] *= .85; // no, not that one
    const has = this.choose(h, k, at, view);
    if (young || !has || rng.chance(.3 * s.charm)) this.learn(h, k, w, at, !has ? .3 : young ? .24 : .15);
  }

  // What isn't used slips away, a little at a time.
  forget(v) {
    for (const p of v.people) if (p.kinds) p.kinds = p.kinds.map((m) => m.filter(({ a }) => {
      let most = 0;
      for (let j = 0; j < a.length; j++) { a[j] *= FADE; if (a[j] > most) most = a[j]; }
      return most > .01;
    }));
  }

  // --- a year -------------------------------------------------------------

  year(v) {
    const { rng, i } = this, n = v.people.length;
    if (i.year < 20 || n < 4) return;
    const st = this.state(v), kids = v.people.filter((p) => i.age(p) > 0 && i.age(p) < 16), who = v.people.filter((p) => i.age(p) > 3);
    if (who.length < 2) return;
    for (const I of IDEAS) {
      // As often as the thing itself is talked of here, which the rest of the island decides.
      const share = this.sameTalk ? CONCEPTS[I.c].freq * .5 / v.total : (v.cdf[I.c] - v.cdf[I.c - 1]) / v.total;
      const talks = n * 24 * share * this.often, all = Math.floor(talks) + (rng.chance(talks - Math.floor(talks)) ? 1 : 0);
      for (let t = 0; t < all; t++) {
        const s = who[rng.int(who.length)], h = kids.length && rng.chance(.45) ? kids[rng.int(kids.length)] : v.people[rng.int(n)];
        if (s !== h) this.talk(s, h, v, I.k, st, t === 0);
      }
    }
    if (i.year % 5 === 0) this.forget(v);
    if (st.words.size && rng.chance(.5)) { // long words are worn down by use, as any are
      const list = [...st.words], w = list[rng.int(list.length)], o = i.worn(this.segs(w), v, rng);
      if (o) this.setForm(w, o, -2);
    }
    if (i.year % 5 === 0) this.count(v, st);
  }

  // People carry these words along the same roads as the others.
  contacts(live) {
    const { rng, i } = this;
    for (const a of live) for (const b of live) {
      if (a === b || a.people.length < 5 || b.people.length < 5 || !this.of[a.id] || !rng.chance(i.tie(a, b) * i.opt.contact * .85)) continue;
      const g = rng.pick(a.people), st = this.state(b), k = rng.weighted(IDEAS.map((I) => st.near[I.k].reduce((x, y) => x + y, 0) * CONCEPTS[I.c].freq));
      if (k < 0 || !g.kinds) continue;
      const prestige = Math.min(2, a.people.length / Math.max(8, b.people.length));
      for (let t = 0; t < 3; t++) {
        const at = rng.weighted(st.near[k]), h = rng.pick(b.people);
        let w = null;
        for (const x of g.kinds[k]) if (x.a[at] > SURE && (!w || x.a[at] > w.a[at])) w = x;
        if (!w || i.age(h) < 4) continue;
        const mine = this.mind(h, k).some((x) => x.a[at] > SURE);
        if (!rng.chance(mine ? .05 * prestige : .5)) continue;
        const l = this.adopt(b, w.w);
        this.learn(h, k, l, at, .5);
        for (let q = 0; q < 4; q++) { const o = rng.pick(b.people); if (i.age(o) > 4) this.learn(o, k, l, at, mine ? .2 : .4); }
      }
    }
  }

  // What do most people here call each sort?
  count(v, st) {
    const { i } = this, all = v.people.filter((p) => i.age(p) > 6), used = new Set();
    if (!all.length) return;
    for (const I of IDEAS) {
      const before = new Set(st.top[I.k].map((t) => t[t.length - 2]).filter(Boolean)), now = new Set();
      for (let s = 0; s < I.sorts.length; s++) {
        const n = new Map();
        for (const p of all) {
          let b = 0, a = SURE;
          for (const x of this.mind(p, I.k)) if (x.a[s] > a) { a = x.a[s]; b = x.w; }
          if (b) used.add(b);
          n.set(b, (n.get(b) || 0) + 1);
        }
        const t = st.top[I.k][s], was = t.length ? t[t.length - 2] : 0;
        let w = was, k = n.get(was) || 0;
        for (const [a, c] of n) if (c > k || (c === k && a !== was && a < w)) { k = c; w = a; }
        if (w && k / all.length < .35) { w = 0; k = n.get(0) || 0; }
        if (w) now.add(w);
        if (t.length ? w !== was || Math.abs(k / all.length - t[t.length - 1]) > .15 : w) t.push(i.year, w, k / all.length);
      }
      for (const w of now) if (!before.has(w) && !this.words[w].settled) { this.words[w].settled = i.year; this.event('kind', { v: v.id, k: I.k, w, n: now.size }); }
      if (before.size && !now.size) this.event('one', { v: v.id, k: I.k, w: [...before][0] });
    }
    for (const w of st.words) {
      const x = this.words[w];
      if (used.has(w)) { x.seen = i.year; continue; }
      if (i.year - x.seen < 15) continue;
      x.end = i.year; st.words.delete(w);
      for (const p of v.people) if (p.kinds) p.kinds[x.k] = p.kinds[x.k].filter((e) => e.w !== w);
    }
  }

  // --- when the sounds move, or the people do -----------------------------

  shift(v, rule, change) {
    const st = this.of[v.id];
    if (st) for (const w of st.words) { const s = this.segs(w), o = applyRule(rule, s, v.stress); if (o !== s) this.setForm(w, o, change); }
  }

  split(v, u, group) {
    if (!this.of[v.id]) return;
    const map = new Map();
    const carry = (w) => {
      if (!map.has(w)) { const x = this.words[w]; map.set(w, this.make(u, x.k, this.segs(w).slice(), 'inherited', { root: x.root, from: w, s: x.s, settled: x.settled })); }
      return map.get(w);
    };
    for (const p of group) if (p.kinds) p.kinds = p.kinds.map((m) => m.filter((x) => x.a.some((a) => a > HELD)).map((x) => ({ w: carry(x.w), a: x.a })));
    this.count(u, this.state(u));
  }

  move(p, b) {
    if (!p.kinds) return;
    const st = this.state(b), kin = (w) => { for (const o of st.words) if (this.words[o].root === this.words[w].root) return o; return 0; };
    p.kinds = p.kinds.map((m) => {
      const out = [];
      for (const x of m) { const w = kin(x.w); if (w && !out.some((e) => e.w === w)) out.push({ w, a: x.a }); }
      return out;
    });
  }
}
