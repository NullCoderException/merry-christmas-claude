// Songs, and what becomes of them.
//
// Somebody with a child to get to sleep puts a few words to a tune. The words are
// whatever people say that year. After that the song goes from mouth to ear, once
// in each childhood: a child of five or so picks it up from whoever sings it at
// home, and then sings it that way for life. Nobody corrects it, and nobody talks
// in it. If the child knows the word it hears, it may sing it as people say it
// now. If it doesn't, it sings what it heard, as near as it can. That is all there
// is here. Whether a song keeps words that speech has lost is left to happen.
//
// Like grammar and kinds, this listens to the rest of the simulation and never
// touches it. It has its own dice, so an island with songs has exactly the people,
// words and villages of the same island without.

import { Rng } from './rng.js';
import { Forms, SEG, applyRule, formDistance, sayable, stressIndex, syllables, isV } from './phonology.js';
import { CONCEPTS, CI } from './concepts.js';

// The English shapes of the lines. how: which order the words come in.
// SVO is put in the village's own order; QN is a word and what it is like.
const L = (en, how, ...slots) => ({ en, how, slots: slots.map((s) => s.split(' ').map((x) => { if (!(x in CI)) throw new Error(x); return CI[x]; })) });
const SMALL = 'child seed bird fish star egg seal deer flower owl shell';
export const REFRAINS = [
  L('{0:A}, {1} {2}.', 'sQN', 'sleep', 'small sweet', SMALL),
  L('{0:A}, {1} {2}, {0}.', 'sQNs', 'sleep dream', 'small sweet good', SMALL),
  L('Do {0} {1}, {2} {3}.', 'nsQN', 'not', 'weep', 'small', SMALL),
];
export const VERSES = [
  L('The {0} is {1:g}.', 'SV', 'sea wind river moon forest mountain snow wolf dog sun fire fish rain bird gull', 'sleep'),
  L('The {0} {1:v} the {2}.', 'SVO', 'sea night moon river mother hill snow forest tide father fog', 'hold', 'boat star fish bird stone house seed island fire'),
  L('The {0} {1:v} to the {2}.', 'SVO', 'wind bird mother river owl gull whale frog rain bee', 'sing', 'moon sea stone night tree star mountain reed'),
  L('The {0} will {2} {1}.', 'SVn', 'wolf winter snow eagle thunder wind stranger', 'come', 'not'),
  L('Your {0} {1:v} with the {2}.', 'SVO', 'father mother', 'come', 'morning tide rain moon fish wind summer'),
  L('The {0} {1:v} for the {2}.', 'SVO', 'heron boat seal wolf star dog river door', 'wait', 'morning tide moon fish rain summer'),
  L('I {1} you the {3}.', 'SVyO', 'i', 'give', 'you', 'moon star fire shell honey feather fish river sea flower'),
  L('{0:A} {1}, {2} {3}.', 'QNQN', 'small', 'boat fire house star child fish', 'big', 'sea night wind forest mountain sky'),
  L('The {0} {1:v} your {2}.', 'SVO', 'moon wind river ancestor stone sea', 'know', 'name mother father house'),
];
export const SHAPES = [...REFRAINS, ...VERSES];

const SCALES = [[-5, -3, 0, 2, 4, 7], [-5, -2, 0, 3, 5, 7], [-5, -3, 0, 2, 5, 7]];
const MANY = 3;             // songs a person has room for
const CARRY = .02;          // how often, on a visit, one is passed on
const NEW = .03;            // how often, in a year, somebody in a village makes one
const AT = 5;               // the age at which a child has them by heart
const HEARD = .45;          // ...or be misheard as it, now and then
const KNOWN = .2;           // how unlike a word can sound and still be taken for it
const CATCH = .45;          // a song somebody sings stays with a child
const PULL = .1;            // a word the child knows is sung as people say it now
const METRE = .3;           // ...times this, if that would leave the tune a syllable out
const SLIP = .015;           // a word that means nothing to the child comes out a little wrong

export class Songs {
  constructor(island) {
    this.i = island;
    this.rng = new Rng(island.seed + '/songs');
    this.forms = new Forms();
    this.songs = [];
    this.versions = [];       // every way a song has been sung, each knowing which it was learned from
    this.tunes = [];
    this.events = [];
    this.of = [];             // village id -> { track: song -> [year, version, singers, grown people...] }
    const o = island.opt;
    this.pull = o.songPull ?? PULL; this.metre = o.songMetre ?? METRE; this.slip = o.songSlip ?? SLIP; this.often = o.songOften ?? 0; this.many = o.many ?? MANY; this.carry = o.carry ?? CARRY; this.fresh = o.fresh ?? NEW; this.catch = o.catch ?? CATCH;
  }

  event(type, data) { this.events.push({ y: this.i.year, type, ...data }); }
  state(v) { return this.of[v.id] || (this.of[v.id] = { track: new Map(), usual: null, near: new Map(), at: -1, told: new Map() }); }

  // --- making one ---------------------------------------------------------

  make(v) {
    const { rng, i } = this;
    const who = v.people.filter((p) => !p.guest && i.age(p) > 16 && v.people.some((k) => k.parents && k.parents.includes(p.id) && i.age(k) < 5));
    if (!who.length) return;
    const p = rng.pick(who), env = i.world.sites[v.site].env, taken = new Set(), lines = [];
    const word = (c) => { const l = i.best(p, c); return l && i.lexV[l] === v.id ? l : 0; };
    const line = (shapes) => {
      for (let t = 0; t < 12; t++) {
        const s = rng.pick(shapes), cs = [];
        for (const list of SHAPES[s].slots) {
          const w = list.map((c) => (word(c) && !cs.includes(c) && !(list.length > 1 && taken.has(c)) ? (CONCEPTS[c].where ? .02 + env[CONCEPTS[c].where] * 1.6 : .8) : 0)), k = rng.weighted(w);
          if (k < 0) break;
          cs.push(list[k]);
        }
        if (cs.length < SHAPES[s].slots.length) continue;
        cs.forEach((c) => taken.add(c));
        return { s, cs, ls: cs.map(word), order: order(SHAPES[s].how, v) };
      }
      return null;
    };
    lines.push(line(REFRAINS.map((_, k) => k)));
    const verses = rng.shuffle(VERSES.map((_, k) => k + REFRAINS.length));
    for (let k = 0; k < 2; k++) lines.push(line(verses.slice(k * 4, k * 4 + 4)));
    if (lines.some((x) => !x)) return;
    // Every word that is sung, in the order it is sung. The first line comes round again at the end.
    const words = lines.flatMap((x, n) => x.order.map((k) => ({ line: n, k, c: x.cs[k], l: x.ls[k] })));
    const song = { id: this.songs.length, v: v.id, year: i.year, by: p.id, lines, words, scale: rng.int(SCALES.length), stress: v.stress, end: -1 };
    this.songs.push(song);
    const forms = words.map((w) => this.forms.id(i.segs(w.l)));
    song.first = this.version(song.id, forms, words.map((w) => i.lexemes[w.l].root), this.compose(song, forms, v), -1, v, p);
    this.know(p, song.first);
    for (const q of v.people) if (q !== p && !q.guest && i.age(q) >= AT && rng.chance(.25)) this.know(q, song.first); // others were round the fire
    this.event('song', { v: v.id, song: song.id, p: p.id });
  }

  // A tune. Long notes where the voice leans on a word, and a slow walk up and down
  // the scale that comes home at the end of the first line and hangs in the air after the others.
  compose(song, forms, v) {
    const { rng } = this, scale = SCALES[song.scale], tune = [], home = scale.indexOf(0);
    song.lines.forEach((_, n) => {
      const ws = song.words.map((w, k) => [w, k]).filter(([w]) => w.line === n), sizes = ws.map(([, k]) => syllables(this.forms.get(forms[k]))), all = sizes.reduce((a, b) => a + b, 0);
      const top = n ? 4 + rng.int(2) : 3 + rng.int(2), end = n ? home + 1 + rng.int(3) : home;
      let at = n ? home + rng.int(3) : home + rng.int(3), j = 0;
      ws.forEach(([, k], wi) => {
        const segs = this.forms.get(forms[k]), st = nth(segs, stressIndex(segs, v.stress)), notes = [];
        for (let s = 0; s < sizes[wi]; s++, j++) {
          const u = all > 1 ? j / (all - 1) : 1, aim = u < .45 ? at + (top - at) * u / .45 : top + (end - top) * (u - .45) / .55;
          if (j) at = Math.round(aim * .7 + (at + rng.int(3) - 1) * .3);
          at = Math.max(0, Math.min(scale.length - 1, at));
          if (j === all - 1) at = end;
          notes.push([scale[at], j === all - 1 ? 4 : s === st ? 2 : 1]);
        }
        tune.push(notes);
      });
    });
    return this.tunes.push(tune) - 1;
  }

  // roots: for each word, the first word of the family it belongs to, whatever it sounds like by now
  version(song, forms, roots, tune, from, v, p) {
    this.versions.push({ id: this.versions.length, song, forms, roots, tune, from, year: this.i.year, v: v.id, by: p.id });
    return this.versions.length - 1;
  }

  has(p, song) { if (p.songs) for (const x of p.songs) if (this.versions[x].song === song) return x; return -1; }
  know(p, ver) {
    if (this.has(p, this.versions[ver].song) >= 0) return;
    const mine = p.songs || (p.songs = []);
    mine.push(ver);
    if (mine.length > this.many) mine.splice(this.rng.int(mine.length), 1);
  }

  // --- learning one -------------------------------------------------------

  // The ordinary word this would be taken for here, if any: [concept, lexeme, how unlike]
  nearest(v, form, within = KNOWN) {
    const st = this.state(v);
    if (!st.usual || st.at < this.i.year - 4) {
      st.usual = []; st.near.clear(); st.at = this.i.year;
      for (let c = 0; c < CONCEPTS.length; c++) { const l = this.i.common(v, c); if (l) st.usual.push([c, l]); }
    }
    const key = within === KNOWN ? form : -1 - form;
    let got = st.near.get(key);
    if (got === undefined) {
      const segs = this.forms.get(form), n = segs.length; let d = within + 1e-9; got = null;
      for (const [c, l] of st.usual) {
        const o = this.i.segs(l), m = o.length;
        if (Math.abs(n - m) * .7 >= d * Math.max(n, m)) continue; // too long or too short to be it
        const x = formDistance(segs, o); if (x < d) { d = x; got = [c, l, x]; if (!x) break; }
      }
      st.near.set(key, got);
    }
    return got;
  }

  // What a child here makes of a song it hears. Where people sing a word differently,
  // it goes by most of them, and by the one at home if they are even.
  hear(vers, v, p) {
    const { rng, i } = this, ver = vers[0], x = this.versions[ver], T = this.tunes[x.tune], all = vers.map((k) => this.versions[k]);
    const most = (of) => { let best = of[0], n = 0; if (of.length > 2) for (const a of of) { let k = 0; for (const b of of) if (a === b) k++; if (k > n) { n = k; best = a; } } return best; };
    const heard = x.forms.map((_, k) => most(all.map((a) => a.forms[k]))), done = new Map();
    const roots = heard.map((f, k) => all.find((a) => a.forms[k] === f).roots[k]);
    const forms = heard.map((f, k) => {
      if (done.has(f)) { const j = heard.indexOf(f); roots[k] = roots[j]; return done.get(f); } // the same word in one song is the same word
      const segs = this.forms.get(f), near = this.nearest(v, f);
      let out = segs;
      if (near) { // "oh, that"
        const now = i.segs(near[1]);
        if (near[2] > 0 && rng.chance(this.pull * (syllables(now) === T[k].length ? 1 : this.metre))) { out = now; roots[k] = i.lexemes[near[1]].root; }
      } else if (rng.chance(this.slip)) { const like = rng.chance(.5) && this.nearest(v, f, HEARD); if (like) { out = i.segs(like[1]); roots[k] = i.lexemes[like[1]].root; } else out = this.garble(segs, v); }
      const g = this.forms.id(this.mouth(out, v));
      done.set(f, g);
      return g;
    });
    let tune = most(all.map((a) => a.tune));
    if (rng.chance(this.slip)) tune = this.bend(tune, this.songs[x.song]);
    for (const k of vers) { const a = this.versions[k]; if (a.tune === tune && a.forms.every((f, j) => f === forms[j])) return k; }
    return this.version(x.song, forms, roots, tune, ver, v, p);
  }

  // A sound nobody here makes any more, or ever did, comes out as the nearest they have.
  // The syllables stay: there is a note waiting for each.
  mouth(segs, v) {
    if (segs.every((s) => v.counts[s] > 0)) return segs;
    const out = segs.map((s) => {
      if (v.counts[s] > 0) return s;
      let best = s, bd = 9;
      for (let t = 0; t < SEG.length; t++) if (v.counts[t] > 0 && SEG[t].v === SEG[s].v) { const d = formDistance([s], [t]); if (d < bd) { bd = d; best = t; } }
      return best;
    });
    return sayable(out) ? out : segs;
  }

  // One sound heard as its neighbour.
  garble(segs, v) {
    const { rng } = this, k = rng.int(segs.length);
    let best = -1, bd = 9;
    for (let t = 0; t < SEG.length; t++) if (t !== segs[k] && SEG[t].v === SEG[segs[k]].v && v.counts[t] > 1) { const d = formDistance([segs[k]], [t]) + rng.float() * .3; if (d < bd) { bd = d; best = t; } }
    if (best < 0) return segs;
    const out = segs.slice(); out[k] = best;
    return sayable(out) ? out : segs;
  }

  // One note remembered a step higher or lower.
  bend(tune, song) {
    const { rng } = this, T = this.tunes[tune], w = rng.int(T.length), n = rng.int(T[w].length), scale = SCALES[song.scale], at = scale.indexOf(T[w][n][0]) + (rng.chance(.5) ? 1 : -1);
    if (at < 0 || at >= scale.length || T[w][n][1] > 3) return tune;
    return this.tunes.push(T.map((x, a) => (a === w ? x.map((y, b) => (b === n ? [scale[at], y[1]] : y)) : x))) - 1;
  }

  // --- a year -------------------------------------------------------------

  year(v) {
    const { rng, i } = this;
    if (i.year > 40 && v.people.length > 8 && rng.chance(this.fresh * i.opt.innovation)) this.make(v);
    for (const p of v.people) if (!p.guest) {
      const age = i.age(p);
      if (age === AT) this.childhood(p, v);
      else if (this.often && age > AT && p.songs && p.songs.length && rng.chance(this.often)) this.again(p, v);
    }
    if (i.year % 5 === 0) this.count(v);
  }

  childhood(p, v) {
    const { rng, i } = this, near = (p.parents || []).filter((k) => k >= 0).map((k) => i.people[k]).filter((a) => a.died < 0 && a.v === v.id);
    const old = v.people.filter((q) => i.age(q) > 12 && !near.includes(q));
    for (let t = 0; t < 3 && old.length; t++) near.push(rng.pick(old)); // and whoever else minds the children
    const sung = new Map();
    for (const a of near) if (a.songs) for (const ver of a.songs) { const s = this.versions[ver].song; if (!sung.has(s)) sung.set(s, []); sung.get(s).push(ver); }
    const got = [...sung].map(([, vers]) => ({ vers, n: vers.filter(() => rng.chance(this.catch)).length + rng.float() * .5 })).filter((x) => x.n >= 1).sort((a, b) => b.n - a.n);
    if (got.length) p.songs = got.slice(0, this.many).map((x) => this.hear(x.vers, v, p));
  }

  // Not part of the island as it is: songs worn by use as talk is, to see what difference it makes.
  again(p, v) {
    const { rng } = this, k = rng.int(p.songs.length), q = rng.pick(v.people), theirs = q === p ? -1 : this.has(q, this.versions[p.songs[k]].song);
    if (theirs >= 0) p.songs[k] = this.hear([theirs], v, p);
  }

  // A visitor sings, and somebody young is listening.
  contacts(live) {
    const { rng, i } = this;
    for (const a of live) for (const b of live) {
      if (a === b || a.people.length < 5 || b.people.length < 5 || !rng.chance(i.tie(a, b) * i.opt.contact * this.carry)) continue;
      const g = rng.pick(a.people), kids = b.people.filter((p) => !p.guest && i.age(p) >= AT && i.age(p) < 25);
      if (!g.songs || !g.songs.length || !kids.length) continue;
      const ver = rng.pick(g.songs);
      for (let t = 0; t < 3; t++) { const p = rng.pick(kids); if (this.has(p, this.versions[ver].song) < 0) this.know(p, this.hear([ver], b, p)); }
    }
  }

  // Which songs are sung here, by how many, and how do most of them sing it?
  count(v) {
    const { i } = this, st = this.state(v), by = new Map(), grown = v.people.filter((p) => i.age(p) >= AT);
    for (const p of grown) if (p.songs) for (const ver of p.songs) {
      const s = this.versions[ver].song; if (!by.has(s)) by.set(s, new Map());
      const m = by.get(s); m.set(ver, (m.get(ver) || 0) + 1);
    }
    for (const [s, m] of by) {
      let n = 0, best = -1, k = 0; const t = st.track.get(s), was = t ? t[t.length - 3] : -1;
      for (const [ver, c] of m) { n += c; if (c > k || (c === k && (ver === was || (best !== was && ver < best)))) { k = c; best = ver; } }
      if (!t) st.track.set(s, [i.year, best, n, grown.length]); else if (best !== was || t[t.length - 2] !== n) t.push(i.year, best, n, grown.length);
      this.notice(v, st, s, best, n / grown.length);
    }
    for (const [s, t] of st.track) if (!by.has(s) && t[t.length - 2]) t.push(i.year, t[t.length - 3], 0, grown.length);
  }

  // Two things worth remarking on: a song that nearly everybody has picked up, and one that is
  // still sung when hardly a word of it means anything here.
  notice(v, st, s, ver, share) {
    const song = this.songs[s], x = this.versions[ver];
    if (share < .3 || st.told.get(s) === 2) return;
    if (!st.told.has(s)) { st.told.set(s, 1); if (song.v === v.id && this.i.year - song.year < 100) this.event('caught', { v: v.id, song: s, ver }); }
    if (this.i.year - song.year < 100) return;
    const got = song.words.filter((w, k) => { const near = this.nearest(v, x.forms[k]); return near && near[0] === w.c; }).length;
    if (got < 2) { st.told.set(s, 2); this.event('lost', { v: v.id, song: s, ver, got }); }
  }

  // Not part of the island as it is either: every change of sound going through the songs as it does through talk.
  shift(v, rule) {
    if (!this.i.opt.songShift) return;
    const done = new Map();
    for (const p of v.people) if (p.songs) p.songs = p.songs.map((k) => {
      if (!done.has(k)) { const x = this.versions[k], forms = x.forms.map((f) => this.forms.id(applyRule(rule, this.forms.get(f), v.stress))); done.set(k, forms.every((f, j) => f === x.forms[j]) ? k : this.version(x.song, forms, x.roots, x.tune, k, v, p)); }
      return done.get(k);
    });
  }

  split(v, u) { void v; this.count(u); }
}

// Which syllable is this vowel in?
function nth(segs, at) { let n = -1; for (let k = 0; k <= at; k++) if (isV(segs[k]) && !(k && isV(segs[k - 1]))) n++; return n; }

function order(how, v) {
  const qn = (q, n) => (v.headFirst ? [n, q] : [q, n]), svo = (s, o, ...x) => ({ SOV: [s, ...o, ...x], SVO: [s, ...x, ...o], VSO: [...x, s, ...o] })[v.order];
  switch (how) {
    case 'sQN': return [0, ...qn(1, 2)];
    case 'sQNs': return [0, ...qn(1, 2), 0];
    case 'nsQN': return [0, 1, ...qn(2, 3)];
    case 'SV': return svo(0, [], 1);
    case 'SVn': return svo(0, [], 2, 1);
    case 'SVO': return svo(0, [2], 1);
    case 'SVyO': return svo(0, [2, 3], 1);
    default: return [...qn(0, 1), ...qn(2, 3)];
  }
}
