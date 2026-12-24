// Asking about endings and helper words, and saying what was found.

import { CONCEPTS, CI } from './sim/concepts.js';
import { NEEDS, THINGS, DEEDS } from './sim/grammar.js';
import { spell } from './sim/phonology.js';
import { cap, gloss } from './history.js';
import { q, num, list } from './prose.js';

const F = NEEDS.length;
const ODD_MANY = { foot: 'feet', tooth: 'teeth', child: 'children', person: 'people', wolf: 'wolves', leaf: 'leaves', fish: 'fish', deer: 'deer', branch: 'branches', belly: 'bellies', body: 'bodies', sky: 'skies', smoke: 'smokes', ash: 'ashes', earth: 'earths', kin: 'kin' };
const PAST = { eat: 'ate', drink: 'drank', see: 'saw', hear: 'heard', speak: 'spoke', sing: 'sang', sleep: 'slept', dream: 'dreamed', die: 'died', live: 'lived', give: 'gave', hold: 'held', go: 'went', come: 'came', fall: 'fell', burn: 'burned', bind: 'bound', wait: 'waited', seek: 'sought', laugh: 'laughed', weep: 'wept', know: 'knew', forget: 'forgot', remember: 'remembered' };
export const english = (c, f) => {
  const g = gloss(c);
  return [() => ODD_MANY[g] || g + 's', () => `at the ${g}`, () => `the ${g}’s`, () => PAST[g] || `did ${g}`, () => `will ${g}`, () => `does not ${g}`][f]();
};
const SHOW = [['bird', 'stone', 'child', 'eye', 'tree', 'star', 'person'], ['house', 'river', 'tree', 'fire', 'path', 'water'], ['mother', 'father', 'person', 'child', 'bird', 'dog'], ['go', 'see', 'eat', 'sleep', 'come', 'speak'], ['come', 'go', 'eat', 'see', 'sleep', 'give'], ['know', 'see', 'go', 'eat', 'sleep', 'hear']].map((a) => a.map((x) => CI[x]));
const BY_USE = (cs) => cs.slice().sort((a, b) => CONCEPTS[b].freq - CONCEPTS[a].freq || a - b);
const HOSTS = NEEDS.map((n) => BY_USE(n.cls === 'n' ? THINGS : DEEDS));
export const needName = (f) => NEEDS[f].gloss;

export class Endings {
  constructor(h) { this.h = h; this.g = h.i.grammar; }

  // What this village did for a need, in a given year.
  way(v, f, t) {
    const st = this.g && this.g.of[v.id];
    if (!st) return null;
    const T = st.top[f];
    let m = 0;
    for (let k = 0; k < T.length && T[k] <= t; k += 3) m = T[k + 1];
    if (!m) return null;
    const x = this.g.markers[m];
    let at = null;
    for (const s of x.track) if (s.y <= t) at = s;
    return at ? { x, at, bound: x.bound >= 0 && x.bound <= t } : null;
  }

  // What to write for it: -a, or -a/-ea where it depends on the word's edge.
  sign(w) {
    if (!w.bound) return spell(w.at.c);
    const dash = (s) => (s.length ? (w.x.side === 'after' ? '-' : '') + spell(s) + (w.x.side === 'before' ? '-' : '') : 'nothing');
    const a = dash(w.at.v), b = dash(w.at.c);
    return a === b ? a : `${a} or ${b}`;
  }

  oddAt(v, l, f, t) {
    const o = (this.g.of[v.id]?.oddLog || []).find((x) => x.l === l && x.need === f && x.since <= t && (x.end < 0 || x.end > t));
    if (!o) return null;
    let form = o.track[1];
    for (let k = 0; k < o.track.length; k += 2) if (o.track[k] <= t) form = o.track[k + 1];
    return { o, form };
  }

  // A word with its ending on. For helpers that still stand alone, two words.
  marked(v, c, f, t) {
    const l = this.h.usual(v, c, t), w = this.way(v, f, t);
    if (!l || (this.h.i.lexemes[l].v !== v.id)) return null;
    const bare = this.h.segs(l, t), odd = this.oddAt(v, l, f, t);
    if (odd) return { l, c, bare, parts: [odd.form], odd: odd.o };
    if (!w) return null;
    if (!w.bound) return { l, c, bare, parts: w.x.side === 'after' ? [bare, w.at.c] : [w.at.c, bare] };
    return { l, c, bare, parts: [this.g.regular(v, bare, w.x, w.at.v, w.at.c, w.at.link)] };
  }

  odd(v, f, t) {
    const out = [], seen = new Set();
    for (const c of HOSTS[f]) {
      const m = this.marked(v, c, f, t);
      if (m && m.odd && !seen.has(m.l)) { seen.add(m.l); out.push(m); }
    }
    return out;
  }

  sample(v, f, t) {
    const all = SHOW[f].map((c) => this.marked(v, c, f, t)).filter(Boolean);
    return all.find((m) => !m.odd && spell(m.parts.flat()) !== spell(m.bare)) || all[0] || null;
  }

  // The marker's whole past, back through the villages it came from.
  life(x, t) {
    const chain = [x];
    while (chain[0].from) chain.unshift(this.g.markers[chain[0].from]);
    const out = [];
    chain.forEach((m, k) => {
      const until = chain[k + 1] ? chain[k + 1].year : t;
      for (const s of m.track) if (s.y <= until && s.how !== 'carried') out.push({ ...s, m, bound: m.bound >= 0 && m.bound <= s.y });
      if (chain[k + 1]) out.push({ y: until, how: 'carried', m: chain[k + 1] });
    });
    return out;
  }
  first(x) { while (x.from) x = this.g.markers[x.from]; return x; }
}

const say = (segs, v) => `<button class="say" data-sounds="${segs.map((s) => s.join('.')).join(',')}" data-sv="${v.id}" aria-label="Hear it"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4.5v-15L8 9zM16 8.2a5 5 0 0 1 0 7.6l-1-1.3a3.3 3.3 0 0 0 0-5zM18.6 5.6a8.6 8.6 0 0 1 0 12.8l-1.1-1.3a6.8 6.8 0 0 0 0-10.2z"/></svg></button>`;
const text = (m) => m.parts.map((s) => spell(s)).join(' ');

export class EndingPages {
  constructor(h, p) { this.h = h; this.p = p; this.e = new Endings(h); }

  // On a village's page: how they put words together.
  village(v, t) {
    const { e } = this;
    if (!e.g || t < 12) return '';
    const rows = NEEDS.map((n) => ({ n, w: e.way(v, n.i, t), m: e.sample(v, n.i, t) }));
    if (!rows.some((r) => r.w)) return '';
    const some = rows.filter((r) => r.w && r.w.bound).length;
    return `<h2>How they build on a word</h2><p class="small soft">${some ? `${cap(num(some))} of these ${some === 1 ? 'is an ending' : 'are endings'} now. The rest are still words of their own.` : 'All of it is still done with whole words.'}</p><ul class="rows">${rows.map(({ n, w, m }) => `<li><a class="small" style="width:37%;border:0" data-marker="${v.id},${n.i}">${n.gloss}</a><span class="grow">${m ? `<a class="w" data-marker="${v.id},${n.i}">${text(m)}</a> <span class="small soft">${english(m.c, n.i)}</span>` : w ? `<i>${e.sign(w)}</i>` : '<span class="small soft">left to be guessed</span>'}</span>${m ? say(m.parts, v) : ''}</li>`).join('')}</ul>`;
  }

  // One way of saying one small thing, in one village.
  marker(v, f, t) {
    const { e, p, h } = this, w = e.way(v, f, t), n = NEEDS[f];
    let s = `<h1>${w ? `<i>${e.sign(w)}</i>` : cap(n.gloss)}</h1><p class="soft">${w ? `‘${n.gloss}’, ` : ''}in ${p.village(v, t)}</p><div class="btns"><button class="btn quiet" data-need="${f}">See it across the island</button></div>`;
    if (!w) s += '<p>They have no settled way of saying this. It is left to be guessed.</p>';
    else {
      const x0 = e.first(w.x), src = x0.src, v0 = h.i.villages[x0.v];
      s += `<p>${w.bound ? 'This is an ending: it can’t be said by itself any more.'.replace('an ending', w.x.side === 'after' ? 'an ending' : 'a beginning, like un- or re-') : 'This is still a word of its own, though one with a job to do.'} It comes from ${p.word(src, x0.year)} ${q(x0.c)}, which ${p.person(x0.by)} pressed into service in ${x0.year}${v0 !== v ? `, in ${p.village(v0, x0.year)}` : ''}.</p>`;
      const now = h.usual(v, x0.c, t);
      if (now && w.bound) s += `<p>${h.root(now) === h.root(src) ? `The word it came from is still here too, as ${p.word(now, t)}. Nobody would think to connect them.` : `For ${q(x0.c)} itself they now say something else: ${p.word(now, t)}.`}</p>`;
      const ms = HOSTS[f].map((c) => e.marked(v, c, f, t)).filter((m) => m && !m.odd), seen = new Set();
      const eg = ms.filter((m) => !seen.has(m.l) && seen.add(m.l)).slice(0, 7);
      if (eg.length) s += `<h2>On ordinary words</h2>${this.rows(eg, f, v, t)}`;
    }
    const odd = e.odd(v, f, t);
    if (odd.length) {
      s += `<h2>Words that go their own way</h2><p class="small soft">${cap(num(odd.length))} of them. Sounds changed in the middle of the joined word that did not change in the bare one, and people say these too often to forget the difference.</p>${this.rows(odd.slice(0, 12), f, v, t)}`;
    }
    if (w) {
      const life = e.life(w.x, t);
      s += `<h2>Its life so far</h2><ul class="life">${life.map((m) => {
        const form = m.how === 'carried' ? '' : `<span class="f">${e.sign({ x: m.m, at: m, bound: m.bound })}</span>`;
        const c = typeof m.how === 'number' ? h.i.changes[m.how] : null;
        const why = m.how === 'word' ? `the word for ${q(e.first(w.x).c)}, doing a second job` : m.how === 'worn' ? 'said so often that it is said carelessly' : m.how === 'joined' ? `too slight to stand alone: it leans on the word ${m.m.side === 'after' ? 'before' : 'after'} it, and is part of it from now on` : m.how === 'carried' ? `taken along to ${p.village(h.i.villages[m.m.v], t)}` : c ? `<span class="rule">${h.sign(c)}</span><br>${h.rule(c).name}` : '';
        return `<li><time>${m.y}</time><div>${form} <div class="why">${why}</div></div></li>`;
      }).join('')}</ul>`;
    }
    const st = e.g && e.g.of[v.id], before = [];
    if (st) for (let k = 0; k < st.top[f].length && st.top[f][k] <= t; k += 3) { const m = e.g.markers[st.top[f][k + 1]]; if (m && (!w || m !== w.x) && !before.some((b) => b.m === m)) before.push({ m, y: st.top[f][k] }); }
    if (before.length) s += `<h2>What they did before</h2>${before.map(({ m, y }) => `<p>From ${y}, <i>${e.sign({ x: m, at: m.track.filter((z) => z.y <= t).pop() || m.track[0], bound: m.bound >= 0 && m.bound <= t })}</i>, out of ${q(e.first(m).c)}. ${m.end >= 0 && m.end <= t ? ({ 'worn away': `By ${m.end} there was nothing left of it to hear.`, replaced: `A fresher way had taken its place by ${m.end}.`, faded: `It never quite caught on, and was gone by ${m.end}.` })[m.why] || '' : ''}</p>`).join('')}`;
    return s;
  }

  rows(ms, f, v, t) {
    return `<ul class="rows">${ms.map((m) => `<li><span class="grow">${this.p.word(m.l, t)} <span class="small soft">${gloss(m.c)}</span></span><span class="grow"><i class="w">${text(m)}</i> <span class="small soft">${english(m.c, f)}</span></span>${say(m.parts, v)}</li>`).join('')}</ul>`;
  }

  // One small thing, all over the island.
  need(f, t) {
    const { e, p, h } = this, live = h.villages(t), rows = live.map((v) => ({ v, w: e.way(v, f, t), m: e.sample(v, f, t) }));
    const by = new Map();
    for (const r of rows) if (r.w) { const k = r.w.x.root; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
    let s = `<h1>${cap(needName(f))}</h1>`;
    if (!by.size) return s + '<p>Nobody has a settled way of saying this yet. Give them a while.</p>';
    const ends = rows.filter((r) => r.w && r.w.bound).length;
    s += `<p>${by.size === 1 ? 'Every way of saying this on the island goes back to the same helping word.' : `${cap(num(by.size))} different words have been put to this use.`} ${ends ? `In ${ends === live.length ? 'every village' : `${num(ends)} of ${num(live.length)} villages`} it has become part of the word.` : 'It is still a word of its own everywhere.'}</p>`;
    for (const [root, rs] of [...by].sort((a, b) => b[1].length - a[1].length)) {
      const x = e.g.markers[root];
      s += `<h2>From ${q(x.c)}</h2><ul class="rows">${rs.map(({ v, w, m }) => `<li><span class="grow"><a class="w" data-marker="${v.id},${f}">${e.sign(w)}</a><br><span class="small soft">${p.village(v, t)}</span></span><span class="grow">${m ? `<i class="w">${text(m)}</i><br><span class="small soft">${english(m.c, f)}</span>` : ''}</span>${m ? say(m.parts, v) : ''}</li>`).join('')}</ul>`;
    }
    const none = rows.filter((r) => !r.w);
    if (none.length) s += `<p class="small soft">Left to be guessed in ${list(none.map((r) => p.village(r.v, t)))}.</p>`;
    return s;
  }

  // Small things worth telling.
  tales(t, add) {
    const { e, p, h } = this;
    if (!e.g) return;
    for (const v of h.villages(t)) for (let f = 0; f < F; f++) {
      const w = e.way(v, f, t);
      if (w && w.bound && t - w.x.bound < 700) {
        const x0 = e.first(w.x), m = e.sample(v, f, t);
        if (m && !m.odd) add('ending', 7.4 + Math.min(1, (t - x0.year) / 900), 'An ending that was a word', `In ${p.village(v, t)} ${p.word(m.l, t)} is ${q(m.c)} and <a class="w" data-marker="${v.id},${f}">${text(m)}</a> is ‘${english(m.c, f)}’. The difference is all that is left of ${p.word(x0.src, x0.year)}, which meant ${q(x0.c)}.`, { marker: [v.id, f, x0.id] });
      }
      if (!w || !w.bound) continue;
      const odd = e.odd(v, f, t).find((m) => spell(m.parts[0]) !== spell(m.bare) && CONCEPTS[m.c].freq > 5);
      if (odd) { const plain = e.g.regular(v, odd.bare, w.x, w.at.v, w.at.c, w.at.link); add('odd', 7.1 + CONCEPTS[odd.c].freq / 40, 'A word that breaks the rule', `By the rule, ‘${english(odd.c, f)}’ in ${p.village(v, t)} ought to be <i>${spell(plain)}</i>. It is <a class="w" data-marker="${v.id},${f}">${text(odd)}</a>. People say it too often to tidy it up.`, { odd: [v.id, f] }); }
    }
    for (const x of e.g.events) if (x.type === 'lost' && x.y <= t && h.alive(h.i.villages[x.v], t)) {
      const v = h.i.villages[x.v], m = e.g.markers[x.m], left = e.odd(v, m.need, t);
      add('worn', 8.6, 'An ending worn to nothing', `By ${x.y}, sound change had eaten the whole of what ${p.village(v, t)} used to say for ‘${NEEDS[m.need].gloss}’.${left.length ? ` ${left.length === 1 ? 'One word remembers' : cap(num(left.length)) + ' words remember'} it${left.length > 3 ? ', among them' : ':'} ${list(left.slice(0, 3).map((o) => `<i>${text(o)}</i> ‘${english(o.c, m.need)}’`))}.` : ''}`, { lost: [v.id, m.need] });
    }
  }
}
