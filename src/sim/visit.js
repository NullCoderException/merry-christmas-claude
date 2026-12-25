// Somebody from outside comes ashore.
//
// The island up to that evening is exactly the island everyone else sees. From
// then on there is one more person on it, and history goes its own way. The
// stranger is an ordinary person in the simulation: what they say goes through
// Island.exchange, the same few lines that decide whether any islander's word
// is understood, learned or let go. Nothing in here knows, or cares, whether
// the stranger's words survive. The second half only writes down what happens.

import { Rng } from './rng.js';
import { CONCEPTS, CI, N } from './concepts.js';
import { K } from './sim.js';
import { IDEAS } from './kinds.js';
import { SEG, ID, isV, sayable, nuclei } from './phonology.js';

const LAID = 4;              // how many of a kind are laid out side by side
const HELD = .05;            // below this nobody would come out with a word
export const LONGEST = 9;    // sounds in a word a stranger may bring
// Things a castaway might still have with them, if nobody here has made one.
export const GIFTS = ['flute', 'lamp', 'drum', 'pot', 'rope'].map((x) => CI[x]);

const spelt = (segs) => segs.join();
export const canLand = (island, v) => v.ended < 0 && island.world.sites[v.site].env.sea > .45 && v.people.length > 9;

export class Visit {
  constructor(island, village, version = 3) {
    const v = island.villages[village], { year } = island;
    if (!v || !canLand(island, v)) throw new Error('nowhere to land');
    Object.assign(this, { i: island, v, came: year, left: -1, stays: false, log: [], marks: [], events: [], over: false, name: null, version, told: new Map(), tray: null, toldKinds: [], kin: [] });
    const rng = new Rng(`${island.seed}/visit/${year}/${village}`), age = (p) => island.age(p);
    const from = (test) => { const all = v.people.filter((p) => test(age(p)) && !this.company.includes(p)), named = all.filter((p) => p.name >= 0); return named.length ? rng.pick(named) : all.length ? rng.pick(all) : null; };
    this.company = [];
    this.company.push(from((a) => a > 19 && a < 48) || from((a) => a > 14) || v.people[0]);
    this.company.push(from((a) => a > 5 && a < 13) || from((a) => a > 3 && a < 20) || from(() => true));
    this.company.push(from((a) => a > 54) || from((a) => a > 40) || from(() => true));
    // What came ashore with them that nobody here has made: the boat, if they have
    // none, and a thing or two out of it. (The first visits had only the one.)
    const boat = v.tech.has(CI.boat) ? [] : [CI.boat], rest = GIFTS.filter((c) => !v.tech.has(c));
    this.gifts = version === 1 ? [...boat, ...rest].slice(0, 1) : [...boat, ...new Rng(`${island.seed}/wreck/${year}/${village}`).shuffle(rest).slice(0, 2)];
    const p = this.guest = island.makePerson(v, null, null);
    p.guest = true; p.born = year - 27; p.charm = 1;
    island.visit = this;
    island.event('stranger', { v: v.id, p: p.id });
  }

  best(who, c) { return this.i.best(this.company[who], c); }
  knows(c) { return this.i.best(this.guest, c); }

  // --- what a stranger can do. Each is written down, so a visit can be replayed.

  call(segs) {
    this.log.push(['n', 0, 0, segs]);
    const f = this.i.nativize(segs, this.v);
    this.guest.name = this.i.forms.id(f);
    return f;
  }

  // Point at something and be told, or simply be shown it.
  ask(who, c) {
    this.log.push(['a', who, c]);
    const l = this.best(who, c);
    if (l && !this.told.has(c)) this.told.set(c, l);
    if (l) this.i.learn(this.guest, c, l, .3);
    return l;
  }

  // They say a word; the stranger points at what they think it is.
  answer(who, c, pointed) {
    this.log.push(['g', who, c, [pointed]]);
    const { i, guest } = this, s = this.company[who], l = this.best(who, c);
    if (!l) return 0;
    if (!this.told.has(c)) this.told.set(c, l);
    if (pointed === c) { i.align(s, c, l, .04); i.learn(guest, c, l, .3); i.align(guest, c, l, .05); } else {
      for (let k = c * K; k < c * K + K; k++) if (s.lex[k] === l) s.wt[k] *= .86;
      i.learn(guest, c, l, .3);
    }
    return l;
  }

  // The stranger says something while pointing at c. `view` is what else is there to be meant.
  say(who, c, segs, view = []) {
    this.log.push(['s', who, c, segs, view]);
    const { i, v, guest } = this, h = this.company[who];
    const { l, made } = this.word(c, segs, h);
    i.learn(guest, c, l, .5);
    let d = c, w = 0;
    for (const x of view) if (x !== c) for (let k = x * K; k < x * K + K; k++) if (h.wt[k] > w && i.cur[h.lex[k]] === i.cur[l]) { w = h.wt[k]; d = x; }
    const before = this.weight(h, c, l), had = i.best(h, c);
    const r = i.exchange(guest, h, v, c, l, made, d, c, false);
    return { l, made, ok: r === 1, taken: i.guess, learned: this.weight(h, c, l) > before && r !== 1, had, uses: i.best(h, c) === l };
  }

  // Show them a thing they have never seen, and say what it is. It spreads as a
  // new craft does when one of their own makes it: some of the village is there.
  give(c, segs) {
    this.log.push(['c', 0, c, segs]);
    const { i, v, guest } = this;
    v.tech.add(c);
    if (!i.tech.has(c)) i.tech.set(c, i.year);
    const { l, made } = this.word(c, segs, this.company[0], 'gift');
    i.learn(guest, c, l, .5);
    let n = 0;
    for (const q of v.people) if (q !== guest && i.age(q) > 5 && i.rng.chance(.4)) { i.learn(q, c, l, .3); n++; }
    i.event('gift', { v: v.id, p: guest.id, c, l, form: i.cur[l] });
    if (c === CI.boat && !i.boats) {
      i.boats = true;
      i.travel = i.world.costs({ boats: true, blocked: i.blocked });
      i.event('boats', { v: v.id });
    }
    return { l, made, n };
  }

  // --- one idea, several words -----------------------------------------------
  // Supper is laid out side by side, and somebody says which is which. What gets
  // laid out depends on what is caught here and which of it they have words for.

  // The word this person would use to pick one out of those laid out, or 0.
  kindWord(who, k, s, view) { const x = this.i.kinds.choose(this.company[who], k, s, view); return x ? x.w : 0; }

  // Without `who` and `sorts` they are chosen; a replay says what they were.
  lay(k = 0, who = -1, sorts = null) {
    const { i, v } = this, { kinds } = i;
    if (!kinds) return null;
    if (!sorts) {
      const near = kinds.state(v).near[k], about = IDEAS[k].sorts.map((x) => x.s).filter((s) => near[s] > .12);
      for (const w of [0, 2]) {
        const r = new Rng(`${i.seed}/supper/${i.year}/${v.id}/${k}`), forms = new Set(), named = [], more = [], none = [];
        for (const s of r.shuffle(about.slice())) {
          const l = this.kindWord(w, k, s, about), f = l && kinds.cur(l);
          if (!l) none.push(s); else if (forms.has(f)) more.push(s); else { forms.add(f); named.push(s); }
        }
        // one without a word of its own goes last, if there is one
        const last = none.slice(0, 1), row = [...[...named, ...more].slice(0, LAID - last.length), ...last];
        if (new Set(row.map((s) => this.kindWord(w, k, s, row)).filter(Boolean).map((l) => kinds.cur(l))).size > 1) { who = w; sorts = row; break; }
      }
      if (!sorts) return null;
    }
    this.log.push(['l', who, k, sorts]);
    return this.tray = { k, who, sorts };
  }

  // They point at one of them and say which it is.
  teach(s) {
    const { k, who, sorts } = this.tray, w = this.kindWord(who, k, s, sorts);
    this.log.push(['t', who, k, [s]]);
    if (w) { this.i.kinds.learn(this.guest, k, w, s, .3); if (!this.toldKinds.some((x) => x.k === k && x.s === s)) this.toldKinds.push({ k, s, w }); }
    return w;
  }

  // They say one of the words, and the stranger points.
  pick(s, pointed) {
    const { k, who, sorts } = this.tray, w = this.kindWord(who, k, s, sorts), { kinds } = this.i;
    this.log.push(['p', who, k, [s, pointed]]);
    if (!w) return false;
    const ok = this.kindWord(who, k, pointed, sorts) === w;
    if (ok) for (const p of [this.company[who], this.guest]) { if (p === this.guest) kinds.learn(p, k, w, pointed, .3); kinds.align(p, k, w, pointed, .04, sorts); } else kinds.learn(this.guest, k, w, s, .3);
    return ok;
  }

  // The stranger points at one and says something. If it is only the plain word, it changes nothing.
  sayKind(s, segs) {
    const { i, v, guest } = this, { kinds } = i, { k, who, sorts } = this.tray, h = this.company[who], form = i.nativize(segs, v), same = spelt(form);
    this.log.push(['w', who, k, [s], segs]);
    const plain = i.best(h, IDEAS[k].c);
    if (plain && spelt(i.segs(plain)) === same) return { plain: true, form };
    let w = 0, a = 0, made = false;
    for (const p of [guest, h]) for (const x of kinds.mind(p, k)) if (spelt(kinds.segs(x.w)) === same && x.a[s] + .01 > a) { a = x.a[s] + .01; w = x.w; }
    if (!w) for (const x of kinds.state(v).words) if (kinds.words[x].k === k && spelt(kinds.segs(x)) === same) { w = x; break; }
    if (!w) {
      // a word of theirs for something else, or one nobody has heard before
      let c = 0, l = 0;
      for (; c < N && !l; c++) { const b = i.best(h, c); if (b && spelt(i.segs(b)) === same) { l = b; break; } }
      w = kinds.make(v, k, form.slice(), l ? 'stretch' : 'stranger', { by: guest.id, s, ...(l ? { parts: [c], of: [l] } : {}) });
      this.kin.push({ w, k, s }); made = true;
    }
    kinds.learn(guest, k, w, s, .35);
    const has = kinds.choose(h, k, s, sorts), guess = kinds.hears(h, k, w, sorts), knew = this.kindHeld(h, k, w, s);
    if (i.opt.learning) kinds.settle(guest, h, k, kinds.mind(guest, k).find((x) => x.w === w), s, guess, sorts, i.age(h) < 16);
    return { w, made, form, ok: guess === s, guess, had: has ? has.w : 0, learned: guess !== s && this.kindHeld(h, k, w, s) > knew };
  }
  kindHeld(p, k, w, s) { const x = this.i.kinds.mind(p, k).find((y) => y.w === w); return x ? x.a[s] : 0; }

  // Go in the spring, or live out a life here.
  end(stays) {
    this.log.push(['e', stays ? 1 : 0, 0]);
    this.stays = this.guest.stays = !!stays;
    this.over = true;
    this.start();
  }

  weight(p, c, l) { for (let k = c * K; k < c * K + K; k++) if (p.lex[k] === l) return p.wt[k]; return 0; }

  // Which word is this? One of theirs, if it sounds like one of theirs.
  word(c, segs, h, kind) {
    const { i, v, guest } = this, form = i.forms.id(i.nativize(segs, v));
    let l = 0, w = 0;
    for (const p of [guest, h]) for (let k = 0; k < N * K && !l; k++) {
      const cc = (k / K) | 0;
      if (p.wt[k] > HELD && i.cur[p.lex[k]] === form) { const x = p.wt[k] + (cc === c ? 9 : 0); if (x > w) { w = x; this.found = p.lex[k]; } }
    }
    if (w) l = this.found;
    if (!l) for (const x of v.lexemes) if (i.cur[x] === form && !i.lexemes[x].quiet) { l = x; break; }
    let made = 0;
    if (!l) {
      l = i.makeLexeme(v, i.forms.get(form).slice(), 'stranger', { by: guest.id, c });
      made = 1; guest.coined++;
    }
    const x = i.lexemes[l], coined = x.how === 'stranger';
    const known = this.marks.find((m) => m.root === x.root && m.c === c);
    if (known && kind) known.kind = kind;
    const again = kind === 'gift' && coined && !made && !known; // their own word from this morning, for a second thing
    if (again) for (const m of this.marks) if (m.root === x.root) m.any = false;
    if (!known && (made || !this.meant(x.root, c))) {
      if (!made) (x.spread = x.spread || []).push(i.year, c, guest.id);
      if (!coined || made || again) this.marks.push({ kind: kind || (coined ? 'coined' : 'mistake'), l, root: x.root, c, any: coined && !again, form, said: segs.slice(), track: [], usual: new Map(), at: new Set([v.id]), gone: -1, last: [] });
    }
    return { l, made };
  }

  // How many of the village would have anything to call this?
  named(c) { const all = this.v.people.filter((p) => p !== this.guest && this.i.age(p) > 5); return all.filter((p) => this.i.best(p, c)).length / all.length; }

  // Does anybody on the island already use a relative of this word for c?
  meant(root, c) {
    for (const u of this.i.villages) if (u.ended < 0) for (const p of u.people) if (p !== this.guest) for (let k = c * K; k < c * K + K; k++) if (p.wt[k] > HELD && this.i.lexemes[p.lex[k]].root === root) return true;
    return false;
  }

  // --- keeping an eye on it ---------------------------------------------------
  // From here on it only reads. No dice are rolled.

  start() { this.seen = this.i.lexemes.length; this.fam = new Map(this.marks.map((m) => [m, new Set([m.l])])); this.count(); }

  note(type, m, data) { this.events.push({ y: this.i.year, type, m: this.marks.indexOf(m), ...data }); }

  year() {
    const { i, v, guest: p } = this;
    if (!this.over) return;
    if (this.left < 0) {
      if (!this.stays) {
        v.people.splice(v.people.indexOf(p), 1);
        p.lex = p.wt = p.gram = p.kinds = null; p.palette = null; p.v = -1;
        this.left = i.year;
        this.events.push({ y: i.year, type: 'left', m: -1 });
      } else if (p.died >= 0) { this.left = i.year; this.events.push({ y: i.year, type: 'died', m: -1 }); }
    }
    for (; this.seen < i.lexemes.length; this.seen++) {
      const x = i.lexemes[this.seen];
      if (x.quiet) continue;
      for (const m of this.marks) if (m.gone < 0 && x.root === m.root) {
        this.fam.get(m).add(x.id);
        if (m.any && !m.at.has(x.v)) { m.at.add(x.v); this.note('reach', m, { v: x.v, l: x.id, how: x.how }); }
      }
    }
    this.count();
  }

  count() {
    const { i, guest } = this;
    for (const m of this.marks) {
      if (m.gone >= 0) continue;
      const fam = this.fam.get(m), a = m.any ? 0 : m.c * K, b = m.any ? N * K : a + K;
      let know = 0, say = 0; const who = [];
      for (const u of i.villages) if (u.ended < 0) for (const p of u.people) {
        if (p === guest || !p.lex) continue;
        let has = false, says = false;
        for (let k = a; k < b; k++) if (p.wt[k] > HELD && fam.has(p.lex[k])) { has = true; if (!says && i.best(p, (k / K) | 0) === p.lex[k]) says = true; }
        if (has) { know++; if (who.length < 3) who.push(p.id); }
        if (says) say++;
      }
      m.track.push(i.year, know, say);
      if (know) { m.last = who; m.peak = Math.max(m.peak || 0, know); } else if (i.year > this.came && !(guest.lex && guest.v >= 0)) { m.gone = i.year; this.note('gone', m, { who: m.last }); }
      // the usual word for something, somewhere?
      for (const u of i.villages) for (let c = m.any ? 0 : m.c; c < (m.any ? N : m.c + 1); c++) {
        const t = u.top[c], l = t.length ? t[t.length - 2] : 0, key = u.id * N + c, on = u.ended < 0 && l > 0 && fam.has(l);
        if (on && !m.usual.has(key)) { m.usual.set(key, i.year); if (i.year > this.came) this.note('usual', m, { v: u.id, c, l }); } else if (!on && m.usual.has(key)) { m.usual.delete(key); this.note('unusual', m, { v: u.id, c, by: u.ended < 0 ? l : 0 }); }
      }
    }
  }

  get done() { return this.marks.every((m) => m.gone >= 0); }
}

// --- spelling a stranger's noise ----------------------------------------------

const SPELL = [['tch', 'tʃ'], ['sch', 'ʃ'], ['chr', 'k r'], ['ch', 'tʃ'], ['sh', 'ʃ'], ['th', 'θ'], ['ph', 'f'], ['ng', 'ŋ'], ['ck', 'k'], ['qu', 'k w'], ['wh', 'w'], ['kh', 'x'], ['zh', 'ʒ'], ['ee', 'i'], ['oo', 'u'], ['ou', 'u'], ['ea', 'i'], ['ie', 'i'], ['y', 'j'], ['j', 'dʒ'], ['c', 'k'], ['q', 'k'], ['x', 'k s'], ['č', 'tʃ'], ['š', 'ʃ'], ['ž', 'ʒ'], ['ñ', 'ɲ'], ['ö', 'ø'], ['ü', 'y'], ['å', 'o'], ['ä', 'ɛ'], ['ø', 'ø'], ['æ', 'ɛ']];
// Letters to sounds, as near as an island mouth would come. Null if there is nothing to say.
export function hear(text) {
  let s = text.toLowerCase().normalize('NFC');
  const out = [], put = (x) => { for (const y of x.split(' ')) out.push(ID[y]); };
  while (s && out.length < LONGEST) {
    const m = SPELL.find(([a]) => s.startsWith(a));
    if (m && m[0] === 'y' && out.length && !isV(out[out.length - 1])) { put('i'); s = s.slice(1); continue; } // luby, not lubj
    if (m) { put(m[1]); s = s.slice(m[0].length); continue; }
    const plain = s[0].normalize('NFD')[0];
    if (/[a-z]/.test(plain) && plain in ID) put(plain);
    s = s.slice(1);
  }
  let w = out.filter((x, k) => k === 0 || x !== out[k - 1]).slice(0, LONGEST);
  if (!w.length) return null;
  if (sayable(w)) return w;
  // Too much at once: put a breath between.
  const v = w.find(isV) ?? ID.a, o = [];
  for (const x of w) { const last = o[o.length - 1]; if (o.length && !isV(x) && !isV(last)) o.push(v); if (o.length > 1 && isV(x) && isV(last) && isV(o[o.length - 2])) continue; o.push(x); }
  if (!nuclei(o).length || o.length === 1) o.push(v === o[0] ? ID.a : v);
  w = o.slice(0, LONGEST);
  if (!isV(w[w.length - 1]) && w.length === LONGEST) w.pop();
  return sayable(w) ? w : null;
}

// --- a visit as a scrap of text, short enough for a link --------------------------

const AZ = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', B = 61;
const put = (n) => (n < B ? AZ[n] : '_' + AZ[n - B]);
const wide = (n) => AZ[Math.floor(n / 62)] + AZ[n % 62];
const OPS = 'nagsce', KINDS = 'ltpw'; // the second lot came with version 3

export function pack(visit) {
  let s = visit.version + wide(visit.came) + wide(visit.v.id), view = null;
  for (const [op, who, c, segs = [], seen] of visit.log) {
    if (KINDS.includes(op)) { s += AZ[(OPS.length + 1 + KINDS.indexOf(op)) * 4 + who] + AZ[c] + AZ[segs.length] + segs.map((x) => AZ[x]).join('') + (op === 'w' ? AZ[seen.length] + seen.map(put).join('') : ''); continue; }
    if (seen && JSON.stringify(seen) !== view) { view = JSON.stringify(seen); s += AZ[OPS.length * 4] + wide(seen.length) + seen.map(wide).join(''); }
    s += AZ[OPS.indexOf(op) * 4 + who] + wide(c) + (op === 'g' ? wide(segs[0]) : 'nsc'.includes(op) ? AZ[segs.length] + segs.map(put).join('') : '');
  }
  return s;
}

export function unpack(text) {
  let at = 0;
  const ch = () => { const k = AZ.indexOf(text[at++]); if (k < 0 || at > text.length) throw new Error('not a visit'); return k; };
  const two = () => ch() * 62 + ch();
  const sound = () => { let n; if (text[at] === '_') { at++; n = B + ch(); } else n = ch(); if (!SEG[n]) throw new Error('no such sound'); return n; };
  const idea = () => { const c = two(); if (c >= N) throw new Error('no such idea'); return c; };
  const version = ch();
  if (version < 1 || version > 3) throw new Error('another kind of visit');
  const out = { version, year: two(), village: two(), log: [] };
  let view = [], tray = null;
  while (at < text.length) {
    const k = ch(), op = OPS[k >> 2], who = k & 3;
    if (k >> 2 === OPS.length) { view = Array.from({ length: two() }, idea); continue; }
    const kind = KINDS[(k >> 2) - OPS.length - 1];
    if (kind && version > 2 && who < 3) {
      const c = ch(), sorts = Array.from({ length: ch() }, ch), row = [kind, who, c, sorts], want = { t: 1, p: 2, w: 1 }[kind];
      if (kind === 'l') { if (!IDEAS[c] || sorts.length < 2 || sorts.length > LAID || new Set(sorts).size < sorts.length || sorts.some((s) => !IDEAS[c].sorts[s])) throw new Error('nothing to lay out'); tray = row; } else if (!tray || tray[1] !== who || tray[2] !== c || sorts.length !== want || sorts.some((s) => !tray[3].includes(s))) throw new Error('not laid out');
      if (kind === 'w') { const w = Array.from({ length: ch() }, sound); if (!sayable(w) || w.length > LONGEST + 6) throw new Error('nobody could say that'); row.push(w); }
      out.log.push(row); continue;
    }
    if (!op || who > 2) throw new Error('not a visit');
    const c = idea(), row = [op, who, c];
    if (op === 'g') row.push([idea()]);
    if ('nsc'.includes(op)) {
      const w = Array.from({ length: ch() }, sound);
      if (!sayable(w) || w.length > LONGEST + 6) throw new Error('nobody could say that');
      row.push(w);
      if (op === 's') row.push(view);
    }
    out.log.push(row);
  }
  if (out.log.length > 400 || !out.log.length || out.log[out.log.length - 1][0] !== 'e') throw new Error('unfinished');
  return out;
}

// Do again what somebody did. The island must be standing at the year they came.
export function replay(island, { version, village, log }) {
  const x = new Visit(island, village, version);
  for (const [op, who, c, segs, view] of log) {
    if (x.over) break;
    if (op === 'n') x.call(segs);
    if (op === 'a') x.ask(who, c);
    if (op === 'g') x.answer(who, c, segs[0]);
    if (op === 's') x.say(who, c, segs, view);
    if (op === 'c' && x.gifts.includes(c) && !x.v.tech.has(c)) x.give(c, segs);
    if (op === 'l') x.lay(c, who, segs);
    if ('tpw'.includes(op) && x.tray) { if (op === 't') x.teach(segs[0]); if (op === 'p') x.pick(...segs); if (op === 'w') x.sayKind(segs[0], view); }
    if (op === 'e') x.end(who === 1);
  }
  return x;
}
export const thing = (c) => CONCEPTS[c].id;
