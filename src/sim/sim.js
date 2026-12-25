// The island, year by year.
//
// Nobody in here is told what a word should be. Each person carries a private
// lexicon: for every idea, up to four words and how strongly they believe in
// each. They talk in pairs. If the listener picks out what the speaker meant,
// both believe a little more in that word and a little less in its rivals. If
// not, the speaker points, and the listener learns something, though not always
// what was intended. Everything else (agreement, dialects, loanwords, dead
// languages) is what happens when that goes on for a thousand years.

import { Rng } from './rng.js';
import { makeWorld } from './world.js';
import { Grammar } from './grammar.js';
import { Kinds } from './kinds.js';
import { Songs } from './songs.js';
import { CONCEPTS, CI, CORE, N, INVENTIONS } from './concepts.js';
import {
  SEG, ID, Forms, parse, isV, syllables, sayable, stressIndex, formDistance, applyRule, RULES, ruleTouches, nuclei,
} from './phonology.js';

export const K = 4;             // rival words a person can hold for one idea
const CENSUS = 5;               // years between counts of who says what
export const END = 1200;

const FORM_CACHE = new Map();
const Sounds = {
  ma: ['m a m a', 'm a', 'a m a', 'n a n a', 'm e m e'], pa: ['p a p a', 't a t a', 'b a b a', 'a p a', 'd a d a'],
  sh: ['ʃ u a', 's u s a', 'ʃ a', 's o a', 'h u ʃ a'], hu: ['h u', 'h u a', 'w u', 'f u', 'h u h u'],
  pt: ['p i t i', 't i p i', 'p u t u', 't a p a'], br: ['g u r u', 'b u r u', 'd u r u m', 'b r u', 'r u m u'],
  zz: ['z u z u', 'z i', 'm z u', 'z u m', 'b u z u'], tw: ['t i w i', 's i r i', 'p i p i', 't i l i', 'w i t i'],
  kr: ['k r a', 'k a r a', 'k r o', 'k r e k', 'g a r a', 'w a k a'], uu: ['h u h u', 'u h u', 'w u l u', 'h o w u', 'u l u'],
  ss: ['s i s', 's i s i', 's u s', 'ʃ i ʃ a'], wf: ['w a w', 'w u w u', 'h a w', 'b a w u', 'g a w'],
  mh: ['m e m e', 'b e', 'm e k e', 'b e h e'], ha: ['h a h a', 'k a k a', 'h e h e', 'h i h a'], du: ['d u m', 't u m a', 'd u d u', 'd u m d u m', 't u m t u'],
};

const SHAPES = [
  // [english with slots, slot fillers, order-sensitive roles]
  { en: 'The {0} {1:v} the {2}.', slots: ['tide sea river wind snow fog ash night stone root moon forest smoke winter', 'remember forget give eat hold know hear bind drink seek', 'name path child house boat fire bone word mountain heron island stone star'], roles: 'SVO' },
  { en: 'The {0} does not {1} the {2}.', slots: ['tide sea river wind snow night stone root moon fire heron dog child boat', 'remember forget eat hold know hear bind fear seek', 'name path house fire bone word mountain island stone star winter song drum'], roles: 'SVO', neg: true },
  { en: 'The {0} waits for the {2}.', slots: ['heron stone boat child wolf winter root seed door dog', 'wait', 'tide moon rain morning summer fish song ancestor stranger river'], roles: 'SVO' },
  { en: '{0:A} is the {1}’s {2}.', slots: ['grief love fear anger joy story song debt luck peace time name secret death sleep', 'heart night sea child fire house tongue mother mountain stranger', 'river winter tide stone door root dog shell salt ash lamp honey shadow seed bone breath'], roles: 'EQ' },
  { en: 'No {0}, no {1}.', slots: ['salt root rain mother fire reed path wolf grief seed breath smoke river', 'sea tree river child ash song house forest love flower word hearth fish'], roles: 'NO' },
  { en: '{0:A} {1}, {2} {3}.', slots: ['small old empty new heavy sweet', 'fire boat house word hand mouth stone river', 'big new cold black good red', 'smoke sea wind song heart winter grief tide'], roles: 'QQ' },
].map((s) => ({ ...s, slots: s.slots.map((x) => x.split(' ').map((y) => CI[y]).filter((y) => y !== undefined)) }));
export { SHAPES };

export class Island {
  constructor(seed, options = {}) {
    this.seed = seed;
    this.opt = { contact: 1, soundChange: 1, learning: 1, innovation: 1, grammar: 1, kinds: 1, songs: 1, ...options };
    this.rng = new Rng(seed + '/life');
    this.world = makeWorld(seed);
    this.year = 0;
    this.past = 0;
    this.forms = new Forms();
    this.cur = [0];               // lexeme id -> form as spoken now in its village
    this.lexV = [-1];             // lexeme id -> village
    this.lexemes = [null];
    this.people = [];
    this.villages = [];
    this.changes = [];
    this.events = [];
    this.proverbs = [];
    this.places = [];
    this.languages = [];
    this.said = [];               // a sample of real utterances, for listening in
    this.matrixAt = [];           // distances between villages, every 25 years
    this.lostSpeakers = [];
    this.blocked = new Set();
    this.boats = false;
    this.travel = this.world.costs();
    this.tech = new Map();
    this.hold = Infinity;          // a year to wait at, for somebody to arrive
    this.visit = null;             // somebody from outside, see visit.js
    this.scratch = new Float64Array(SEG.length);
    this.grammar = this.opt.grammar ? new Grammar(this) : null;
    this.kinds = this.opt.kinds ? new Kinds(this) : null;
    this.songs = this.opt.songs ? new Songs(this) : null;
    this.start();
  }

  get done() { return this.year >= END; }

  event(type, data) { this.events.push({ y: this.year, type, ...data }); }

  // --- beginnings ---------------------------------------------------------

  start() {
    const { rng, world } = this;
    const shore = world.sites.filter((s) => s.mass === world.main && s.env.sea > .55);
    const pool = shore.length ? shore : world.sites.filter((s) => s.mass === world.main);
    pool.sort((a, b) => b.cap + b.env.river * 20 - a.cap - a.env.river * 20 || a.id - b.id);
    const v = this.makeVillage(pool[0], null);
    v.stress = rng.chance(.6) ? 'penult' : rng.chance(.7) ? 'initial' : 'final';
    v.headFirst = rng.chance(.45);
    v.order = ['SOV', 'SVO', 'VSO'][rng.weighted([45, 42, 10])];
    v.taboo = rng.chance(.3);
    for (let i = 0; i < 26; i++) {
      const p = this.makePerson(v, null, null);
      p.born = -(12 + rng.int(20));
      // Before there is a language each mouth has its own favourite noises.
      p.palette = this.babble();
    }
    this.event('landing', { v: v.id });
    this.prepareVillage(v);
  }

  babble() {
    const { rng } = this;
    const pick = (test, n) => {
      const w = SEG.map((s) => (test(s) ? s.ease * s.ease : 0)), out = [];
      while (out.length < n) { const i = rng.weighted(w); out.push(i); w[i] = 0; }
      return out;
    };
    return { C: pick((s) => !s.v, 7), V: pick((s) => s.v, 3), coda: rng.float() * .3 };
  }

  makeVillage(site, parent) {
    const v = {
      id: this.villages.length, site: site.id, parent: parent ? parent.id : -1, founded: this.year, ended: -1,
      people: [], lexemes: new Set(), byCog: new Map(), active: [], done: [], stress: 'penult', order: 'SOV', headFirst: false, taboo: false,
      tech: new Set(), mood: new Float64Array(N), clash: new Set(), senses: new Map(), cdf: new Float64Array(N), pop: [], heard: [], top: [], names: [], name: -1, lang: -1, nameTries: 0,
      loans: new Map(), counts: new Float64Array(SEG.length), coda: 0, cluster: 0, census: [],
    };
    for (let c = 0; c < N; c++) v.top.push([]); // [year, lexeme, share, ...]
    this.villages.push(v);
    return v;
  }

  makePerson(v, a, b) {
    const { rng } = this;
    const p = {
      id: this.people.length, born: this.year, died: -1, v: v.id, home: v.id, parents: a ? [a.id, b ? b.id : -1] : null, name: -1, nameLex: null, coined: 0,
      lex: new Int32Array(N * K), wt: new Float32Array(N * K), bits: 0, spouse: -1, charm: .6 + rng.float() * .9, palette: null, old: null, kids: 0, gram: null, kinds: null, songs: null,
    };
    this.people.push(p);
    v.people.push(p);
    if (a) {
      a.kids++; if (b) b.kids++;
      const src = rng.chance(.5) || !b ? a : b;
      if (src.v === v.id) p.bits = src.bits;
    }
    return p;
  }

  age(p) { return this.year - p.born; }

  // --- words --------------------------------------------------------------

  makeLexeme(v, segs, how, extra) {
    const id = this.lexemes.length, form = this.forms.id(segs);
    const x = { id, v: v.id, cog: id, root: id, from: null, how, year: this.year, by: -1, c: -1, forms: [this.year, form, -1], end: -1, keep: false, ...extra };
    this.lexemes.push(x);
    this.cur.push(form);
    this.lexV.push(v.id);
    v.lexemes.add(id);
    if (!v.byCog.has(x.cog)) v.byCog.set(x.cog, id);
    this.countSegs(v, segs, 1);
    return id;
  }

  segs(lexeme) { return this.forms.get(this.cur[lexeme]); }

  countSegs(v, segs, d) {
    for (const s of segs) v.counts[s] += d;
    if (!isV(segs[segs.length - 1])) v.coda += d;
    for (let i = 1; i < segs.length; i++) if (!isV(segs[i]) && !isV(segs[i - 1])) { v.cluster += d; break; }
  }

  setForm(v, id, segs, change) {
    const old = this.segs(id), form = this.forms.id(segs);
    if (form === this.cur[id]) return false;
    this.countSegs(v, old, -1);
    this.countSegs(v, segs, 1);
    this.cur[id] = form;
    const f = this.lexemes[id].forms;
    if (f[f.length - 3] === this.year && change === -1) { f[f.length - 2] = form; } else f.push(this.year, form, change);
    return true;
  }

  best(p, c) {
    let b = 0, w = .05;
    for (let i = c * K, e = i + K; i < e; i++) if (p.wt[i] > w) { w = p.wt[i]; b = p.lex[i]; }
    return b;
  }

  learn(p, c, lexeme, w) {
    const base = c * K;
    let low = base, lw = 2;
    for (let i = base; i < base + K; i++) {
      if (p.lex[i] === lexeme && p.wt[i] > 0) { if (p.wt[i] < w) p.wt[i] = w; else p.wt[i] += (1 - p.wt[i]) * w * .3; return; }
      if (p.wt[i] < lw) { lw = p.wt[i]; low = i; }
    }
    if (lw < w || lw < .1) { p.lex[low] = lexeme; p.wt[low] = w; }
  }

  align(p, c, lexeme, up) {
    for (let i = c * K, e = i + K; i < e; i++) {
      const w = p.wt[i];
      if (w <= 0) continue;
      if (p.lex[i] === lexeme) p.wt[i] = w + (1 - w) * up;
      else p.wt[i] = w < .02 ? 0 : w * (1 - up * .7);
    }
  }

  // A brand new noise.
  coin(p, v, c) {
    const { rng } = this;
    const sound = CONCEPTS[c].sound;
    if (sound && rng.chance(.55)) return { segs: this.nativize(parse(rng.pick(Sounds[sound])), v), how: 'echo' };
    const live = [...v.lexemes];
    if (live.length > 45 || !p.palette) {
      // By now there are words to sound like: graft the head of one to the tail of another.
      const segs = this.graft(live, rng);
      if (segs) return { segs, how: 'coined' };
    }
    const pal = p.palette || (p.palette = this.babble());
    for (;;) {
      const n = rng.weighted([12, 66, 22]) + 1, out = [];
      for (let i = 0; i < n; i++) {
        if (i || !rng.chance(.12)) out.push(rng.pick(pal.C));
        out.push(rng.pick(pal.V));
        if (rng.chance(i === n - 1 ? pal.coda : pal.coda * .4)) out.push(rng.pick(pal.C));
      }
      if (sayable(out)) return { segs: out, how: 'coined' };
    }
  }

  graft(live, rng) {
    for (let t = 0; t < 30 && live.length > 4; t++) {
      const a = this.segs(rng.pick(live)), b = this.segs(rng.pick(live));
      const na = nuclei(a), nb = nuclei(b);
      const cut = na[0], cut2 = nb[nb.length > 1 && rng.chance(.7) ? nb.length - 2 : nb.length - 1];
      const out = [...a.slice(0, cut), ...b.slice(cut2)];
      if (out.length < 6 && rng.chance(.35)) out.unshift(...a.slice(0, cut + 1));
      if (out.length >= 2 && out.length <= 7 && sayable(out) && (syllables(out) > 1 || rng.chance(.4))) return out;
    }
    return null;
  }

  // Bend foreign sounds to the ones this village already has.
  nativize(segs, v) {
    const total = v.lexemes.size;
    if (total < 40) return segs;
    const out = [];
    for (const s of segs) {
      if (v.counts[s] >= 2) { out.push(s); continue; }
      let best = s, bd = 9;
      for (let t = 0; t < SEG.length; t++) {
        if (v.counts[t] < 2 || SEG[t].v !== SEG[s].v) continue;
        const d = formDistance([s], [t]);
        if (d < bd) { bd = d; best = t; }
      }
      out.push(best);
    }
    if (v.coda / total < .06 && !isV(out[out.length - 1])) {
      let bv = ID.a, bc = -1;
      for (const x of ['i', 'u', 'a', 'e', 'o']) if (v.counts[ID[x]] > bc) { bc = v.counts[ID[x]]; bv = ID[x]; }
      out.push(this.forms && SEG[nuclei(out).length ? out[nuclei(out).pop()] : bv].long ? bv : (nuclei(out).length ? out[nuclei(out).pop()] : bv));
    }
    if (v.cluster / total < .06) {
      for (let i = 1; i < out.length; i++) if (!isV(out[i]) && !isV(out[i - 1])) { const nv = out.find(isV); out.splice(i, 0, nv ?? ID.a); }
    }
    return sayable(out) ? out : segs;
  }

  fuse(a, b, v) {
    const trim = (s) => {
      if (s.length <= 5) return s;
      const n = nuclei(s);
      return n.length > 2 ? s.slice(0, n[2]) : s;
    };
    let x = trim(a).slice(), y = trim(b);
    if (x.length > 2 && isV(x[x.length - 1]) && isV(y[0]) && nuclei(x).length > 1) x.pop();
    let out = [...x, ...y];
    if (out[x.length - 1] === out[x.length] && !isV(out[x.length])) out.splice(x.length, 1);
    if (!sayable(out)) {
      const nv = x.find(isV);
      out = [...x, SEG[nv].v ? nv : ID.a, ...y];
      if (!sayable(out)) out = [...x.slice(0, nuclei(x).pop() + 1), ...y];
    }
    return sayable(out) ? out : null;
  }

  // The speaker has an idea and no word for it (or is tired of the one there is).
  invent(p, v, c, fresh = false) {
    const { rng } = this, C = CONCEPTS[c];
    const known = v.lexemes.size;
    const has = (x) => { const l = this.best(p, x); return l && this.lexV[l] === v.id ? l : 0; };
    let want = rng.weighted([known > 50 ? 2.6 : 4, C.compounds.length ? 4.5 : 1.2, C.near.length ? (C.point < .5 ? 4 : 1.6) : 0]);
    if (want === 2) { // stretch a neighbouring word
      const w = C.near.map((n) => { const l = has(n.c), k = l ? v.senses.get(l) || 1 : 0; return l ? n.w / (k * k * k) : 0; });
      const i = rng.weighted(w);
      if (i >= 0) {
        const l = has(C.near[i].c);
        if (!fresh || l !== this.best(p, c)) {
          this.learn(p, c, l, .35);
          if (!this.lexemes[l].spread) this.lexemes[l].spread = [];
          this.lexemes[l].spread.push(this.year, c, p.id);
          return l;
        }
      }
      want = 1;
    }
    if (want === 1) { // join two
      const recipes = C.compounds.filter(([a, b]) => has(a) && has(b));
      let r = recipes.length ? rng.pick(recipes) : null;
      if (!r && C.near.length > 1) {
        const [a, b] = [rng.pick(C.near).c, rng.pick(C.near).c];
        if (a !== b && has(a) && has(b)) r = [a, b];
      }
      if (r) {
        const la = has(r[0]), lb = has(r[1]);
        const [x, y] = v.headFirst ? [lb, la] : [la, lb];
        const segs = x !== y ? this.fuse(this.segs(x), this.segs(y), v) : null;
        if (segs) {
          const id = this.makeLexeme(v, segs, 'compound', { from: [x, y], parts: v.headFirst ? [r[1], r[0]] : r, by: p.id, c });
          this.learn(p, c, id, .35);
          p.coined++;
          return id;
        }
      }
    }
    // Try a few noises and prefer one that does not already mean something.
    let made = this.coin(p, v, c);
    for (let t = 0; t < 4 && known > 20; t++) {
      const f = this.forms.id(made.segs);
      let clash = false;
      for (let i = 0; i < p.lex.length; i++) if (p.wt[i] > .1 && this.cur[p.lex[i]] === f) { clash = true; break; }
      if (!clash) break;
      made = this.coin(p, v, c);
    }
    const id = this.makeLexeme(v, made.segs, made.how, { by: p.id, c });
    this.learn(p, c, id, .35);
    p.coined++;
    return id;
  }

  // A foreign word, on its way into this village's mouth.
  adopt(v, lexeme) {
    if (this.lexV[lexeme] === v.id) return lexeme;
    const known = v.loans.get(lexeme);
    if (known && v.lexemes.has(known)) return known;
    const src = this.lexemes[lexeme], segs = this.segs(lexeme);
    const kin = v.byCog.get(src.cog);
    if (kin && v.lexemes.has(kin) && formDistance(segs, this.segs(kin)) < .42) { v.loans.set(lexeme, kin); return kin; }
    const id = this.makeLexeme(v, this.nativize(segs, v), 'borrowed', { cog: lexeme, root: src.root, from: [lexeme], c: src.c });
    v.byCog.set(this.lexemes[id].cog, id);
    v.loans.set(lexeme, id);
    return id;
  }

  // --- talking ------------------------------------------------------------

  prepareVillage(v) {
    const env = this.world.sites[v.site].env, t = this.year - this.villages[0].founded;
    let sum = 0;
    for (let c = 0; c < N; c++) {
      const C = CONCEPTS[c];
      let w = C.freq;
      if (C.where) w *= .04 + Math.min(1, env[C.where] * 1.3);
      if (C.cls === 't') w = v.tech.has(c) ? w * 1.2 : 0;
      if (C.cls === 'a') w *= Math.min(1, .02 + t / 60);
      if (C.id === 'ancestor' || C.id === 'elder') w *= Math.min(1, t / 40);
      if (v.mood[c] > 0) { w += v.mood[c]; v.mood[c] *= .55; if (v.mood[c] < .2) v.mood[c] = 0; }
      sum += w;
      v.cdf[c] = sum;
    }
    v.total = sum;
    v.kids = v.people.filter((p) => this.year - p.born < 16 && this.year - p.born > 0);
  }

  topic(v) {
    const r = this.rng.float() * v.total, cdf = v.cdf;
    let lo = 0, hi = N - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] > r) hi = m; else lo = m + 1; }
    return lo;
  }

  talk(s, h, v, log) {
    const { rng } = this;
    const c = this.topic(v), sAge = this.year - s.born;
    let word = 0, bw = .05;
    const base = c * K;
    for (let i = base; i < base + K; i++) if (s.wt[i] > bw) { bw = s.wt[i]; word = s.lex[i]; }
    let made = 0;
    if (!word) {
      const theirs = this.best(h, c); // "what do you call that?"
      if (theirs && this.opt.learning) { this.learn(s, c, this.adopt(v, theirs), sAge < 16 ? .4 : .25); return 0; }
      if (sAge < 6 || s.guest || !rng.chance(.4)) return 0; // a stranger's only new words are the ones they chose
      word = this.invent(s, v, c);
      made = 1;
    } else if (sAge > 11 && !s.guest && rng.float() < (v.clash.has(word) ? .08 : .009) * this.opt.innovation / (CONCEPTS[c].freq + (IS_CORE[c] ? 6 : 0))) {
      word = this.invent(s, v, c, true);
      made = 1;
    }
    // What might be meant here? The thing itself, something else in view, and
    // often enough something related.
    const d1 = this.topic(v);
    const d2 = rng.chance(.4) ? CONCEPTS[c].kinC[rng.int(CONCEPTS[c].kinC.length)] : c;
    return this.exchange(s, h, v, c, word, made, d1, d2, log);
  }

  // One word said, and what the other makes of it: s says `word` for c while d1
  // and d2 might also be meant. A visitor's words go through here like anyone's.
  exchange(s, h, v, c, word, made, d1, d2, log) {
    const { rng, cur } = this, form = cur[word], base = c * K, hAge = this.year - h.born;
    let guess = -1, g = .04;
    for (let i = base; i < base + K; i++) if (h.wt[i] > g && cur[h.lex[i]] === form) { g = h.wt[i]; guess = c; }
    if (d1 !== c) for (let i = d1 * K, e = i + K; i < e; i++) if (h.wt[i] > g && cur[h.lex[i]] === form) { g = h.wt[i]; guess = d1; }
    if (d2 !== c) for (let i = d2 * K, e = i + K; i < e; i++) if (h.wt[i] > g && cur[h.lex[i]] === form) { g = h.wt[i]; guess = d2; }

    const L = this.opt.learning, young = hAge < 16;
    let ok = 0;
    if (guess === c) {
      ok = 1;
      const same = this.adopt(v, word);
      if (L) { this.align(s, c, word, .04); this.align(h, c, same, young ? .12 : .05); }
    } else if (L) {
      if (guess >= 0) {
        // A real confusion. The word loses a little credit on both sides.
        for (let i = base; i < base + K; i++) if (s.lex[i] === word) s.wt[i] *= .86;
        for (let i = guess * K, e = i + K; i < e; i++) if (cur[h.lex[i]] === form) h.wt[i] *= .97;
        v.muddles++;
      }
      let meant = c;
      const C = CONCEPTS[c];
      if (rng.float() > .93 + .07 * C.point && C.kin.length) meant = C.kinC[rng.weighted(C.kinW)]; // pointed at, and misread
      const already = this.best(h, meant);
      const z = appeal(word, meant);
      if (young || !already || rng.chance(.3 * s.charm * z)) this.learn(h, meant, this.adopt(v, word), !already ? .3 : (young ? .24 : .15) * z);
    }
    this.guess = guess;
    if (v.active.length && (s.bits !== h.bits)) this.catchAccent(s, h, v, young);
    if (log) this.said.push(this.year, v.id, s.id, h.id, form, c, made ? 2 : ok, word);
    return made && !ok ? 3 : ok ? 1 : 2;
  }

  catchAccent(s, h, v, young) {
    const diff = s.bits ^ h.bits;
    const p = (young ? .09 : .02) * s.charm;
    for (let j = 0; j < v.active.length; j++) {
      const m = 1 << v.active[j].slot;
      if (!(diff & m)) continue;
      const on = (s.bits & m) !== 0;
      if (this.rng.float() < p * (on ? 1.12 : 1)) h.bits ^= m;
    }
  }

  // Someone from one village tries to make themselves understood in another.
  meet(s, h) {
    const { rng } = this, vs = this.villages[s.v], vh = this.villages[h.v];
    const c = this.topic(rng.chance(.5) ? vs : vh);
    const word = this.best(s, c);
    if (!word) return;
    const mine = this.best(h, c);
    if (mine && formDistance(this.segs(word), this.segs(mine)) < .45) return;
    const craft = CONCEPTS[c].cls === 't';
    const prestige = Math.min(2, vs.people.length / Math.max(8, vh.people.length));
    const p = mine ? (craft ? .1 : CORE_SET.has(c) ? .022 : .05) * prestige : .75;
    if (rng.chance(p)) {
      const l = this.adopt(vh, word);
      this.learn(h, c, l, mine ? .55 : .5);
      // novelties get repeated at home
      for (let i = 0; i < 4; i++) { const q = rng.pick(vh.people); if (this.age(q) > 4) this.learn(q, c, l, mine ? .2 : .4); }
    }
  }

  // --- a year -------------------------------------------------------------

  step() {
    if (this.done) return false;
    const y = this.unfold();
    while (!y.next().done);
    return true;
  }

  // The same thing in small pieces: works for about `ms` and picks up next time
  // where it left off. `past` is the last year that is finished.
  advance(ms) {
    const until = performance.now() + ms;
    while (performance.now() < until) {
      if (!this.under) { if (this.done || this.year >= this.hold) return false; this.under = this.unfold(); }
      if (this.under.next().done) this.under = null;
    }
    return true;
  }

  * unfold() {
    this.year++;
    const { rng, year } = this;
    const live = this.villages.filter((v) => v.ended < 0);
    for (const v of live) {
      this.lives(v);
      if (v.ended >= 0) continue;
      this.prepareVillage(v);
      const n = v.people.length;
      v.muddles = 0;
      const rounds = n * (year < 4 ? 90 : year < 12 ? 50 : 24);
      const logs = year < 6 ? 60 : year < 40 ? 16 : 5;
      const every = Math.max(1, Math.floor(rounds / logs));
      let ok = 0, all = 0;
      const speakers = v.people.filter((p) => this.age(p) >= 2);
      if (speakers.length < 2) { v.heard.push(0); v.pop.push(n); continue; }
      for (let i = 0; i < rounds; i++) {
        const s = speakers[rng.int(speakers.length)];
        let h = v.kids.length && rng.chance(.45) ? v.kids[rng.int(v.kids.length)] : v.people[rng.int(n)];
        if (h === s) continue;
        const r = this.talk(s, h, v, i % every === 0);
        if (r && this.age(h) > 7 && this.age(s) > 7) { all++; if (r === 1) ok++; }
      }
      v.heard.push(all ? ok / all : 0);
      v.pop.push(n);
      yield;
    }
    if (this.grammar) for (const v of live) if (v.ended < 0) { this.grammar.year(v); yield; }
    if (this.kinds) { for (const v of live) if (v.ended < 0) { this.kinds.year(v); yield; } this.kinds.contacts(live.filter((v) => v.ended < 0)); }
    if (this.songs) { for (const v of live) if (v.ended < 0) this.songs.year(v); this.songs.contacts(live.filter((v) => v.ended < 0)); yield; }
    const now = this.villages.filter((v) => v.ended < 0);
    if (this.opt.contact) { this.contacts(now); yield; }
    if (this.opt.soundChange) for (const v of now) this.soundChange(v);
    for (const v of now) { this.wear(v); this.naming(v); this.customs(v); }
    this.fortune(now);
    if (year % CENSUS === 0 || year < 12) for (const v of this.villages) if (v.ended < 0) { this.census(v); yield; }
    if (year % 25 === 0) this.classify();
    if (this.visit) this.visit.year();
    this.past = year;
  }

  lives(v) {
    const { rng } = this;
    // deaths
    for (let i = v.people.length - 1; i >= 0; i--) {
      const p = v.people[i], a = this.age(p);
      const q = a < 2 ? .05 : a < 14 ? .007 : a < 45 ? .008 : a < 60 ? .024 : a < 70 ? .06 : a < 82 ? .12 : .28;
      if (rng.chance(q) && !(p.guest && !p.stays)) this.die(p, v);
    }
    // births
    const site = this.world.sites[v.site], n = v.people.length;
    const adults = v.people.filter((p) => { const a = this.age(p); return a >= 18 && a <= 42 && !(p.guest && !p.stays); });
    const room = n < site.cap ? 1 : n < site.cap * 1.2 ? .55 : .15;
    let births = adults.length * .1 * room * (v.fading > 0 ? .3 : 1);
    if (v.fading > 0) v.fading--;
    births = Math.floor(births) + (rng.chance(births - Math.floor(births)) ? 1 : 0);
    for (let i = 0; i < births && adults.length > 1; i++) {
      const a = rng.pick(adults);
      let b = a.spouse >= 0 ? this.people[a.spouse] : null;
      if (!b || b.died >= 0 || b.v !== a.v) {
        const free = adults.filter((q) => q !== a && (q.spouse < 0 || this.people[q.spouse].died >= 0) && !(q.parents && a.parents && q.parents[0] === a.parents[0]) && Math.abs(q.born - a.born) < 14);
        b = free.length ? rng.pick(free) : rng.pick(adults.filter((q) => q !== a));
        if (free.length) { a.spouse = b.id; b.spouse = a.id; }
      }
      this.makePerson(v, a, b);
    }
    if (v.people.length < 7 && this.year - v.founded > 15) this.abandon(v);
  }

  die(p, v, why) {
    p.died = this.year;
    const i = v.people.indexOf(p);
    if (i >= 0) v.people.splice(i, 1);
    v.mood[CI.grief] += 1.2; v.mood[CI.die] += .8; v.mood[CI.death] += .8; v.mood[CI.ancestor] += .5;
    if (p.old) this.lastBreath(p);
    // In some villages the names of the dead may not be said, nor any word that is in them.
    if (v.taboo && p.nameLex && this.age(p) > 40 && this.rng.chance(.02) && !why) {
      const l = p.nameLex[0], x = this.lexemes[l];
      if (x.v === v.id && x.how !== 'name' && v.lexemes.has(l) && this.year > 60) {
        const c = this.meaning(v, l, this.year);
        if (c >= 0 && CONCEPTS[c].cls !== 'g') {
          for (const q of v.people) for (let j = 0; j < N * K; j++) if (q.lex[j] === l) q.wt[j] *= .06;
          this.event('taboo', { v: v.id, p: p.id, l, c, form: this.cur[l] });
        }
      }
    }
    p.lex = p.wt = p.gram = p.kinds = p.songs = null;
    p.palette = null;
  }

  // What does this word chiefly mean, here and now?
  meaning(v, l) {
    let best = -1, by = -1;
    for (let c = 0; c < N; c++) { const t = v.top[c]; if (t.length && t[t.length - 2] === l && t[t.length - 1] > by) { by = t[t.length - 1]; best = c; } }
    return best;
  }

  // --- roads --------------------------------------------------------------

  tie(a, b) {
    const c = this.travel.cost[a.site][b.site];
    const kin = a.parent === b.id || b.parent === a.id ? 1.6 : 1;
    const x = c / 66;
    return kin / (1 + x * x * x);
  }

  contacts(live) {
    const { rng } = this;
    for (const a of live) for (const b of live) {
      if (a === b || a.people.length < 5 || b.people.length < 5) continue;
      const t = this.tie(a, b) * this.opt.contact;
      if (rng.chance(t * .85)) { // a visit from a to b
        const guest = rng.pick(a.people);
        if (this.age(guest) > 12) {
          for (let i = 0; i < 16; i++) {
            const h = rng.pick(b.people);
            if (this.age(h) < 4) continue;
            if (rng.chance(.5)) this.meet(guest, h); else this.meet(h, guest);
          }
          this.carryAccent(a, b, t);
          this.carryCraft(a, b, guest);
        }
      }
      if (rng.chance(t * .1)) { // someone marries out
        const young = a.people.filter((p) => { const g = this.age(p); return g > 15 && g < 28 && (p.spouse < 0); });
        if (young.length && a.people.length > 14) this.move(rng.pick(young), a, b);
      }
    }
  }

  move(p, a, b) {
    a.people.splice(a.people.indexOf(p), 1);
    b.people.push(p);
    p.v = b.id;
    if (this.grammar) this.grammar.move(p, b);
    if (this.kinds) this.kinds.move(p, b);
    p.bits = b.people[this.rng.int(b.people.length)].bits;
    for (let i = 0; i < N * K; i++) {
      if (p.wt[i] <= 0) continue;
      const kin = b.byCog.get(this.lexemes[p.lex[i]].cog);
      if (kin && b.lexemes.has(kin)) p.lex[i] = kin; else p.wt[i] *= .6;
    }
  }

  carryCraft(a, b, guest) {
    for (const c of a.tech) if (!b.tech.has(c) && this.rng.chance(.045)) {
      const need = CONCEPTS[c].where;
      if (need && this.world.sites[b.site].env[need] < .2) continue;
      b.tech.add(c);
      const word = this.best(guest, c);
      if (word) {
        const l = this.adopt(b, word);
        for (const q of b.people) if (this.age(q) > 5 && this.rng.chance(.4)) this.learn(q, c, l, .35);
        this.event('craft', { v: b.id, from: a.id, c, l, form: this.cur[l] });
      } else this.event('craft', { v: b.id, from: a.id, c, l: 0 });
    }
  }

  carryAccent(a, b, t) {
    if (!a.done.length || b.active.length > 4) return;
    const recent = a.done.slice(-3), ch = this.changes[this.rng.pick(recent)];
    if (this.year - ch.done > 70 || !this.rng.chance(.17 * Math.min(1, t * 1.3))) return;
    if (b.done.some((d) => this.changes[d].rule === ch.rule && this.year - this.changes[d].done < 300)) return;
    if (b.active.some((x) => this.changes[x.change].rule === ch.rule)) return;
    if (!this.worthwhile(b, RULES[ch.rule], 1)) return;
    this.beginChange(b, ch.rule, ch.id, Math.max(3, Math.round(b.people.length * .4)));
  }

  // --- sound change -------------------------------------------------------

  // Would this change do anything, and would it leave the language usable?
  worthwhile(v, rule, mercy = 1) {
    if (rule.kind === 'stress') return 1;
    if (!ruleTouches(rule, v.counts)) return 0;
    let hit = 0, n = 0;
    const after = new Map(), before = new Set();
    for (const id of v.lexemes) {
      const x = this.lexemes[id];
      if (x.quiet) continue;
      const s = this.segs(id), o = applyRule(rule, s, v.stress);
      n++;
      if (o !== s) hit++;
      before.add(this.cur[id]);
      const k = this.forms.id(o);
      after.set(k, 1);
    }
    if (hit < 5) return 0;
    const merged = (before.size - after.size) / n; // how many words fall together
    const strain = merged / .035;
    const w = 1 / (1 + strain * strain * strain);
    return w * mercy * Math.min(1, .3 + hit / n * 3);
  }

  soundChange(v) {
    const { rng } = this;
    // finish or bury what is under way
    for (let j = v.active.length - 1; j >= 0; j--) {
      const a = v.active[j], m = 1 << a.slot;
      let k = 0;
      for (const p of v.people) if (p.bits & m) k++;
      const share = k / v.people.length;
      a.track.push(share);
      if (share >= .9) { this.applyChange(v, a.change); this.clearSlot(v, j); } else if (share === 0) {
        this.changes[a.change].dropped = this.year;
        this.clearSlot(v, j);
      }
    }
    if (v.lexemes.size < 70 || v.active.length > 4 || !rng.chance(.06)) return;
    // Someone young says something slightly wrong. Usually nothing comes of it.
    const recent = v.done.slice(-14).map((d) => this.changes[d].rule);
    const w = RULES.map((r) => {
      if (recent.includes(r.id) || v.active.some((a) => this.changes[a.change].rule === r.id)) return 0;
      if (r.tag === 'nok' && v.counts[ID.k] > v.lexemes.size * .02) return 0;
      return r.weight;
    });
    for (let t = 0; t < 4; t++) {
      const r = rng.weighted(w);
      if (r < 0) return;
      const good = this.worthwhile(v, RULES[r]);
      if (good && rng.chance(good * this.opt.soundChange)) { this.beginChange(v, r, -1, 2 + rng.int(3)); return; }
      w[r] = 0;
    }
  }

  beginChange(v, rule, from, seeds) {
    const used = new Set(v.active.map((a) => a.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    if (slot > 7) return;
    const { rng } = this;
    const young = v.people.filter((p) => this.age(p) > 3 && this.age(p) < 24);
    const pool = rng.shuffle(young.length >= seeds ? young : v.people.slice());
    const ch = { id: this.changes.length, rule, v: v.id, start: this.year, done: -1, dropped: -1, by: pool[0] ? pool[0].id : -1, from, hit: 0, had: null };
    this.changes.push(ch);
    for (const p of v.people) p.bits &= ~(1 << slot);
    for (const p of pool.slice(0, seeds)) p.bits |= 1 << slot;
    v.active.push({ change: ch.id, slot, track: [] });
  }

  clearSlot(v, j) {
    const m = ~(1 << v.active[j].slot);
    for (const p of v.people) p.bits &= m;
    this.changes[v.active[j].change].track = v.active[j].track;
    v.active.splice(j, 1);
  }

  applyChange(v, id) {
    const ch = this.changes[id], rule = RULES[ch.rule];
    ch.done = this.year;
    ch.had = new Set();
    for (let i = 0; i < SEG.length; i++) if (v.counts[i] > 0) ch.had.add(i);
    const stress = v.stress, marked = this.grammar && this.grammar.before(v, rule);
    for (const l of v.lexemes) {
      const s = this.segs(l), o = applyRule(rule, s, stress);
      if (o !== s && this.setForm(v, l, o, id)) {
        ch.hit++;
        if (!ch.eg || this.lexemes[ch.eg].quiet) ch.eg = l;
      }
    }
    if (this.grammar) this.grammar.after(v, rule, marked, id);
    if (this.kinds) this.kinds.shift(v, rule, id);
    if (this.songs) this.songs.shift(v, rule);
    v.done.push(id);
    if (v.stress === 'penult' && /loss of final short/.test(rule.name)) v.stress = 'final';
    else if (v.stress === 'final' && this.rng.chance(.12)) v.stress = 'penult';
    else if (this.rng.chance(.05)) v.stress = this.rng.pick(['initial', 'penult']);
    this.event('change', { v: v.id, ch: id });
  }

  // Long words get worn down by use.
  wear(v) {
    const { rng } = this;
    const list = [...v.lexemes];
    for (let t = 0; t < 2; t++) {
      const l = list[rng.int(list.length)];
      if (!l) return;
      const o = this.worn(this.segs(l), v, rng);
      if (o) this.setForm(v, l, o, -2);
    }
  }

  worn(s, v, rng) {
    const n = syllables(s);
    if (n < 3 && s.length < 7) return null;
    if (!rng.chance(n >= 5 ? .8 : n === 4 ? .3 : s.length > 7 ? .2 : .03)) return null;
    const st = stressIndex(s, v.stress), cand = nuclei(s).filter((i, k) => i !== st && k > 0 && i > 0);
    if (!cand.length) return null;
    const i = rng.pick(cand);
    const tries = [[...s.slice(0, i), ...s.slice(i + 1)], [...s.slice(0, i - 1), ...s.slice(i + 1)], [...s.slice(0, i), ...s.slice(i + 2)]];
    return tries.find((q) => sayable(q) && q.length >= 3) || null;
  }

  // --- names, places, sayings ----------------------------------------------

  naming(v) {
    const { rng, year } = this;
    if (year < 2) return;
    for (const p of v.people) {
      if (p.name >= 0 || (this.age(p) < 1 && year > 8)) continue;
      const pool = NAMEY.filter((c) => (this.best(p.parents ? this.elderOf(p) : p, c)));
      if (!pool.length) continue;
      const src = p.parents ? this.elderOf(p) : p;
      const c = pool[rng.weighted(pool.map((x) => { const C = CONCEPTS[x]; const e = C.where ? this.world.sites[v.site].env[C.where] : .6; return e; }))];
      if (c === undefined) continue;
      const l = this.best(src, c);
      if (this.lexV[l] !== v.id) continue;
      p.nameLex = [l]; p.nameC = [c]; p.name = this.cur[l];
      if (rng.chance(.4)) {
        const c2 = rng.pick(['small', 'old', 'new', 'good', 'red', 'white', 'black', 'blue', 'night', 'morning', 'winter', 'summer', 'sea', 'big', 'alone', 'sweet'].map((x) => CI[x]));
        const l2 = this.best(src, c2);
        if (l2 && l2 !== l && c2 !== c && this.lexV[l2] === v.id) {
          const f = v.headFirst ? this.fuse(this.segs(l), this.segs(l2), v) : this.fuse(this.segs(l2), this.segs(l), v);
          if (f && f.length <= 8) { p.nameLex = [l, l2]; p.nameC = [c, c2]; p.name = this.forms.id(f); }
        }
      }
    }
    if (v.name < 0 && year >= 3 && rng.chance(.5)) {
      const env = this.world.sites[v.site].env;
      const words = [];
      const add = (c, w) => { const l = this.common(v, CI[c]); if (l) words.push([CI[c], l, w]); };
      add('sea', env.sea * 2); add('salt', env.sea); add('gull', env.sea); add('shell', env.sea); add('seal', env.sea * .7);
      add('reed', env.marsh * 2.4); add('heron', env.marsh * 2.4); add('frog', env.marsh);
      add('snow', env.mountain * 1.6); add('eagle', env.mountain * 1.4); add('goat', env.mountain); add('stone', env.mountain + .3);
      add('tree', env.forest); add('owl', env.forest); add('deer', env.forest); add('bee', env.forest * .6);
      add('new', v.parent >= 0 ? .9 : 0); add('wind', .3); add('crow', .4); add('red', .2); add('two', .2);
      const heads = [];
      for (const [c, w] of [['water', env.river * 2], ['house', 1], ['hill', .8], ['earth', .6], ['path', .4], ['mouth', env.sea * env.river * 3], ['island', this.world.sites[v.site].mass !== this.world.main ? 5 : 0], ['fire', .5]]) { const l = this.common(v, CI[c]); if (l) heads.push([CI[c], l, w]); }
      const taken = new Set(this.places.map((p) => p.parts.slice().sort().join()));
      for (let t = 0; t < 8 && words.length && heads.length; t++) {
        const a = words[rng.weighted(words.map((x) => x[2]))], b = heads[rng.weighted(heads.map((x) => x[2]))];
        if (!a || !b || a[1] === b[1] || taken.has([a[0], b[0]].sort().join())) continue;
        const f = v.headFirst ? this.fuse(this.segs(b[1]), this.segs(a[1]), v) : this.fuse(this.segs(a[1]), this.segs(b[1]), v);
        if (!f || f.length > 10) continue;
        const l = this.makeLexeme(v, f, 'name', { from: v.headFirst ? [b[1], a[1]] : [a[1], b[1]], parts: v.headFirst ? [b[0], a[0]] : [a[0], b[0]], keep: true, quiet: true });
        v.name = l;
        this.places.push({ kind: 'village', v: v.id, l, year, parts: v.headFirst ? [b[0], a[0]] : [a[0], b[0]], x: this.world.sites[v.site].x, y: this.world.sites[v.site].y });
        this.event('named', { v: v.id, l, parts: [a[0], b[0]], form: this.cur[l] });
        break;
      }
    }
  }

  elderOf(p) {
    const a = p.parents && this.people[p.parents[0]];
    return a && a.died < 0 && a.lex ? a : p;
  }

  // The word most people here use for c, if there is one.
  common(v, c) {
    const t = v.top[c];
    if (t.length && t[t.length - 2] > 0 && v.lexemes.has(t[t.length - 2])) return t[t.length - 2];
    if (this.year > 20) return 0;
    const count = new Map();
    for (const p of v.people) { const b = this.best(p, c); if (b) count.set(b, (count.get(b) || 0) + 1); }
    let best = 0, n = 0;
    for (const [l, k] of count) if (k > n) { n = k; best = l; }
    return n > v.people.length * .4 ? best : 0;
  }

  customs(v) {
    const { rng, year } = this;
    // a new craft
    if (year > 25 && rng.chance(.0032 * Math.min(1.5, v.people.length / 40))) {
      const env = this.world.sites[v.site].env;
      const open = INVENTIONS.filter((c) => {
        if (v.tech.has(c)) return false;
        const id = CONCEPTS[c].id, first = this.tech.get(c);
        if (id === 'writing' && (year < 600 || !v.tech.has(CI.market))) return false;
        if (id === 'bronze' && year < 350) return false;
        if (id === 'market' && this.villages.filter((x) => x.ended < 0).length < 5) return false;
        if (first !== undefined && rng.chance(.8)) return false;
        const w = CONCEPTS[c].where;
        return !w || env[w] > .3;
      });
      if (open.length) {
        const early = open.filter((c) => ['boat', 'rope', 'net', 'pot', 'cloth', 'bread'].includes(CONCEPTS[c].id));
        this.craft(v, rng.pick(early.length ? early : open));
      }
    }
    // a new saying
    if (year > 70 && v.people.length > 14 && rng.chance(v.shock > 0 ? .3 : .011)) this.saying(v);
    if (v.shock > 0) v.shock--;
    for (const pr of v.names) if (pr.alive && rng.chance(.0016)) { pr.alive = false; pr.end = year; this.release(v, pr); }
  }

  craft(v, c) {
    const { rng } = this;
    const makers = v.people.filter((p) => this.age(p) > 16);
    if (!makers.length) return;
    const p = rng.pick(makers);
    v.tech.add(c);
    if (!this.tech.has(c)) this.tech.set(c, this.year);
    const l = this.best(p, c) || this.invent(p, v, c);
    for (const q of v.people) if (this.age(q) > 5 && rng.chance(.4)) this.learn(q, c, l, .3);
    this.event('invention', { v: v.id, p: p.id, c, l, form: this.cur[l] });
    if (CONCEPTS[c].id === 'boat' && !this.boats) {
      this.boats = true;
      this.travel = this.world.costs({ boats: true, blocked: this.blocked });
      this.event('boats', { v: v.id });
    }
    if (CONCEPTS[c].id === 'bridge') { /* a bridge is mostly a word here */ }
  }

  saying(v) {
    const { rng } = this;
    const elders = v.people.filter((p) => this.age(p) > 38);
    if (!elders.length || v.names.filter((x) => x.alive).length > 4) return;
    const p = rng.pick(elders);
    for (let t = 0; t < 10; t++) {
      const s = rng.int(SHAPES.length), shape = SHAPES[s];
      const cs = shape.slots.map((list) => rng.pick(list));
      if (new Set(cs).size < cs.length) continue;
      if (shape.neg || shape.roles === 'NO') cs.push(CI.not);
      const ls = cs.map((c) => this.common(v, c));
      if (ls.some((l) => !l) || new Set(ls).size < ls.length) continue;
      if (this.proverbs.some((q) => q.shape === s && q.cs.filter((c, i) => c === cs[i]).length > 1)) continue;
      const pr = { id: this.proverbs.length, origin: -1, v: v.id, year: this.year, by: p.id, shape: s, cs, ls, order: v.order, headFirst: v.headFirst, alive: true, end: -1, after: v.lastShock && this.year - v.lastShock.y < 6 ? v.lastShock.type : null };
      pr.origin = pr.id;
      this.proverbs.push(pr);
      v.names.push(pr);
      for (const l of ls) this.lexemes[l].keep = true;
      this.event('proverb', { v: v.id, pr: pr.id });
      return;
    }
  }

  release(v) {
    const needed = new Set();
    if (v.name >= 0) needed.add(v.name);
    for (const pr of v.names) if (pr.alive) for (const l of pr.ls) needed.add(l);
    for (const l of v.lexemes) if (this.lexemes[l].keep && !needed.has(l)) this.lexemes[l].keep = false;
  }

  // --- fortune ------------------------------------------------------------

  cull(v, share, type, extra = {}) {
    const before = v.people.length;
    for (let i = v.people.length - 1; i >= 0; i--) if (this.rng.chance(share)) this.die(v.people[i], v, type);
    const lost = before - v.people.length;
    v.shock = 6;
    v.lastShock = { y: this.year, type };
    this.event(type, { v: v.id, lost, ...extra });
  }

  fortune(live) {
    const { rng, world, year } = this;
    if (year > 90) {
      for (const v of live) {
        const env = world.sites[v.site].env;
        if (v.people.length < 8) continue;
        if (rng.chance(1 / 520)) this.cull(v, rng.range(.15, .35), 'famine');
        if (env.sea > .5 && rng.chance(1 / 650)) this.cull(v, rng.range(.2, .6), 'surge');
      }
      // Sometimes a place simply stops being a good place.
      if (year > 160 && live.length > 5 && rng.chance(live.length / 900)) {
        const v = rng.pick(live), env = world.sites[v.site].env;
        if (!v.fading && v !== live.reduce((a, b) => (b.people.length > a.people.length ? b : a))) {
          v.fading = 45 + rng.int(50);
          this.event('fading', { v: v.id, why: env.sea > .5 ? 'fish' : env.river > .5 ? 'river' : env.mountain > .4 ? 'snow' : 'soil' });
        }
      }
      if (rng.chance(1 / 210) && live.length > 2) { // a sickness that travels the same roads as the words
        const first = rng.pick(live), hit = new Set([first]), sev = rng.range(.2, .6);
        const queue = [first];
        while (queue.length) { const a = queue.pop(); for (const b of live) if (!hit.has(b) && rng.chance(this.tie(a, b) * .7)) { hit.add(b); queue.push(b); } }
        for (const v of hit) if (v.people.length > 6) this.cull(v, sev * rng.range(.6, 1.3), 'sickness', { first: first.id });
      }
      if (rng.chance(1 / 480)) {
        const high = live.filter((v) => world.sites[v.site].env.mountain > .3);
        if (high.length) {
          const v = rng.pick(high);
          this.cull(v, rng.range(.45, .95), 'mountain');
        }
      }
    }
    // growing out of a place
    for (const v of live) {
      const site = world.sites[v.site];
      if (v.ended >= 0 || v.people.length < site.cap * .98 || v.people.length < 26 || !rng.chance(live.length < 5 ? .015 : .009)) continue; // an empty island calls harder
      const taken = new Set(this.villages.filter((x) => x.ended < 0 || year - x.ended < 35).map((x) => x.site));
      const free = world.sites.filter((s) => !taken.has(s.id) && this.travel.cost[v.site][s.id] < (this.boats ? 260 : 190));
      if (!free.length) continue;
      free.sort((a, b) => this.travel.cost[v.site][a.id] - this.travel.cost[v.site][b.id] || a.id - b.id);
      const s = free[rng.weighted(free.map((_, i) => (i < 5 ? 5 - i : 0)))];
      this.split(v, s);
    }
  }

  split(v, site) {
    const { rng } = this;
    const lead = rng.pick(v.people.filter((p) => this.age(p) > 20 && this.age(p) < 45));
    if (!lead) return;
    const near = (p) => {
      let w = rng.float() * 1.5;
      if (p === lead || p.id === lead.spouse) w += 9;
      if (p.parents && lead.parents && p.parents[0] === lead.parents[0]) w += 3;
      if (p.parents && (p.parents.includes(lead.id) || p.parents.includes(lead.spouse))) w += 6;
      if (this.age(p) > 55) w -= 2;
      return w;
    };
    const size = 13 + rng.int(8);
    const group = v.people.map((p) => [near(p), p]).sort((a, b) => b[0] - a[0] || a[1].id - b[1].id).slice(0, size).map((x) => x[1]);
    const u = this.makeVillage(site, v);
    u.stress = v.stress; u.order = v.order; u.headFirst = v.headFirst; u.taboo = rng.chance(.85) ? v.taboo : !v.taboo;
    u.tech = new Set([...v.tech].filter((c) => !CONCEPTS[c].where || site.env[CONCEPTS[c].where] > .15));
    u.done = v.done.slice();
    // They take the words they know, and their own way of saying them.
    const map = new Map();
    const carry = (l) => {
      if (map.has(l)) return map.get(l);
      const x = this.lexemes[l];
      const id = this.makeLexeme(u, this.segs(l).slice(), 'inherited', { cog: x.cog, root: x.root, from: [l], c: x.c, by: -1 });
      map.set(l, id);
      return id;
    };
    for (const p of group) {
      v.people.splice(v.people.indexOf(p), 1);
      u.people.push(p);
      p.v = u.id;
      for (let i = 0; i < N * K; i++) if (p.wt[i] > .05) { if (this.lexV[p.lex[i]] === v.id) p.lex[i] = carry(p.lex[i]); } else p.wt[i] = 0;
    }
    if (this.grammar) this.grammar.split(v, u, group);
    if (this.kinds) this.kinds.split(v, u, group);
    if (this.songs) this.songs.split(v, u);
    for (const pr of v.names) if (pr.alive && rng.chance(.7)) {
      const q = { ...pr, id: this.proverbs.length, v: u.id, from: pr.id, since: this.year, ls: pr.ls.map(carry) };
      for (const l of q.ls) this.lexemes[l].keep = true;
      this.proverbs.push(q); u.names.push(q);
    }
    for (const a of v.active) {
      const m = 1 << a.slot;
      if (group.filter((p) => p.bits & m).length > group.length / 2) {
        const src = this.changes[a.change];
        this.changes.push({ id: this.changes.length, rule: src.rule, v: u.id, start: src.start, done: -1, dropped: -1, by: src.by, from: src.id, hit: 0, had: null, founder: true });
        this.applyChange(u, this.changes.length - 1);
      }
    }
    for (const p of group) p.bits = 0;
    this.event('founding', { v: u.id, from: v.id, p: lead.id, n: group.length });
    this.census(u);
  }

  abandon(v) {
    const { rng } = this;
    v.ended = this.year;
    const live = this.villages.filter((x) => x.ended < 0);
    const near = this.nearestSpeech(v);
    const left = v.people.slice();
    const ev = { v: v.id, n: left.length, to: -1, unlike: near };
    if (live.length && left.length) {
      let to = live[0], b = -1;
      for (const u of live) { const t = this.tie(v, u); if (t > b) { b = t; to = u; } }
      ev.to = to.id;
      const group = { v: v.id, left: left.length, year: this.year };
      this.lostSpeakers.push(group);
      for (const p of left) {
        // The old words stay in their heads until they die.
        const words = [];
        for (let c = 0; c < N; c++) { const l = this.best(p, c); if (l && this.lexV[l] === v.id) words.push(c, l); }
        if (this.age(p) > 6) { if (p.old) group.left--; else p.old = { g: group, words }; } else group.left--;
        this.move(p, v, to);
      }
      if (v.name >= 0) { // the place keeps its name in a neighbour's mouth
        const l = this.adopt(to, v.name);
        const x = this.lexemes[l];
        x.keep = true; x.quiet = true;
        const place = this.places.find((q) => q.l === v.name);
        if (place) { place.later = [...(place.later || []), this.year, l]; to.keepNames = [...(to.keepNames || []), l]; }
      }
    }
    v.people = [];
    this.event('abandoned', ev);
    v.pop.push(0); v.heard.push(0);
    void rng;
  }

  lastBreath(p) {
    const g = p.old.g;
    g.left--;
    if (g.left > 0) return;
    const v = this.villages[g.v];
    const alive = new Set();
    for (const u of this.villages) if (u.ended < 0) for (const l of u.lexemes) alive.add(this.lexemes[l].root);
    const lost = [];
    for (let i = 0; i < p.old.words.length; i += 2) if (!alive.has(this.lexemes[p.old.words[i + 1]].root)) lost.push(p.old.words[i], p.old.words[i + 1]);
    this.event('lastspeaker', { v: v.id, in: p.v, p: p.id, age: this.age(p), since: g.year, unlike: this.nearestSpeech(v), lost, words: p.old.words });
  }

  // How far is the closest living way of speaking from this one? (0 same, 1 nothing shared)
  nearestSpeech(v) {
    let d = 1;
    for (const u of this.villages) if (u !== v && u.ended < 0) { const x = this.unlike(v, u); if (x < d) d = x; }
    return d;
  }

  unlike(a, b) {
    let s = 0, n = 0;
    for (const c of CORE) {
      const p = a.top[c], q = b.top[c];
      if (!p.length || !q.length) continue;
      const x = p[p.length - 2], y = q[q.length - 2];
      if (!x || !y) continue;
      n++;
      const f = this.cur[x], g = this.cur[y];
      if (f !== g) s += Math.min(1, formDistance(this.forms.get(f), this.forms.get(g)) * 1.25);
    }
    return n > 12 ? s / n : 1;
  }

  // --- keeping records ------------------------------------------------------

  census(v) {
    const count = new Map(), n = v.people.length, talkers = v.people.filter((p) => this.age(p) > 5);
    const rows = [];
    const used = new Set();
    for (let c = 0; c < N; c++) {
      count.clear();
      for (const p of talkers) { const b = this.best(p, c); if (b) count.set(b, (count.get(b) || 0) + 1); }
      let best = 0, k = 0;
      for (const [l, m] of count) {
        used.add(l);
        if (m > k || (m === k && l < best)) { k = m; best = l; }
        rows.push(c, l, m);
      }
      const t = v.top[c], prev = t.length ? t[t.length - 2] : 0;
      const share = talkers.length ? k / talkers.length : 0;
      if (this.lexV[best] !== v.id && best) best = v.byCog.get(this.lexemes[best].cog) || prev;
      if (share < .15) best = 0;
      if (best !== prev || !t.length) t.push(this.year, best, share); else if (Math.abs(share - t[t.length - 1]) > .15) t.push(this.year, best, share);
    }
    // Words that have come to sound alike get in one another's way.
    const owner = new Map();
    v.clash.clear(); v.senses.clear();
    for (let c = 0; c < N; c++) {
      const t = v.top[c], l = t.length ? t[t.length - 2] : 0;
      if (!l) continue;
      v.senses.set(l, (v.senses.get(l) || 0) + 1);
      const f = this.cur[l], o = owner.get(f);
      if (o && o !== l) { v.clash.add(l); v.clash.add(o); } else owner.set(f, l);
      if (this.forms.get(f).length < 2) v.clash.add(l);
    }
    v.census.push({ y: this.year, n: talkers.length, rows: Int32Array.from(rows) });
    // Words nobody says any more are let go, unless a name or a saying holds them.
    const kept = new Set(v.keepNames || []);
    for (const l of v.lexemes) {
      const x = this.lexemes[l];
      if (used.has(l) || kept.has(l) || l === v.name) { x.seen = this.year; continue; }
      if (x.keep) { x.fossil = x.fossil || this.year; continue; }
      if (this.year - (x.seen || x.year) >= 15) {
        x.end = this.year;
        this.countSegs(v, this.segs(l), -1);
        v.lexemes.delete(l);
        if (v.byCog.get(x.cog) === l) v.byCog.delete(x.cog);
      }
    }
    void n;
  }

  // Which villages could understand each other? Average linkage on the distance
  // between their everyday words.
  classify() {
    const live = this.villages.filter((v) => v.ended < 0 && v.census.length);
    const D = live.map((a) => live.map((b) => (a === b ? 0 : 0)));
    for (let i = 0; i < live.length; i++) for (let j = 0; j < i; j++) D[i][j] = D[j][i] = this.unlike(live[i], live[j]);
    this.matrixAt.push({ y: this.year, ids: live.map((v) => v.id), D });
    // Habit counts for something: people go on calling a language one language, or
    // two, a little past the point where a stranger would.
    const feel = D.map((r, i) => r.map((d, j) => (live[i].lang < 0 || live[j].lang < 0 ? d : live[i].lang === live[j].lang ? d * .93 : d * 1.09)));
    let groups = live.map((_, i) => [i]);
    for (;;) {
      let bi = -1, bj = -1, bd = LANGUAGE;
      for (let i = 0; i < groups.length; i++) for (let j = 0; j < i; j++) {
        let s = 0;
        for (const a of groups[i]) for (const b of groups[j]) s += feel[a][b];
        s /= groups[i].length * groups[j].length;
        if (s < bd) { bd = s; bi = i; bj = j; }
      }
      if (bi < 0) break;
      groups[bj] = groups[bj].concat(groups[bi]);
      groups.splice(bi, 1);
    }
    // Keep identities: the biggest part of an old language keeps its name.
    const claims = [];
    groups.forEach((g, gi) => {
      const votes = new Map();
      for (const i of g) { const l = live[i].lang; const from = l >= 0 ? l : live[i].parent >= 0 ? this.villages[live[i].parent].lang : -1; if (from >= 0) votes.set(from, (votes.get(from) || 0) + live[i].people.length); }
      for (const [l, n] of votes) claims.push([n, l, gi]);
    });
    claims.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const got = new Array(groups.length).fill(-1), used = new Set();
    for (const [, l, gi] of claims) if (got[gi] < 0 && !used.has(l)) { got[gi] = l; used.add(l); }
    groups.forEach((g, gi) => {
      let from = -1;
      if (got[gi] < 0) {
        const prev = live[g[0]].lang >= 0 ? live[g[0]].lang : live[g[0]].parent >= 0 ? this.villages[live[g[0]].parent].lang : -1;
        from = prev;
        got[gi] = this.languages.length;
        this.languages.push({ id: got[gi], from: prev, year: this.year, track: [] });
        if (prev >= 0) this.event('language', { lang: got[gi], from: prev, vs: g.map((i) => live[i].id) });
      }
      this.languages[got[gi]].track.push({ y: this.year, vs: g.map((i) => live[i].id) });
      for (const i of g) live[i].lang = got[gi];
      void from;
    });
  }
}

export const LANGUAGE = .35;
const CORE_SET = new Set(CORE);

// Some words simply suit some meanings. A fixed quirk of each pairing, so that
// a fashionable word for one thing is not thereby fashionable for everything.
function appeal(l, c) {
  let h = Math.imul(l ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(c + 77, 0x85ebca6b);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13;
  const a = (h & 0xffff) / 65536, b = (h >>> 16) / 65536;
  return .4 + a * b * 3;
}
const IS_CORE = CONCEPTS.map((c) => CORE_SET.has(c.i));
const NAMEY = CONCEPTS.filter((c) => (c.cls === 'n' && !['dust', 'salt'].includes(c.id)) || ['joy', 'song', 'hand', 'eye', 'heart', 'feather', 'friend'].includes(c.id)).map((c) => c.i);
void FORM_CACHE;
