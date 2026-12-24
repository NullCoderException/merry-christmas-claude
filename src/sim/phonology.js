// Sounds, and the ways sounds change.
//
// A word's form is an array of segment ids. Forms are interned, so two words
// that have come to sound the same share one form id, which is exactly what a
// homophone is.

export const SEG = [];          // id -> segment
export const ID = Object.create(null); // ipa -> id

const PLACES = { lab: 0, dent: 1, alv: 2, post: 3, pal: 4, vel: 5, uvu: 6, glot: 7 };

function add(s) {
  s.id = SEG.length;
  SEG.push(s);
  ID[s.ipa] = s.id;
}

// ipa, orthography, place, manner, voiced, ease (how readily a mouth that has
// never spoken falls into it)
const CONSONANTS = `
p p lab stop 0 9|b b lab stop 1 6|t t alv stop 0 10|d d alv stop 1 6|k k vel stop 0 10|g g vel stop 1 5
q q uvu stop 0 .6|ʔ ʼ glot stop 0 1.5
m m lab nas 1 10|n n alv nas 1 10|ɲ ñ pal nas 1 1.5|ŋ ŋ vel nas 1 2.5
ɸ ph lab fric 0 .3|β bh lab fric 1 .3|f f lab fric 0 2|v v lab fric 1 1|θ þ dent fric 0 .3|ð ð dent fric 1 .3
s s alv fric 0 8|z z alv fric 1 1|ʃ š post fric 0 2.5|ʒ ž post fric 1 .4|x x vel fric 0 1.2|ɣ ğ vel fric 1 .4|h h glot fric 0 5
ɬ ł alv fric 0 .4
ts c alv affr 0 1.2|dz ȥ alv affr 1 .3|tʃ č post affr 0 2.5|dʒ ǰ post affr 1 1
l l alv lat 1 6|r r alv rho 1 6|j y pal glide 1 6|w w lab glide 1 6`;

for (const item of CONSONANTS.trim().split(/[|\n]/)) {
  const [ipa, orth, place, manner, voiced, ease] = item.trim().split(' ');
  add({ ipa, orth, v: false, place, p: PLACES[place], manner, voiced: voiced === '1', ease: +ease });
}

// ipa, orthography, height (0 close .. 3 open), backness (0..2), round, ease
const VOWELS = [
  ['i', 'i', 0, 0, 0, 9], ['y', 'ü', 0, 0, 1, .2], ['u', 'u', 0, 2, 1, 8],
  ['e', 'e', 1, 0, 0, 6], ['ø', 'ö', 1, 0, 1, .2], ['o', 'o', 1, 2, 1, 6],
  ['ə', 'ə', 1.5, 1, 0, .5], ['ɛ', 'ę', 2, 0, 0, 1], ['ɔ', 'ǫ', 2, 2, 1, 1],
  ['a', 'a', 3, 1, 0, 12],
];
const LONG = { i: 'ī', ü: 'ǖ', u: 'ū', e: 'ē', ö: 'ȫ', o: 'ō', ə: 'ə̄', ę: 'ę̄', ǫ: 'ǭ', a: 'ā' };
for (const nasal of [0, 1]) for (const long of [0, 1]) for (const [ipa, orth, h, b, round, ease] of VOWELS) {
  const o = long ? LONG[orth] : orth;
  add({
    ipa: ipa + (nasal ? '\u0303' : '') + (long ? 'ː' : ''),
    orth: nasal ? (o + '\u0303').normalize('NFC') : o,
    v: true, q: ipa, h, b, round: !!round, long: !!long, nasal: !!nasal,
    ease: ease * (long ? .06 : 1) * (nasal ? .01 : 1),
  });
}

const vowel = (q, long, nasal) => ID[q + (nasal ? '\u0303' : '') + (long ? 'ː' : '')];
export const isV = (id) => SEG[id].v;

// --- interned forms ---------------------------------------------------------

export class Forms {
  constructor() { this.list = []; this.index = new Map(); }
  id(segs) {
    const key = String.fromCharCode(...segs.map((s) => s + 48));
    let id = this.index.get(key);
    if (id === undefined) {
      id = this.list.length;
      this.list.push(segs.slice());
      this.index.set(key, id);
    }
    return id;
  }
  get(id) { return this.list[id]; }
}

export const parse = (text) => text.split(' ').map((x) => {
  if (!(x in ID)) throw new Error('unknown sound ' + x);
  return ID[x];
});
export const ipa = (segs) => segs.map((s) => SEG[s].ipa).join('');
export const spell = (segs) => segs.map((s) => SEG[s].orth).join('');

export function nuclei(segs) {
  const out = [];
  for (let i = 0; i < segs.length; i++) if (isV(segs[i])) out.push(i);
  return out;
}

// Index of the stressed vowel. A vowel right after another vowel is treated as
// an off-glide of the same syllable.
export function stressIndex(segs, stress) {
  const n = nuclei(segs).filter((i) => i === 0 || !isV(segs[i - 1]));
  if (!n.length) return -1;
  if (stress === 'initial') return n[0];
  if (stress === 'final') return n[n.length - 1];
  return n[Math.max(0, n.length - 2)];
}

export function syllables(segs) {
  let n = 0;
  for (let i = 0; i < segs.length; i++) if (isV(segs[i]) && (i === 0 || !isV(segs[i - 1]))) n++;
  return n;
}

// Could a mouth say this? Used to block a change in the few words it would wreck.
export function sayable(segs) {
  if (!segs.length || !segs.some(isV)) return false;
  if (segs.length === 1 && !SEG[segs[0]].long && !SEG[segs[0]].nasal) return false;
  let run = 0, vr = 0, seen = false;
  for (let i = 0; i < segs.length; i++) {
    if (isV(segs[i])) {
      if (!seen && run > 2) return false;
      if (seen && run > 3) return false;
      if (++vr > 2) return false;
      run = 0; seen = true;
    } else {
      run++; vr = 0;
      if (i > 0 && !isV(segs[i - 1])) {
        const a = SEG[segs[i - 1]], b = SEG[segs[i]];
        const son = (s) => (s.manner === 'glide' ? 4 : s.manner === 'lat' || s.manner === 'rho' ? 3 : s.manner === 'nas' ? 2 : s.manner === 'fric' ? 1 : 0);
        if (!seen) { // onset clusters must rise in sonority, s excepted
          if (son(b) <= son(a) && !(a.ipa === 's' || a.ipa === 'ʃ')) return false;
          if (a.id === b.id) return false;
          if (a.manner === 'nas' || a.manner === 'glide' || a.ipa === 'ʔ') return false;
        }
      }
    }
  }
  if (run > 2) return false;
  if (run === 2) { // codas must fall
    const a = SEG[segs[segs.length - 2]], b = SEG[segs[segs.length - 1]];
    const rank = { glide: 4, lat: 3, rho: 3, nas: 2, fric: 1, affr: 0, stop: 0 };
    if (rank[b.manner] > rank[a.manner]) return false;
    if (a.id === b.id) return false;
  }
  return true;
}

function segDistance(a, b) {
  if (a === b) return 0;
  const x = SEG[a], y = SEG[b];
  if (x.v !== y.v) return 1;
  if (x.v) {
    const d = Math.abs(x.h - y.h) * .2 + Math.abs(x.b - y.b) * .15 + (x.round !== y.round ? .1 : 0)
      + (x.long !== y.long ? .15 : 0) + (x.nasal !== y.nasal ? .15 : 0);
    return d < .8 ? d : .8;
  }
  const d = Math.min(3, Math.abs(x.p - y.p)) * .18 + (x.manner !== y.manner ? .3 : 0) + (x.voiced !== y.voiced ? .15 : 0);
  return d < .9 ? d : .9;
}

const row = new Float64Array(64);
// 0 = the same word, 1 = nothing alike.
export function formDistance(a, b) {
  const n = a.length, m = b.length;
  for (let j = 0; j <= m; j++) row[j] = j * .7;
  for (let i = 1; i <= n; i++) {
    let diag = row[0];
    row[0] = i * .7;
    for (let j = 1; j <= m; j++) {
      const sub = diag + segDistance(a[i - 1], b[j - 1]);
      diag = row[j];
      let best = sub;
      if (row[j] + .7 < best) best = row[j] + .7;
      if (row[j - 1] + .7 < best) best = row[j - 1] + .7;
      row[j] = best;
    }
  }
  const d = row[m] / Math.max(n, m);
  return d > 1 ? 1 : d;
}

// --- sound change -----------------------------------------------------------
//
// A change is a mapping between sounds plus the surroundings in which it
// happens. It applies to every word that qualifies, without exceptions other
// than words it would leave unsayable: the neogrammarian hypothesis, more or
// less as Leipzig left it in 1878.

const V = (s, i) => i >= 0 && i < s.length && isV(s[i]);
const C = (s, i) => i >= 0 && i < s.length && !isV(s[i]);
const isI = (id) => { const g = SEG[id]; return g.v ? g.h === 0 && g.b === 0 : g.ipa === 'j'; };
const isFront = (id) => { const g = SEG[id]; return g.v ? g.b === 0 : g.ipa === 'j'; };
const isNas = (id) => SEG[id].manner === 'nas';

export const ENV = {
  any: { sign: '', say: 'everywhere', test: () => true },
  between: { sign: 'V _ V', say: 'between vowels', test: (s, i) => V(s, i - 1) && V(s, i + 1) },
  beforeI: { sign: '_ i', say: 'before i', test: (s, i) => i + 1 < s.length && isI(s[i + 1]) },
  beforeFront: { sign: '_ {i, e}', say: 'before front vowels', test: (s, i) => i + 1 < s.length && isFront(s[i + 1]) },
  initial: { sign: '# _', say: 'at the start of a word', test: (s, i) => i === 0 },
  initialV: { sign: '# _ V', say: 'at the start of a word', test: (s, i) => i === 0 && V(s, 1) },
  final: { sign: '_ #', say: 'at the end of a word', test: (s, i) => i === s.length - 1 },
  coda: { sign: '_ {C, #}', say: 'at the end of a syllable', test: (s, i) => (i > 0) && (i === s.length - 1 || C(s, i + 1)) },
  beforeC: { sign: '_ C', say: 'before a consonant', test: (s, i) => i > 0 && C(s, i + 1) },
  // vowels
  lastV: { sign: '_ #', say: 'at the end of longer words', test: (s, i) => i === s.length - 1 && syllables(s) > 1 && !V(s, i - 1) },
  weakMid: { sign: 'VC _ CV', say: 'in the unstressed middle of a word', test: (s, i, st) => i !== st && C(s, i - 1) && V(s, i - 2) && C(s, i + 1) && V(s, i + 2) },
  weak: { sign: 'unstressed', say: 'in unstressed syllables', test: (s, i, st) => i !== st && !V(s, i + 1) && !V(s, i - 1) },
  stressed: { sign: 'stressed', say: 'under stress', test: (s, i, st) => i === st },
  stressedOpen: { sign: 'stressed, _ CV', say: 'in open stressed syllables', test: (s, i, st) => i === st && C(s, i + 1) && V(s, i + 2) && syllables(s) > 1 },
  beforeCC: { sign: '_ CC', say: 'before two consonants', test: (s, i) => C(s, i + 1) && (C(s, i + 2) || i + 2 === s.length) },
  mutation: { sign: '_ C i', say: 'when the next syllable has i', test: (s, i) => { let j = i + 1; while (C(s, j)) j++; return j > i + 1 && j < s.length && isI(s[j]); } },
  beforeNasal: { sign: '_ N', say: 'before a nasal', test: (s, i) => i + 1 < s.length && isNas(s[i + 1]) },
  plainV: { sign: '', say: 'everywhere', test: (s, i) => !V(s, i + 1) && !V(s, i - 1) },
};

// Changes that look at two sounds at once.
const SPECIAL = {
  nasalize(s) { // VN -> Ṽ at the end of a syllable
    const o = [];
    for (let i = 0; i < s.length; i++) {
      const g = SEG[s[i]];
      if (g.v && i + 1 < s.length && isNas(s[i + 1]) && (i + 2 === s.length || C(s, i + 2)) && !V(s, i - 1)) {
        o.push(vowel(g.q, g.long, true));
        i++;
      } else o.push(s[i]);
    }
    return o;
  },
  geminate(s) { // stop + obstruent -> long obstruent, as Latin octo > Italian otto
    const o = s.slice();
    for (let i = 1; i + 2 < s.length; i++) {
      const a = SEG[s[i]], b = SEG[s[i + 1]];
      if (!a.v && !b.v && V(s, i - 1) && V(s, i + 2) && a.manner === 'stop' && b.manner !== 'glide' && b.manner !== 'affr') o[i] = s[i + 1];
    }
    return o;
  },
  degeminate(s) { return s.filter((x, i) => i === 0 || x !== s[i - 1] || isV(x)); },
  homorganic(s) { // a nasal borrows the place of what follows
    const o = s.slice();
    for (let i = 0; i + 1 < s.length; i++) {
      const b = SEG[s[i + 1]];
      if (!isNas(s[i]) || b.v || b.manner === 'nas' || b.manner === 'glide') continue;
      o[i] = b.p === 0 ? ID.m : b.p >= 5 ? ID['ŋ'] : ID.n;
    }
    return o;
  },
  prothesis(s) { // sC- -> esC-, as Latin schola > Spanish escuela
    return s.length > 2 && C(s, 0) && C(s, 1) && ['s', 'ʃ'].includes(SEG[s[0]].ipa) ? [ID.e, ...s] : s;
  },
  epenthesis(s) { // CC- -> CVC-, copying the vowel
    if (s.length < 3 || !C(s, 0) || !C(s, 1) || SEG[s[1]].manner === 'glide') return s;
    const v = s.find(isV);
    return [s[0], vowel(SEG[v].q, false, false), ...s.slice(1)];
  },
  shedCluster(s) { // initial CC- loses its first member, as English knee, gnaw
    return s.length > 2 && C(s, 0) && C(s, 1) && SEG[s[1]].manner !== 'glide' ? s.slice(1) : s;
  },
  compensate(s) { // a lost syllable-final h, s or ʔ leaves a long vowel behind
    const o = [];
    for (let i = 0; i < s.length; i++) {
      const g = SEG[s[i]];
      if (!g.v && ['h', 'ʔ', 'x', 'ɣ'].includes(g.ipa) && V(s, i - 1) && !V(s, i - 2) && (i === s.length - 1 || C(s, i + 1))) {
        const p = SEG[o[o.length - 1]];
        o[o.length - 1] = vowel(p.q, true, p.nasal);
      } else o.push(s[i]);
    }
    return o;
  },
  glideHiatus(s) { // two vowels that met are pulled apart by a glide
    const o = [];
    for (let i = 0; i < s.length; i++) {
      o.push(s[i]);
      if (V(s, i) && V(s, i + 1) && !(SEG[s[i + 1]].h === 0)) o.push(SEG[s[i]].b === 2 ? ID.w : ID.j);
    }
    return o;
  },
};

export function applyRule(rule, segs, stress) {
  let out;
  if (rule.fn) out = SPECIAL[rule.fn](segs);
  else {
    const env = ENV[rule.env].test;
    const st = stressIndex(segs, stress);
    out = [];
    for (let i = 0; i < segs.length; i++) {
      const to = rule.map[segs[i]];
      if (to !== undefined && env(segs, i, st)) for (const t of to) out.push(t);
      else out.push(segs[i]);
    }
  }
  // Two of the same vowel left side by side become one long one.
  for (let i = out.length - 1; i > 0; i--) {
    const a = SEG[out[i - 1]], b = SEG[out[i]];
    if (a.v && b.v && a.q === b.q) out.splice(i - 1, 2, vowel(a.q, true, a.nasal || b.nasal));
  }
  if (out.length === segs.length && out.every((x, i) => x === segs[i])) return segs;
  if (!sayable(out) || out.length > 14) return segs;
  return out;
}

const cmap = (pairs) => {
  const m = {};
  for (const p of pairs.split(' ')) {
    const [a, b] = p.split('>');
    m[ID[a]] = b === '0' ? [] : b.split('+').map((x) => ID[x]);
  }
  return m;
};
// vowel map that carries nasality (and length unless told otherwise)
const vmap = (pairs, { long = null, toLong = null } = {}) => {
  const m = {};
  for (const p of pairs.split(' ')) {
    const [a, b] = p.split('>');
    for (const n of [false, true]) for (const l of [false, true]) {
      if (long !== null && l !== long) continue;
      const L = toLong === null ? l : toLong;
      m[vowel(a, l, n)] = b === '0' ? [] : b.includes('+')
        ? b.split('+').map((q) => vowel(q, false, n)) : [vowel(b, L, n)];
    }
  }
  return m;
};
const QS = VOWELS.map((v) => v[0]);
const ALLV = QS.map((q) => `${q}>${q}`).join(' ');
const DROPV = QS.map((q) => `${q}>0`).join(' ');

// name, weight, env, map, a real-world parallel. Weights are rough guesses at
// how often such a change is met with in the histories of real languages.
const T = [
  ['voicing', 5, 'between', cmap('p>b t>d k>g ts>dz tʃ>dʒ s>z f>v θ>ð x>ɣ ʃ>ʒ'), 'Latin vita became Spanish vida this way.'],
  ['softening of voiced stops', 5, 'between', cmap('b>v d>ð g>ɣ'), 'Spanish does this in every lado.'],
  ['softening to breath', 3, 'between', cmap('p>f t>θ k>x'), 'Biblical Hebrew and Tuscan both did it.'],
  ['loss between vowels', 5, 'between', cmap('ɣ>0 ð>0 h>0 ʔ>0 β>0'), 'Latin videre lost its d on the way to French voir.'],
  ['rhotacism', 3, 'between', cmap('z>r'), 'Latin flos, floris; English was, were.'],
  ['tapping', 1.5, 'between', cmap('d>r'), 'American English says water like this.'],
  ['hushing of p', 3, 'any', cmap('p>f'), 'Latin pater is English father.'],
  ['consonant shift', 1.6, 'any', cmap('p>f t>θ k>x'), 'Grimm’s law, the change that made Germanic.'],
  ['devoicing', 2, 'any', cmap('b>p d>t g>k'), 'The second half of Grimm’s law: Latin duo, English two.'],
  ['f weakens to h', 2.2, 'any', cmap('f>h ɸ>h'), 'Latin filius is Spanish hijo.'],
  ['x weakens to h', 3, 'any', cmap('x>h'), 'The Germanic h of horn, beside Latin cornu.'],
  ['loss of h', 4, 'any', cmap('h>0'), 'Most of Romance, and half of London.'],
  ['th-stopping', 2.5, 'any', cmap('θ>t ð>d'), 'Every Germanic language but English and Icelandic.'],
  ['th-hissing', 1.5, 'any', cmap('θ>s ð>z'), 'How th is heard by much of the world.'],
  ['th-fronting', 1.2, 'any', cmap('θ>f ð>v'), 'London again.'],
  ['softening before front vowels', 5, 'beforeFront', cmap('k>tʃ g>dʒ x>ʃ'), 'Latin centum, Italian cento; English church beside kirk.'],
  ['softening before i', 4.5, 'beforeI', cmap('t>ts d>dz s>ʃ z>ʒ n>ɲ'), 'Japanese and Quebec French both do it.'],
  ['strong softening before i', 2.5, 'beforeI', cmap('t>tʃ d>dʒ s>ʃ k>tʃ'), 'English nature and question.'],
  ['unpacking of affricates', 3, 'any', cmap('ts>s dz>z tʃ>ʃ dʒ>ʒ'), 'French chat, once said with a ch as in church.'],
  ['ž hardens', 1, 'any', cmap('ʒ>dʒ'), 'How French garage becomes English garidge.'],
  ['š retreats', .8, 'any', cmap('ʃ>x ʒ>x'), 'Spanish Quixote, once with a sh.'],
  ['š settles to s', 1, 'any', cmap('ʃ>s ʒ>z'), 'Greek had no sh to borrow Hebrew names with.'],
  ['y hardens at the start', 1.6, 'initial', cmap('j>dʒ'), 'Latin iocus, Italian gioco, English joke.'],
  ['w sharpens to v', 3, 'any', cmap('w>v'), 'Latin, German and much of Slavic.'],
  ['β becomes v', 5, 'any', cmap('β>v ɸ>f'), 'Two lips are harder to hold than lip and teeth.'],
  ['v settles to b', 1, 'initial', cmap('v>b'), 'Spanish and Bengali.'],
  ['ɣ fades', 3, 'any', cmap('ɣ>w'), 'Old English lagu is law.'],
  ['ð hardens', 2, 'any', cmap('ð>d'), 'English burden, once burthen.'],
  ['s weakens at the end of syllables', 3, 'coda', cmap('s>h z>h'), 'Andalusian and Caribbean Spanish.'],
  ['s weakens at the start', 1.4, 'initialV', cmap('s>h'), 'Latin septem, Greek hepta.'],
  ['k retreats to the throat', 1.8, 'any', cmap('k>ʔ'), 'The catch in Hawaiʻi was once a k.'],
  ['t moves to fill the gap', 1, 'any', cmap('t>k'), 'Hawaiian kanaka, person, is tangata elsewhere in Polynesia.', 'nok'],
  ['q comes forward', 3, 'any', cmap('q>k'), 'Turkish did this; Arabic mostly refused.'],
  ['final stops catch in the throat', 2.2, 'final', cmap('p>ʔ t>ʔ k>ʔ'), 'Cockney, Malay and Burmese.'],
  ['final devoicing', 3.5, 'final', cmap('b>p d>t g>k v>f z>s ʒ>ʃ ɣ>x ð>θ dz>ts dʒ>tʃ'), 'German Hund ends in a t.'],
  ['loss of final stops', 2.5, 'final', cmap('p>0 t>0 k>0 b>0 d>0 g>0 ʔ>0'), 'French, Samoan and Mandarin.'],
  ['loss of the final catch', 2, 'any', cmap('ʔ>0'), 'A sound easily mislaid.'],
  ['loss of final fricatives', 2, 'final', cmap('s>0 h>0 x>0 θ>0 f>0'), 'French again: pas, temps, trop.'],
  ['nasals fall together at the end', 2, 'final', cmap('m>n ɲ>n ŋ>n'), 'Greek, Spanish, Finnish.'],
  ['ŋ comes forward', 1.6, 'any', cmap('ŋ>n'), 'Hawaiian again.'],
  ['ñ loses its curl', 1, 'any', cmap('ɲ>n'), 'Uncommon but gentle.'],
  ['l turns to w', 3, 'coda', cmap('l>w'), 'Polish, Brazilian Portuguese, English talk.'],
  ['l becomes r', 1.6, 'between', cmap('l>r'), 'Latin sol, Romanian soare.'],
  ['r becomes l', 1.2, 'any', cmap('r>l'), 'The other direction, just as natural.'],
  ['r is swallowed', 2, 'coda', cmap('r>0'), 'Car, in most of England.'],
  ['ł appears', .8, 'initialV', cmap('l>ɬ'), 'Welsh Llan.'],
  ['ł settles', 2.5, 'any', cmap('ɬ>l'), 'It rarely lasts.'],
  ['ł becomes s', 1, 'any', cmap('ɬ>s'), 'Semitic lost a sound this way.'],
  // vowels
  ['loss of final short vowels', 3, 'lastV', vmap(DROPV, { long: false }), 'English name, once two syllables.'],
  ['loss of final high vowels', 3, 'lastV', vmap('i>0 u>0 y>0', { long: false }), 'Japanese desu, Portuguese in Lisbon.'],
  ['loss of middle vowels', 3, 'weakMid', vmap(DROPV, { long: false }), 'Latin oculus, oclus; English chocolate.'],
  ['blurring of weak vowels', 2.6, 'weak', vmap('e>ə o>ə a>ə ɛ>ə ɔ>ə i>ə u>ə', { long: false }), 'English, Russian, Dutch.'],
  ['weak e and o rise', 2, 'weak', vmap('e>i o>u ɛ>i ɔ>u', { long: false }), 'Southern Italian and Portuguese.'],
  ['loss of ə', 3, 'lastV', vmap('ə>0'), 'The last thing to go in French and English.'],
  ['ə clears to a', 1.4, 'plainV', vmap('ə>a'), 'Kapampangan, whose neighbour Tagalog went to i instead.'],
  ['ə clears to e', 1.4, 'plainV', vmap('ə>e'), 'Modern Hebrew.'],
  ['vowels rise a step', 1.6, 'plainV', vmap('e>i o>u ɛ>e ɔ>o'), 'New Zealand is doing it now.'],
  ['vowels sink a step', 1.6, 'plainV', vmap('i>e u>o', { long: false }), 'Latin pira, Italian pera.'],
  ['e and o open', 1.5, 'stressed', vmap('e>ɛ o>ɔ'), 'Portuguese and Catalan.'],
  ['open e and o close', 2, 'plainV', vmap('ɛ>e ɔ>o'), 'Spanish tidied itself up like this.'],
  ['a drifts back', 1.2, 'stressed', vmap('a>ɔ'), 'English all, Norwegian å.'],
  ['a drifts forward', 1.2, 'stressed', vmap('a>ɛ'), 'Ionic Greek, and Baghdad.'],
  ['i-mutation of back vowels', 3, 'mutation', vmap('u>y o>ø a>ɛ'), 'Mouse, mice; foot, feet; German Mann, Männer.'],
  ['i-mutation of a', 2, 'mutation', vmap('a>e'), 'English man, men.'],
  ['u comes forward', 1.4, 'plainV', vmap('u>y'), 'French lune, Greek, Scots.'],
  ['ü unrounds', 2.6, 'any', vmap('y>i ø>e'), 'Greek, Yiddish, English.'],
  ['long vowels break', 2, 'plainV', vmap('i>a+i u>a+u', { long: true }), 'The Great Vowel Shift: English time, house.'],
  ['long mid vowels rise', 2.4, 'plainV', vmap('e>i o>u', { long: true }), 'The other half of the Great Vowel Shift: feet, moon.'],
  ['long a rises', 1.6, 'plainV', vmap('a>ɔ', { long: true }), 'Old English stān is stone.'],
  ['diphthongs smooth', 2.6, 'diph', null, 'Latin aurum, French or.'],
  ['open syllables lengthen', 2.4, 'stressedOpen', vmap(ALLV, { long: false, toLong: true }), 'Middle English nāme, Italian, German.'],
  ['length is lost', 1.8, 'any', vmap(ALLV, { long: true, toLong: false }), 'Latin’s long vowels, everywhere in Romance.'],
  ['shortening before clusters', 1.4, 'beforeCC', vmap(ALLV, { long: true, toLong: false }), 'English keep, kept.'],
  ['mid vowels rise before nasals', 1.6, 'beforeNasal', vmap('e>i o>u ɛ>e ɔ>o', { long: false }), 'Pin and pen in the American South.'],
  ['nasal vowels clear', 1.8, 'any', null, 'Early Slavic had nasal vowels. Almost everyone but Polish let them go.', 'denasal'],
];

const SPECIAL_T = [
  ['nasal vowels appear', 2.6, 'nasalize', 'VN → Ṽ / _ {C, #}', 'before a nasal at the end of a syllable', 'French bon, Portuguese fim.', 'm n ŋ ɲ'],
  ['clusters double', 3, 'geminate', 'C₁C₂ → C₂C₂', 'where two consonants meet', 'Latin octo, Italian otto.', ''],
  ['double consonants thin', 3, 'degeminate', 'CC → C', 'wherever a consonant was doubled', 'Spanish, French, English: only the spelling remembers.', ''],
  ['nasals match their neighbours', 4, 'homorganic', 'N → place of C / _ C', 'before a consonant', 'Impossible, once in-possible.', 'm n ŋ ɲ'],
  ['a vowel before s-clusters', 2, 'prothesis', '∅ → e / # _ sC', 'at the start of a word', 'Latin schola, Spanish escuela.', 's ʃ'],
  ['a vowel splits clusters', 1.6, 'epenthesis', '∅ → V / # C _ C', 'at the start of a word', 'Turkish and Persian borrow words like this.', ''],
  ['initial clusters shed', 1.8, 'shedCluster', 'CC → C / # _', 'at the start of a word', 'English knee, gnaw, write.', ''],
  ['lost breath leaves length', 3, 'compensate', 'Vh → Vː', 'at the end of a syllable', 'English night, once with a rasp in it.', 'h ʔ x ɣ'],
  ['a glide between vowels', 2, 'glideHiatus', '∅ → {y, w} / V _ V', 'where two vowels meet', 'Dutch and Malay do this without noticing.', ''],
];

SPECIAL.smooth = (s) => {
  const o = [];
  for (let i = 0; i < s.length; i++) {
    const a = SEG[s[i]], b = i + 1 < s.length ? SEG[s[i + 1]] : null;
    if (a.v && b && b.v && a.h > b.h && b.h === 0) {
      o.push(vowel(b.b === 0 ? 'e' : 'o', true, a.nasal || b.nasal));
      i++;
    } else o.push(s[i]);
  }
  return o;
};
SPECIAL.denasal = (s) => s.map((x) => { const g = SEG[x]; return g.v && g.nasal ? vowel(g.q, g.long, false) : x; });

export const RULES = [];
for (const [name, weight, env, map, note, tag] of T) {
  if (env === 'diph') RULES.push({ name, weight, fn: 'smooth', sign: 'ai, au → ē, ō', say: 'everywhere', note });
  else if (tag === 'denasal') RULES.push({ name, weight, fn: 'denasal', sign: 'Ṽ → V', say: 'everywhere', note });
  else RULES.push({ name, weight, env, map, note, tag, say: ENV[env].say, vowel: isV(+Object.keys(map)[0]) });
}
for (const [name, weight, fn, sign, say, note, needs] of SPECIAL_T) {
  RULES.push({ name, weight, fn, sign, say, note, needs: needs ? needs.split(' ').map((x) => ID[x]) : null });
}
RULES.forEach((r, i) => { r.id = i; });

// The change as a linguist would write it, limited to sounds the language had.
export function ruleSign(rule, had = null) {
  if (rule.sign) return rule.sign;
  const from = [], to = [];
  const seen = new Set();
  for (const k of Object.keys(rule.map)) {
    const id = +k, g = SEG[id];
    if (had && !had.has(id)) continue;
    let a = g.orth, b = rule.map[k].map((x) => SEG[x].orth).join('') || '∅';
    if (g.v && (g.nasal || (g.long && rule.map[vowel(g.q, false, false)]))) continue;
    if (seen.has(a)) continue;
    seen.add(a); from.push(a); to.push(b);
  }
  if (!from.length) return had ? ruleSign(rule) : '';
  const same = to.every((x) => x === to[0]);
  const long = rule.vowel && Object.keys(rule.map).length > 24;
  const lhs = long ? 'V' : from.join(', ');
  const rhs = long ? (to[0] === '∅' ? '∅' : SEG[+Object.keys(rule.map)[0]].long ? 'V' : 'V̄') : same ? to[0] : to.join(', ');
  const L = long && SEG[+Object.keys(rule.map)[0]].long ? 'V̄' : lhs;
  const e = ENV[rule.env].sign;
  return `${L} → ${rhs}${e ? ' / ' + e : ''}`;
}

export function ruleTouches(rule, counts) {
  if (rule.fn) return !rule.needs || rule.needs.some((x) => counts[x] > 0);
  for (const k in rule.map) if (counts[k] > 0) return true;
  return false;
}
