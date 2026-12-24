// How a language comes by its endings.
//
// Nobody on the island is given any grammar. They are given six things people
// keep needing to say about a thing or a deed (there are several, it is over, it
// has not come yet...) and a rough idea of which words might be pressed into
// service to say so. What happens after that is talk: helpers compete, some are
// said carelessly, all of them suffer the village's sound changes, and a helper
// too worn to stand alone leans on the word beside it. From then on it is part of that word, and whatever happens
// to the sounds of the word happens to the two together.
//
// All of this listens to the rest of the simulation and never touches it. It has
// its own dice and its own store of forms, so an island with grammar has exactly
// the words, people and villages of the same island without.

import { Rng } from './rng.js';
import { Forms, SEG, ID, isV, applyRule, sayable, syllables, formDistance } from './phonology.js';
import { CONCEPTS, CI } from './concepts.js';

// what is meant | of a thing or a deed | how often | words that might be tried
// The candidate sources lean on Heine and Kuteva's catalogue of real cases.
export const NEEDS = [
  ['many', 'more than one', 'n', 6, 'many5 person2 two2 full1 big1 five1'],
  ['place', 'at a place', 'n', 5, 'house3 belly3 hand2 earth2 heart2 mouth1 foot1'],
  ['owner', 'belonging to someone', 'n', 5, 'hold3 kin3 hand2 house2 give2 blood1'],
  ['past', 'over and done', 'v', 7, 'old3 night3 die2 go2 hold2 sleep1 come1'],
  ['future', 'still to come', 'v', 4, 'go4 come3 morning4 seek2 hungry2 love1 child1'],
  ['not', 'not so', 'v', 5, 'not7 empty2 bad1'],
].map(([id, gloss, cls, freq, words], i) => ({ i, id, gloss, cls, freq, words: words.split(' ').map((x) => ({ c: CI[x.slice(0, -1)], w: +x.slice(-1) })) }));
export const NEED = Object.fromEntries(NEEDS.map((n) => [n.id, n.i]));
const F = NEEDS.length, K = 4;
const NW = NEEDS.map((n) => n.freq);

// The things and deeds that get spoken of. Craft words come and go, so not those.
export const THINGS = CONCEPTS.filter((c) => c.cls === 'n' || c.cls === 'b' || (c.cls === 'k')).map((c) => c.i);
export const DEEDS = CONCEPTS.filter((c) => c.cls === 'v').map((c) => c.i);
const hosts = (f) => (NEEDS[f].cls === 'n' ? THINGS : DEEDS);
const TW = THINGS.map((c) => CONCEPTS[c].freq), DW = DEEDS.map((c) => CONCEPTS[c].freq);

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export class Grammar {
  constructor(island) {
    this.i = island;
    this.rng = new Rng(island.seed + '/grammar');
    this.forms = new Forms();
    this.markers = [null];
    this.dist = new Map();
    this.events = [];
    this.of = [];            // village id -> its state
    this.careless = island.opt.wear ?? 1;     // how carelessly the common helpers are said
    this.fresh = island.opt.fresh ?? 1;    // how readily tired ones are replaced
  }

  event(type, data) { this.events.push({ y: this.i.year, type, ...data }); }

  state(v) {
    // top: what most people do for each need, over time [year, marker, share...]
    // odd: lexeme*F+need -> { form, share, since } for words that go their own way
    return this.of[v.id] || (this.of[v.id] = { v: v.id, bySrc: new Map(), top: NEEDS.map(() => []), odd: new Map(), oddLog: [], heard: [], ready: new Int32Array(F), sound: new Map() });
  }

  mind(p) {
    return p.gram || (p.gram = { m: new Int32Array(F * K), f: new Int32Array(F * K), w: new Float32Array(F * K) });
  }

  make(v, need, src, from = null) {
    const id = this.markers.length, old = from ? this.markers[from] : null;
    const x = {
      id, v: v.id, need, src: old ? old.src : src, c: old ? old.c : -1, root: old ? old.root : id, from: from || 0, by: -1, year: this.i.year, side: old ? old.side : this.side(v, need),
      bound: old ? old.bound : -1, link: old ? old.link : ID.a, end: -1, why: '', afterV: old ? old.afterV : null, afterC: old ? old.afterC : null, track: [],
    };
    this.markers.push(x);
    return x;
  }

  // Helpers stand where the language already puts such things.
  side(v, need) {
    if (NEEDS[need].cls === 'n') return v.headFirst && need !== NEED.many ? 'before' : 'after';
    return v.order === 'SOV' ? 'after' : 'before';
  }

  note(x, year, segsV, segsC, how) {
    if (x.bound >= 0) x.link = this.link(this.i.villages[x.v]);
    x.track.push({ y: year, v: segsV.slice(), c: segsC.slice(), how, link: x.link });
  }

  // --- putting words together ------------------------------------------------

  // The marked form of a word: the odd one if it has one, otherwise by rule.
  marked(v, l, x) {
    const o = this.state(v).odd.get(l * F + x.need);
    if (o) return o.form;
    return this.regular(v, this.i.segs(l), x);
  }

  regular(v, stem, x, a = x.afterV, b = x.afterC, link = x.link) {
    const after = x.side === 'after', edge = after ? stem[stem.length - 1] : stem[0];
    const e = isV(edge) ? a : b;
    if (!e.length) return stem;
    const out = after ? [...stem, ...e] : [...e, ...stem];
    if (sayable(out)) return out;
    const mid = after ? [...stem, link, ...e] : [...e, link, ...stem];
    return sayable(mid) ? mid : out;
  }

  // How much there is to hear in the ending of this word: nothing, a little, or more.
  audible(v, l, x) {
    const st = this.state(v), key = l * F + x.need, form = this.i.cur[l], was = st.sound.get(key);
    if (was && was[0] === form && was[1] === x.id && was[2] === x.track.length) return was[3];
    const bare = this.i.segs(l), full = this.marked(v, l, x);
    const d = same(bare, full) ? 0 : Math.max(1, Math.abs(full.length - bare.length));
    st.sound.set(key, [form, x.id, x.track.length, d]);
    return d;
  }

  far(a, b) {
    const key = a < b ? a * 1048576 + b : b * 1048576 + a;
    let d = this.dist.get(key);
    if (d === undefined) { d = formDistance(this.forms.get(a), this.forms.get(b)); this.dist.set(key, d); }
    return d;
  }

  link(v) { // the vowel this village reaches for when it needs one
    let b = ID.a, n = -1;
    for (const q of ['ə', 'i', 'e', 'a', 'u', 'o']) if (v.counts[ID[q]] > n) { n = v.counts[ID[q]]; b = ID[q]; }
    return b;
  }

  // --- talking ---------------------------------------------------------------

  pick(g, f) {
    let b = -1, bw = .05;
    for (let i = f * K, e = i + K; i < e; i++) {
      if (g.w[i] <= .05) continue;
      const n = g.f[i] < 0 ? 1 : this.forms.get(g.f[i]).length;
      const w = g.w[i] * (1 + .3 / (n + 1)); // less work is preferred, a little
      if (w > bw) { bw = w; b = i; }
    }
    return b;
  }

  learn(g, f, m, form, w) {
    let low = f * K, lw = 2;
    for (let i = f * K, e = i + K; i < e; i++) {
      if (g.w[i] > 0 && g.m[i] === m && g.f[i] === form) { g.w[i] += (1 - g.w[i]) * w; return; }
      if (g.w[i] < lw) { lw = g.w[i]; low = i; }
    }
    if (lw < w || lw < .1) { g.m[low] = m; g.f[low] = form; g.w[low] = w; }
  }

  align(g, f, m, form, up) {
    for (let i = f * K, e = i + K; i < e; i++) {
      if (g.w[i] <= 0) continue;
      if (g.m[i] === m && g.f[i] === form) g.w[i] += (1 - g.w[i]) * up; else g.w[i] = g.w[i] < .02 ? 0 : g.w[i] * (1 - up * .7);
    }
  }

  // The more worn a helper is, the more often someone reaches for a stronger one.
  tired(g, at) {
    const n = g.f[at] < 0 ? 1 : this.forms.get(g.f[at]).length;
    return .08 * this.fresh / (n * n);
  }

  improvise(s, v, f) {
    const { rng, i } = this, words = NEEDS[f].words, st = this.state(v);
    const at = rng.weighted(words.map(({ c, w }) => { const l = i.best(s, c); return l && i.lexV[l] === v.id ? w : 0; }));
    if (at < 0) return null;
    const l = i.best(s, words[at].c), key = l * F + f;
    let x = this.markers[st.bySrc.get(key)];
    if (!x || x.end >= 0 || x.bound >= 0) {
      x = this.make(v, f, l);
      x.c = words[at].c; x.by = s.id;
      st.bySrc.set(key, x.id);
    }
    return { m: x.id, form: this.forms.id(i.segs(l)) };
  }

  // One careless saying of a much-said helper.
  slur(id) {
    const { rng } = this, s = this.forms.get(id), n = s.length;
    if (n < 2) return id;
    const outs = [s.slice(0, -1), s.slice(1)];
    for (let k = 0; k < n; k++) {
      const g = SEG[s[k]];
      if (g.v && g.long) outs.push(s.map((q, j) => (j === k ? ID[g.q] : q)));
      if (g.v && n > 2 && k > 0) outs.push([...s.slice(0, k), ...s.slice(k + 1)]);
      if (!g.v && k > 0 && k < n - 1) outs.push([...s.slice(0, k), ...s.slice(k + 1)]);
    }
    const good = outs.filter((o) => o.length === 1 || sayable(o) || (o.length === 2 && isV(o[0]) !== isV(o[1])));
    return good.length ? this.forms.id(rng.pick(good)) : id;
  }

  talk(s, h, v) {
    const { rng, i } = this, L = i.opt.learning;
    const f = rng.weighted(NW), gs = this.mind(s), gh = this.mind(h);
    const hAge = i.year - h.born, sAge = i.year - s.born, young = hAge < 16;
    let at = this.pick(gs, f), m, form, fresh = false;
    if (at < 0 || (sAge > 14 && rng.float() < this.tired(gs, at))) {
      if (at < 0 && (sAge < 12 || !rng.chance(.08))) return 0; // left unsaid: let them guess
      const made = this.improvise(s, v, f);
      if (!made) return 0;
      ({ m, form } = made); fresh = true;
      if (at < 0 && L) this.learn(gs, f, m, form, .3);
    } else { m = gs.m[at]; form = gs.f[at]; }
    const x = this.markers[m];
    let said = form, heard;
    if (form < 0) {
      // an ending: what matters is whether it can be heard on this very word
      const list = hosts(f), c = list[rng.weighted(f < 3 ? TW : DW)], t = v.top[c], l = t.length ? t[t.length - 2] : 0;
      if (!l || i.lexV[l] !== v.id) return 0;
      const d = this.audible(v, l, x);
      heard = d && rng.chance(d === 1 ? .8 : d === 2 ? .92 : .98);
    } else {
      if (this.careless && !fresh && rng.float() < .02 * this.careless) said = this.slur(form);
      const n = this.forms.get(said).length;
      heard = rng.chance(n === 1 ? .72 : n === 2 ? .9 : .98);
    }
    let ok = false;
    if (heard) {
      // which need did they mean? whichever this sounds most like, among those that fit
      let bd = .42, guess = -1;
      const cls = NEEDS[f].cls;
      for (let j = 0; j < F * K; j++) {
        if (gh.w[j] <= .05) continue;
        const need = (j / K) | 0;
        if (NEEDS[need].cls !== cls) continue;
        const o = this.markers[gh.m[j]];
        const d = said < 0 ? (o === x ? 0 : 1) : gh.f[j] < 0 ? 1 : gh.f[j] === said ? 0 : this.far(said, gh.f[j]);
        if (d < bd) { bd = d; guess = need; }
      }
      // a helper never met before can still be worked out, if its word is known
      ok = guess === f || (guess < 0 && rng.chance(fresh ? .75 : .4));
    }
    if (!L) return ok ? 1 : 2;
    if (ok) {
      if (fresh) this.learn(gs, f, m, said, .6); else if (said !== form) this.learn(gs, f, m, said, .1);
      this.align(gs, f, m, said, .05);
      this.learn(gh, f, m, said, (young ? .2 : .06) * (fresh ? 2 : 1));
      this.align(gh, f, m, said, young ? .1 : .04);
    } else if (at >= 0 && !fresh) {
      gs.w[at] *= .94;
      if (young && rng.chance(.35)) this.learn(gh, f, m, form, .12); // said again, slowly
    }
    return ok ? 1 : 2;
  }

  // --- a year ----------------------------------------------------------------

  year(v) {
    const { rng, i } = this, n = v.people.length, st = this.state(v);
    if (i.year < 8 || n < 4) return;
    const kids = v.people.filter((p) => i.age(p) > 0 && i.age(p) < 16), who = v.people.filter((p) => i.age(p) > 3);
    if (who.length < 2) return;
    let ok = 0, all = 0;
    for (let k = 0; k < n * 4; k++) {
      const s = who[rng.int(who.length)], h = kids.length && rng.chance(.4) ? kids[rng.int(kids.length)] : v.people[rng.int(n)];
      if (s === h) continue;
      const r = this.talk(s, h, v);
      if (i.age(h) > 7) { all++; if (r === 1) ok++; }
    }
    st.heard.push(i.year, all ? ok / all : 0);
    this.settle(v, st);
    this.level(v, st);
  }

  // What do most people do, and is it still a word?
  settle(v, st) {
    const { i } = this, talkers = v.people.filter((p) => i.age(p) > 6 && p.gram);
    if (!talkers.length) return;
    for (let f = 0; f < F; f++) {
      const count = new Map(), shapes = new Map();
      for (const p of talkers) {
        const b = this.pick(p.gram, f);
        if (b < 0) continue;
        const m = p.gram.m[b];
        count.set(m, (count.get(m) || 0) + 1);
        const key = m + ':' + p.gram.f[b];
        shapes.set(key, (shapes.get(key) || 0) + 1);
      }
      let m = 0, k = 0;
      for (const [a, b] of count) if (b > k || (b === k && a < m)) { k = b; m = a; }
      const t = st.top[f], was = t.length ? t[t.length - 2] : 0;
      if (was && k <= (count.get(was) || 0)) { m = was; k = count.get(was); }
      const share = k / talkers.length;
      if (share < .4) m = 0;
      if (m !== was) {
        const o = this.markers[was];
        if (o && o.end < 0) { o.end = i.year; o.why = o.why || (m ? 'replaced' : 'faded'); if (o.bound >= 0 && o.why === 'replaced') this.event('replaced', { v: v.id, m: was, by: m }); }
        t.push(i.year, m, share);
        st.ready[f] = 0;
        if (m) { this.markers[m].end = -1; if (share > .4 && !this.markers[m].from && !this.markers[m].track.length) this.event('helper', { v: v.id, m }); }
      }
      if (!m) continue;
      const x = this.markers[m];
      if (x.bound >= 0) continue;
      let shape = -1, sk = 0;
      for (const [key, c] of shapes) { const [a, b] = key.split(':'); if (+a === m && c > sk) { sk = c; shape = +b; } }
      const s = this.forms.get(shape), last = x.track[x.track.length - 1];
      if (!last || !same(last.c, s)) {
        const sh = st.shift, by = last && sh && sh.y >= i.year - 1 && last.c.some(isV) && same(applyRule(sh.rule, last.c, v.stress), s);
        this.note(x, by ? sh.y : i.year, s, s, by ? sh.id : last ? 'worn' : 'word');
      }
      // It is an ending once it could not be a word, or nobody could tell which word it was.
      const src = x.src && v.lexemes.has(x.src) ? i.segs(x.src) : null;
      const leaning = s.length <= 3 && syllables(s) <= 1 && share > .6 && (!sayable(s) || !src || formDistance(s, src) > .5);
      st.ready[f] = leaning ? st.ready[f] + 1 : 0;
      if (st.ready[f] >= 12) this.bind(v, x, s);
    }
  }

  bind(v, x, s) {
    x.bound = this.i.year; x.afterV = s.slice(); x.afterC = s.slice();
    this.note(x, this.i.year, s, s, 'joined');
    for (const p of v.people) {
      if (!p.gram) continue;
      const g = p.gram; let w = 0;
      for (let j = x.need * K, e = j + K; j < e; j++) if (g.m[j] === x.id) { w = Math.max(w, g.w[j]); g.w[j] = 0; }
      if (w > 0) this.learn(g, x.need, x.id, -1, w);
    }
    this.event('ending', { v: v.id, m: x.id });
  }

  // Children who seldom hear an odd form make the regular one instead.
  level(v, st) {
    for (const [key, o] of st.odd) {
      const l = Math.floor(key / F);
      if (!v.lexemes.has(l)) { st.odd.delete(key); this.closeOdd(o, 'word lost'); continue; }
      const h = CONCEPTS[o.c].freq * NEEDS[o.need].freq / 6;
      const next = Math.min(1, o.share * 1.15) * h / (h + .8);
      o.share += .035 * (next - o.share) + (this.rng.float() - .5) * .02;
      if (o.share < .5) { st.odd.delete(key); st.sound.clear(); this.closeOdd(o, 'levelled'); }
    }
  }

  closeOdd(o, why) { o.end = this.i.year; o.why = why; }

  // --- when the sounds move --------------------------------------------------

  // The village's word for a thing; on its very first day, the one it brought along.
  word(v, c) {
    const q = v.top[c];
    let l = q.length ? q[q.length - 2] : 0;
    if (!q.length && v.parent >= 0) { const o = this.i.villages[v.parent].top[c]; l = o.length && o[o.length - 2] ? v.byCog.get(this.i.lexemes[o[o.length - 2]].cog) || 0 : 0; }
    return v.lexemes.has(l) ? l : 0;
  }

  // Called just before a sound change goes through a village's words.
  before(v, rule) {
    const st = this.of[v.id];
    if (!st) return null;
    const rows = [], seen = new Set();
    for (let f = 0; f < F; f++) {
      const t = st.top[f], x = this.markers[t.length ? t[t.length - 2] : 0];
      const on = x && x.bound >= 0;
      for (const c of hosts(f)) {
        const l = this.word(v, c);
        if (!l || seen.has(l * F + f)) continue;
        seen.add(l * F + f);
        const o = st.odd.get(l * F + f);
        if (!on && !o) continue;
        const full = o ? o.form : this.regular(v, this.i.segs(l), x);
        rows.push({ f, c, l, o, x: on ? x : null, full: applyRule(rule, full, v.stress) });
      }
    }
    return rows;
  }

  after(v, rule, rows, change) {
    const { i } = this, st = this.of[v.id];
    if (!st) return;
    // helpers that are still words change as words do
    st.shift = { y: i.year, id: change, rule };
    const moved = new Map();
    const move = (form) => { if (!moved.has(form)) { const s = this.forms.get(form), o = s.some(isV) ? applyRule(rule, s, v.stress) : s; moved.set(form, o.length ? this.forms.id(o) : form); } return moved.get(form); };
    for (const p of v.people) if (p.gram) for (let j = 0; j < F * K; j++) if (p.gram.w[j] > 0 && p.gram.f[j] >= 0) p.gram.f[j] = move(p.gram.f[j]);
    st.sound.clear();
    if (!rows) return;
    for (let f = 0; f < F; f++) {
      const mine = rows.filter((r) => r.f === f), x = mine.find((r) => r.x)?.x;
      if (x) {
        const tally = [new Map(), new Map()];
        for (const r of mine) {
          if (r.o) continue;
          const stem = i.segs(r.l), n = stem.length, J = r.full, after = x.side === 'after';
          if (J.length < n) continue;
          const rest = after ? J.slice(n) : J.slice(0, J.length - n), part = after ? J.slice(0, n) : J.slice(J.length - n);
          const t = tally[isV(after ? stem[n - 1] : stem[0]) ? 0 : 1], k = rest.join();
          t.set(k, (t.get(k) || 0) + (same(part, stem) ? 1 : .4)); // a stem that has shifted is weaker evidence
        }
        const most = (t, old) => { let b = null, k = 0; for (const [a, c] of t) if (c > k) { k = c; b = a; } return b === null ? old : b === '' ? [] : b.split(',').map(Number); };
        const a = most(tally[0], x.afterV), b = most(tally[1], x.afterC);
        if (!same(a, x.afterV) || !same(b, x.afterC)) { x.afterV = a; x.afterC = b; this.note(x, i.year, a, b, change); }
      }
      for (const r of mine) {
        const stem = i.segs(r.l), key = r.l * F + f, plain = x ? this.regular(v, stem, x) : stem;
        if (same(r.full, plain)) { if (r.o) { st.odd.delete(key); this.closeOdd(r.o, 'fell in line'); } continue; }
        if (r.o) { if (!same(r.o.form, r.full)) { r.o.form = r.full; r.o.track.push(i.year, r.full); } } else {
          const o = { v: v.id, l: r.l, c: r.c, need: f, m: r.x.id, form: r.full, share: 1, since: i.year, end: -1, why: '', change, track: [i.year, r.full] };
          st.odd.set(key, o); st.oddLog.push(o);
        }
      }
      if (x && !x.afterV.length && !x.afterC.length) {
        x.end = i.year; x.why = 'worn away';
        st.top[f].push(i.year, 0, 0);
        for (const p of v.people) if (p.gram) for (let j = f * K; j < f * K + K; j++) if (p.gram.m[j] === x.id) p.gram.w[j] = 0;
        this.event('lost', { v: v.id, m: x.id, change, odd: mine.filter((r) => st.odd.has(r.l * F + f)).length });
      }
    }
  }

  // --- people on the move ----------------------------------------------------

  // A new village takes its grammar with it.
  split(v, u, group) {
    const st = this.of[v.id];
    if (!st) return;
    const nu = this.state(u), map = new Map(), lex = new Map();
    for (const l of u.lexemes) { const x = this.i.lexemes[l]; if (x.how === 'inherited') lex.set(x.from[0], l); }
    const carry = (m) => {
      if (!map.has(m)) {
        const x = this.markers[m], y = this.make(u, x.need, x.src, m);
        y.src = lex.get(x.src) || 0;
        if (x.track.length) y.track.push({ ...x.track[x.track.length - 1], y: this.i.year, how: 'carried' });
        map.set(m, y.id);
      }
      return map.get(m);
    };
    for (const p of group) if (p.gram) for (let j = 0; j < F * K; j++) if (p.gram.w[j] > .03) p.gram.m[j] = carry(p.gram.m[j]); else p.gram.w[j] = 0;
    for (const [key, o] of st.odd) {
      const l = lex.get(Math.floor(key / F));
      if (!l || o.share < .7) continue;
      const q = { ...o, v: u.id, l, share: o.share, from: o, track: [this.i.year, o.form] };
      nu.odd.set(l * F + o.need, q); nu.oddLog.push(q);
    }
    for (let f = 0; f < F; f++) { const t = st.top[f], m = t.length ? t[t.length - 2] : 0; if (m && map.has(m)) nu.top[f].push(this.i.year, map.get(m), t[t.length - 1]); }
  }

  // Someone who marries out keeps what the new place shares, and learns the rest.
  move(p, b) {
    if (!p.gram) return;
    const st = this.state(b), g = p.gram;
    for (let j = 0; j < F * K; j++) {
      if (g.w[j] <= 0) continue;
      const f = (j / K) | 0, t = st.top[f], y = this.markers[t.length ? t[t.length - 2] : 0], x = this.markers[g.m[j]];
      if (y && y.root === x.root && (y.bound >= 0) === (g.f[j] < 0)) g.m[j] = y.id; else g.w[j] = 0;
    }
  }
}
