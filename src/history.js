// Asking the island questions about its past. Nothing in here changes
// anything; it only reads what the simulation wrote down.

import { CONCEPTS, CI, CORE, N } from './sim/concepts.js';
import { spell, ipa, RULES, ruleSign, formDistance } from './sim/phonology.js';

export const cap = (s) => (s ? s.charAt(0).toLocaleUpperCase('en') + s.slice(1) : s);

export class History {
  constructor(island) { this.i = island; }

  // --- places -------------------------------------------------------------

  alive(v, t) { return v.founded <= t && (v.ended < 0 || v.ended > t); }
  villages(t) { return this.i.villages.filter((v) => this.alive(v, t)); }
  site(v) { return this.i.world.sites[v.site]; }
  pop(v, t) {
    if (!this.alive(v, t)) return 0;
    const k = Math.floor(t) - v.founded - (v.id === 0 ? 1 : 1);
    return v.pop[Math.max(0, Math.min(v.pop.length - 1, k))] || (v.id === 0 ? 26 : 14);
  }
  understanding(v, t) {
    let s = 0, n = 0;
    for (let k = Math.floor(t) - v.founded - 1, j = Math.max(0, k - 5); j <= k; j++) if (v.heard[j] > 0) { s += v.heard[j]; n++; }
    return n ? s / n : 0;
  }
  villageName(v, t) {
    if (v.name < 0 || this.i.lexemes[v.name].year > t) return '';
    return cap(this.word(v.name, t));
  }

  // --- words --------------------------------------------------------------

  formId(l, t) {
    const f = this.i.lexemes[l].forms;
    let lo = 0, hi = f.length / 3 - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (f[m * 3] <= t) lo = m; else hi = m - 1; }
    return f[lo * 3 + 1];
  }
  segs(l, t) { return this.i.forms.get(this.formId(l, t)); }
  word(l, t) { return spell(this.segs(l, t)); }
  ipa(l, t) { return ipa(this.segs(l, t)); }

  // the usual word for c in village v
  usual(v, c, t) {
    const q = v.top[c];
    let lo = 0, hi = q.length / 3 - 1;
    if (hi < 0 || q[0] > t) return 0;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (q[m * 3] <= t) lo = m; else hi = m - 1; }
    return q[lo * 3 + 1];
  }
  share(v, c, t) {
    const q = v.top[c];
    let s = 0;
    for (let k = 0; k < q.length && q[k] <= t; k += 3) s = q[k + 2];
    return s;
  }

  census(v, t) {
    const z = v.census;
    let lo = 0, hi = z.length - 1;
    if (hi < 0 || z[0].y > t) return null;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (z[m].y <= t) lo = m; else hi = m - 1; }
    return z[lo];
  }

  // [concept, speakers, talkers] for everything l can mean at t, commonest first
  senses(l, t, floor = .12) {
    const x = this.i.lexemes[l], z = this.census(this.i.villages[x.v], t);
    if (!z) return x.c >= 0 ? [[x.c, 1, 1]] : [];
    return this.sensesIn(z, l, floor);
  }
  sensesIn(z, l, floor = .12) {
    const out = [], r = z.rows;
    for (let k = 0; k < r.length; k += 3) if (r[k + 1] === l && r[k + 2] >= z.n * floor) out.push([r[k], r[k + 2], z.n]);
    return out.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  }

  // everything said for c in v at t: [lexeme, speakers, talkers]
  rivals(v, c, t) {
    const z = this.census(v, t), out = [];
    if (!z) return out;
    for (let k = 0; k < z.rows.length; k += 3) if (z.rows[k] === c) out.push([z.rows[k + 1], z.rows[k + 2], z.n]);
    return out.sort((a, b) => b[1] - a[1]);
  }

  root(l) { return this.i.lexemes[l].root; }

  // from the word as it is back to the mouth it first came out of
  chain(l) {
    const out = [];
    let x = this.i.lexemes[l], until = Infinity;
    for (;;) {
      out.unshift({ x, until });
      if ((x.how !== 'inherited' && x.how !== 'borrowed') || !x.from) break;
      until = x.year;
      x = this.i.lexemes[x.from[0]];
    }
    return out;
  }

  // The whole life of a word as a list of moments.
  life(l, t = this.i.year) {
    const out = [], chain = this.chain(l);
    let last = -1;
    const had = new Set();
    chain.forEach(({ x, until }, k) => {
      const end = Math.min(until, t), v = this.i.villages[x.v];
      const how = x.how;
      if (x.year <= t) out.push({ y: x.year, kind: k === 0 ? 'birth' : how, x, v, form: x.forms[1] });
      for (let j = 3; j < x.forms.length; j += 3) {
        if (x.forms[j] > end) break;
        const ch = x.forms[j + 2];
        out.push({ y: x.forms[j], kind: ch >= 0 ? 'change' : 'worn', change: ch >= 0 ? this.i.changes[ch] : null, x, v, form: x.forms[j + 1] });
      }
      if (k === 0 && x.c >= 0) had.add(x.c);
      for (const z of v.census) {
        if (z.y < x.year) continue;
        if (z.y > end) break;
        const now = this.sensesIn(z, x.id, .3);
        if (now.length && now[0][0] !== last) {
          if (last >= 0 && !(k === 0 && last === -1)) {
            const known = had.has(now[0][0]);
            if (!known || !this.sensesIn(z, x.id, .2).some((s) => s[0] === last)) out.push({ y: z.y, kind: 'meaning', x, v, c: now[0][0], was: last, still: this.sensesIn(z, x.id, .2).some((s) => s[0] === last), form: this.formId(x.id, z.y) });
          }
          last = now[0][0];
        }
        for (const [c] of now) {
          if (!had.has(c) && c !== last) out.push({ y: z.y, kind: 'also', x, v, c, form: this.formId(x.id, z.y) });
          had.add(c);
        }
      }
    });
    const order = { birth: 0, inherited: 1, borrowed: 1, change: 2, worn: 3, meaning: 4, also: 5 };
    return out.sort((a, b) => a.y - b.y || order[a.kind] - order[b.kind]);
  }

  // Speakers through time, for drawing: [[year, share]...]
  fortune(l, t = this.i.year) {
    const out = [];
    for (const { x, until } of this.chain(l)) {
      for (const z of this.i.villages[x.v].census) {
        if (z.y < x.year || z.y > Math.min(until, t)) continue;
        const s = this.sensesIn(z, x.id, 0);
        out.push([z.y, s.length ? s[0][1] / z.n : 0]);
      }
    }
    return out;
  }

  index() {
    // root -> lexemes, rebuilt as the island goes on inventing
    if (!this.roots || this.upTo !== this.i.lexemes.length) {
      this.roots = this.roots || new Map();
      for (let k = this.upTo || 1; k < this.i.lexemes.length; k++) {
        const x = this.i.lexemes[k];
        if (!this.roots.has(x.root)) this.roots.set(x.root, []);
        this.roots.get(x.root).push(k);
      }
      this.upTo = this.i.lexemes.length;
    }
    return this.roots;
  }

  living(l, t) {
    const x = this.i.lexemes[l], v = this.i.villages[x.v];
    return x.year <= t && this.alive(v, t) && (x.end < 0 || x.end > t);
  }

  // Descendants of the same first utterance, alive in other villages now.
  cousins(l, t) {
    const me = this.i.lexemes[l], out = [];
    for (const k of this.index().get(me.root) || []) {
      if (k === l || !this.living(k, t)) continue;
      const x = this.i.lexemes[k], s = this.senses(k, t);
      if (!s.length && !x.keep) continue;
      out.push({ l: k, v: this.i.villages[x.v], c: s.length ? s[0][0] : -1, form: this.formId(k, t), loan: this.chain(k).some((c) => c.x.how === 'borrowed') });
    }
    return out.sort((a, b) => a.v.id - b.v.id);
  }

  // words elsewhere built out of this one
  children(l, t) {
    const out = [], kin = new Set(this.index().get(this.root(l)) || []);
    for (let k = 1; k < this.i.lexemes.length; k++) {
      const x = this.i.lexemes[k];
      if (x.year <= t && (x.how === 'compound' || x.how === 'name') && x.from.some((f) => kin.has(f))) out.push(k);
    }
    return out;
  }

  // --- people ---------------------------------------------------------------

  personName(p, t = this.i.year) { void t; const q = this.i.people[p]; return q && q.name >= 0 ? cap(spell(this.i.forms.get(q.name))) : ''; }
  people(v, t) { return this.i.people.filter((p) => p.born <= t && (p.died < 0 || p.died > t) && this.homeAt(p, t) === v.id); }
  homeAt(p) { return p.v; }
  someone(v, t, k = 0) {
    // a resident to lend a voice
    const all = this.i.people;
    let lo = 0, hi = all.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (all[m].born <= t - 16) lo = m; else hi = m - 1; }
    let skip = k % 5;
    for (let j = lo; j >= 0 && j > lo - 700; j--) {
      const p = all[j];
      if (p.home === v.id && !p.guest && (p.died < 0 || p.died > t) && skip-- <= 0) return { id: p.id, age: t - p.born };
    }
    return { id: v.id * 31 + k, age: 35 };
  }
  stress(v) { return v.stress; }

  // --- languages ------------------------------------------------------------

  languageAt(v, t) {
    let best = -1;
    for (const L of this.i.languages) for (const z of L.track) if (z.y <= t + 12 && z.y > t - 25 && z.vs.includes(v.id)) best = L.id;
    if (best < 0 && v.lang >= 0 && t < 26) best = 0;
    return best;
  }
  // Languages alive at t: [{id, villages}]
  languages(t) {
    const out = new Map();
    for (const v of this.villages(t)) {
      let l = this.languageAt(v, t);
      if (l < 0) l = v.parent >= 0 ? this.languageAt(this.i.villages[v.parent], t) : 0;
      if (l < 0) l = 0;
      if (!out.has(l)) out.set(l, { id: l, villages: [] });
      out.get(l).villages.push(v);
    }
    return [...out.values()].sort((a, b) => b.villages.length - a.villages.length || a.id - b.id);
  }
  // A people usually calls itself "the people".
  languageName(L, t) {
    const v = L.villages.reduce((a, b) => (this.pop(b, t) > this.pop(a, t) ? b : a));
    const l = this.usual(v, CI.person, t) || this.usual(v, CI.tongue, t);
    return l ? { name: cap(this.word(l, t)), l } : { name: this.villageName(v, t), l: v.name };
  }

  // sound changes that finished in v by t (its own and those it brought with it)
  changes(v, t) { return v.done.map((d) => this.i.changes[d]).filter((c) => c.done <= t); }
  sign(ch) { return ruleSign(RULES[ch.rule], ch.had); }
  rule(ch) { return RULES[ch.rule]; }

  inventory(v, t) {
    const n = new Map();
    for (const l of v.lexemes) if (this.living(l, t)) for (const s of this.segs(l, t)) n.set(s, (n.get(s) || 0) + 1);
    if (t < this.i.year - 5) { // look back with the words of the time
      n.clear();
      for (let c = 0; c < N; c++) { const l = this.usual(v, c, t); if (l) for (const s of this.segs(l, t)) n.set(s, (n.get(s) || 0) + 1); }
    }
    return n;
  }

  // Everyday words two villages would trip over, as a share of all of them.
  apart(a, b, t) {
    let s = 0, n = 0;
    for (const c of CORE) {
      const x = this.usual(a, c, t), y = this.usual(b, c, t);
      if (!x || !y) continue;
      n++;
      s += Math.min(1, formDistance(this.segs(x, t), this.segs(y, t)) * 1.25);
    }
    return n ? s / n : 1;
  }

  // What sound in b answers to what sound in a, over inherited words.
  correspondences(a, b, t) {
    const pairs = new Map(), rows = [];
    for (let c = 0; c < N; c++) {
      const x = this.usual(a, c, t), y = this.usual(b, c, t);
      if (!x || !y || this.root(x) !== this.root(y)) continue;
      const s = this.segs(x, t), u = this.segs(y, t);
      rows.push({ c, x, y });
      for (const [p, q] of alignSegs(s, u)) { const k = p + ',' + q; pairs.set(k, (pairs.get(k) || 0) + 1); }
    }
    return { rows, pairs: [...pairs].map(([k, n]) => { const [p, q] = k.split(',').map(Number); return { p, q, n }; }).sort((x, y) => y.n - x.n) };
  }

  // --- sayings --------------------------------------------------------------

  sayings(v, t) {
    return this.i.proverbs.filter((p) => p.v === v.id && (p.since ?? p.year) <= t && (p.end < 0 || p.end > t));
  }
  // How each piece would be heard by someone living there at t.
  reheard(pr, t) {
    const v = this.i.villages[pr.v];
    return pr.ls.map((l, k) => {
      const s = this.senses(l, t, .2);
      if (s.length) return s.some((q) => q[0] === pr.cs[k]) ? { c: pr.cs[k], same: true } : { c: s[0][0], same: false };
      // The word is gone from ordinary speech. Does it sound like one that isn't?
      const f = this.formId(l, t);
      for (let c = 0; c < N; c++) { const u = this.usual(v, c, t); if (u && this.formId(u, t) === f) return { c, same: c === pr.cs[k], echo: true }; }
      return { c: -1, same: false };
    });
  }
}

export function alignSegs(a, b) {
  const n = a.length, m = b.length, D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const sub = (x, y) => (x === y ? 0 : formDistance([x], [y]));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (!i || !j) { D[i][j] = (i + j) * .6; continue; }
    D[i][j] = Math.min(D[i - 1][j - 1] + sub(a[i - 1], b[j - 1]), D[i - 1][j] + .6, D[i][j - 1] + .6);
  }
  const out = [];
  let i = n, j = m;
  while (i || j) {
    if (i && j && Math.abs(D[i][j] - D[i - 1][j - 1] - sub(a[i - 1], b[j - 1])) < 1e-9) out.unshift([a[--i], b[--j]]);
    else if (i && Math.abs(D[i][j] - D[i - 1][j] - .6) < 1e-9) out.unshift([a[--i], -1]);
    else out.unshift([-1, b[--j]]);
  }
  return out;
}

export const gloss = (c) => (c >= 0 ? CONCEPTS[c].gloss : '?');
