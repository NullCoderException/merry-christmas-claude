// Turning what happened into sentences. HTML strings; every name and word in
// them comes out of the simulation, never from a visitor.
import { CONCEPTS, CI } from './sim/concepts.js';
import { SHAPES } from './sim/sim.js';
import { cap, gloss } from './history.js';

const SMALL = 'no one two three four five six seven eight nine ten eleven twelve'.split(' ');
export const num = (n) => (n < 13 ? SMALL[n] : String(n));
export const plural = (n, a, b = a + 's') => `${num(n)} ${n === 1 ? a : b}`;
export const list = (a) => (a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
export const q = (c) => (c < 0 ? 'something forgotten' : `<a data-c="${c}">‘${gloss(c)}’</a>`);
export const W_ = (l, text) => `<a class="w" data-w="${l}">${text}</a>`;

export class Prose {
  constructor(h) { this.h = h; }
  word(l, t) { return W_(l, this.h.word(l, t)); }
  village(v, t) { return `<a data-v="${v.id}">${this.h.villageName(v, Math.max(t, v.founded)) || (v.id === 0 && t < 5 ? 'the first camp' : 'a village with no name yet')}</a>`; }
  person(p) { return p >= 0 ? `<a data-p="${p}">${this.h.personName(p) || (this.h.i.people[p].guest ? 'the stranger' : 'someone who had no name')}</a>` : 'someone'; }

  // Where a word came from, in a sentence or two.
  origin(l, t) {
    const chain = this.h.chain(l), { x } = chain[0], v = this.h.i.villages[x.v];
    const who = this.person(x.by), when = x.year <= 1 ? 'in the first year' : `in the year ${x.year}`;
    let s;
    if (x.how === 'compound') s = `Put together by ${who} ${when} from ${this.word(x.from[0], x.year)} ${q(x.parts[0])} and ${this.word(x.from[1], x.year)} ${q(x.parts[1])}, to mean ${q(x.c)}.`;
    else if (x.how === 'name') s = `Made ${when} from ${this.word(x.from[0], x.year)} and ${this.word(x.from[1], x.year)}: ${list(x.parts.map(q))}.`;
    else if (x.how === 'stranger') return `${this.brought(x, v, t)}${this.loaned(chain)}`;
    else if (x.how === 'echo') s = `First said ${when} by ${who}, as an imitation of the sound of ${q(x.c)}.`;
    else s = `First said ${when} by ${who}, who needed something to call ${q(x.c)}.`;
    if (v.id !== 0 || x.year > 60) s = s.replace(/\.$/, `, in ${this.village(v, t)}.`);
    return s + this.loaned(chain);
  }
  // The word a visitor left.
  brought(x, v, t) {
    const me = this.h.i.visit && this.h.i.visit.mine;
    return `${me ? 'You brought it' : 'A stranger brought it'} ashore at ${this.village(v, t)} in ${x.year}, and said it for ${q(x.c)}.`;
  }
  loaned(chain) {
    const loans = chain.filter((c) => c.x.how === 'borrowed');
    if (loans.length) {
      const b = loans[loans.length - 1].x, from = this.h.i.lexemes[b.from[0]];
      return ` ${loans.length > 1 ? 'It has been borrowed more than once; most lately' : 'It was borrowed'} from ${this.village(this.h.i.villages[from.v], b.year)} around ${b.year}, where they said ${this.word(b.from[0], b.year)}.`;
    }
    return '';
  }

  // The order the pieces of a saying are spoken in.
  order(pr) {
    const { roles, neg } = SHAPES[pr.shape];
    if (roles === 'SVO') { const V = neg ? [3, 1] : [1]; return { SOV: [0, 2, ...V], SVO: [0, ...V, 2], VSO: [...V, 0, 2] }[pr.order]; }
    if (roles === 'EQ') return pr.headFirst ? [0, 2, 1] : [0, 1, 2];
    if (roles === 'NO') return [2, 0, 2, 1];
    return pr.headFirst ? [1, 0, 3, 2] : [0, 1, 2, 3];
  }
  english(pr, read = null) {
    const { en } = SHAPES[pr.shape];
    const g = pr.cs.map((c, i) => { const r = read ? read[i] : { c }; return r.c < 0 ? '…' : CONCEPTS[r.c].gloss; });
    const s = en.replace(/\{(\d)(?::(\w))?\}/g, (_, k, how) => {
      const w = g[+k], r = read ? read[+k].c : pr.cs[+k];
      if (w === '…') return '…';
      if (how === 'v') return CONCEPTS[r].cls === 'v' ? (/(s|sh|ch|x|o)$/.test(w) ? w + 'es' : w + 's') : `‘${w}’`;
      return how === 'A' ? cap(w) : w;
    });
    return s;
  }
  // What people living there now would take it to mean, when that has changed.
  nowHeard(pr, t) {
    const r = this.h.reheard(pr, t);
    if (r.every((x) => x.same)) return null;
    return { text: this.english(pr, r), lost: r.some((x) => x.c < 0), r };
  }
}
void CI;
