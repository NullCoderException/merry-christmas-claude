// What became of a stranger's words: read back out of the island's records.
import { CONCEPTS, CI, N } from './sim/concepts.js';
import { IDEAS } from './sim/kinds.js';
import { cap, gloss } from './history.js';
import { KindPages } from './kinds.js';
import { num, plural, list, q, W_ } from './prose.js';


// Keep only what is needed to say how things would have gone without the visit.
export function without(island, h, visit) {
  const out = { until: island.past, said: new Map() }, v = island.villages[visit.v.id];
  if (!v || island.past <= visit.came) return null;
  for (const m of visit.marks) {
    const rows = [], t = v.top[m.c], end = v.ended >= 0 ? v.ended - 1 : island.past;
    for (let y = visit.came; y <= end; y += 10) { const l = h.usual(v, m.c, y), w = l ? h.word(l, y) : ''; if (!rows.length || rows[rows.length - 1][1] !== w) rows.push([y, w]); }
    void t; out.said.set(m.c, { rows, end });
  }
  return out;
}

export class VisitPages {
  constructor(h, p) { this.h = h; this.p = p; }
  get x() { return this.h.i.visit; }
  get kinds() { return this._k || (this._k = new KindPages(this.h, this.p)); }
  you(up) { return this.x.mine ? (up ? 'You' : 'you') : up ? 'The stranger' : 'the stranger'; }
  main() { return this.x ? this.x.marks.find((m) => m.kind === 'gift') || this.x.marks.find((m) => m.kind === 'coined') || this.x.marks[0] || null : null; }
  word(m, y = this.x.came) { return W_(m.l, this.h.word(m.l, y)); }
  ofMark(k, t) { return this.x.events.filter((e) => e.m === k && e.y <= t); }

  // One line, as it happens.
  line(e) {
    const { p, h, x } = this, i = h.i, m = e.m >= 0 ? x.marks[e.m] : null, V = (v) => p.village(i.villages[v], e.y);
    if (e.type === 'left') return [`In the spring ${this.you()} ${x.mine ? 'go' : 'goes'}. What was said stays behind.`, 4];
    if (e.type === 'died') { const n = e.y - x.came; return [`${this.you(true)} ${x.mine ? 'die' : 'dies'} in ${p.village(i.villages[x.guest.v] || x.v, e.y)}, ${plural(n, 'year')} after coming ashore.`, 5]; }
    if (e.type === 'gone' && e.y - x.came < 3) return null;
    if (e.type === 'gone') return [`${this.last(m, e)} ${m.kind === 'mistake' ? `Nobody says ${this.word(m)} for ‘${gloss(m.c)}’ any more.` : `The word ${this.word(m)} is gone.`}`, 5];
    if (e.type === 'reach') return e.how === 'borrowed' ? [`They have started saying ${p.word(e.l, e.y)} in ${V(e.v)} too. It is ${this.x.mine ? 'your' : 'the stranger’s'} word.`, 4.2] : null;
    if (e.type === 'usual' && this.first(e)) return e.c === m.c ? [`In ${V(e.v)} ${p.word(e.l, e.y)} is simply the word for ‘${gloss(e.c)}’ now.`, 4] : [`In ${V(e.v)} ${p.word(e.l, e.y)}, which was for ‘${gloss(m.c)}’, has come to mean ‘${gloss(e.c)}’.`, 4.4];
    if (e.type === 'unusual' && e.by && e.c === m.c && this.settled(e)) return [`In ${V(e.v)} they say ${p.word(e.by, e.y)} for ‘${gloss(e.c)}’ now, and not ${this.x.mine ? 'your' : 'the stranger’s'} word.`, 3.8];
    return null;
  }
  first(e) { return !this.x.events.some((o) => o !== e && o.type === 'usual' && o.m === e.m && o.v === e.v && o.c === e.c && o.y < e.y); }
  // not just a wobble between two counts
  settled(e) { return !this.x.events.some((o) => o.type === 'usual' && o.m === e.m && o.v === e.v && o.c === e.c && o.y >= e.y && o.y < e.y + 25); }
  last(m, e) {
    const who = e.who.map((k) => this.h.i.people[k]).filter(Boolean); if (!who.length) return '';
    const w = who[0], n = this.p.person(w.id), age = (w.died >= 0 ? w.died : e.y) - w.born;
    if (who.length > 1) return `${list(who.map((x) => this.p.person(x.id)))} were the last who knew it.`;
    return w.died >= 0 && w.died <= e.y ? `${n} dies at ${num(age)}, the last who knew it.` : `${n}, the last who knew it, has stopped.`;
  }

  // how many people were coming out with it in year t
  sayers(m, t) { let s = 0, y = -1, k = 0; for (let j = 0; j < m.track.length && m.track[j] <= t; j += 3) { y = m.track[j]; k = m.track[j + 1]; s = m.track[j + 2]; } return { y, know: k, say: s }; }

  fate(m, k, t) {
    const { h, p, x } = this, i = h.i, ev = this.ofMark(k, t), gone = ev.find((e) => e.type === 'gone'), now = [];
    for (const v of h.villages(t)) for (let c = m.any ? 0 : m.c; c < (m.any ? N : m.c + 1); c++) { const l = h.usual(v, c, t); if (l && h.root(l) === m.root) now.push({ v, c, l }); }
    const W = this.word(m), at = p.village(x.v, x.came);
    let s = m.kind === 'gift' ? `<p>${this.you(true)} had something nobody in ${at} had seen, ${article(m.c)}, and said it was ${W}.</p>`
      : m.kind === 'coined' ? `<p>${this.you(true)} pointed at ${q(m.c)} and said ${W}.</p>`
        : `<p>${this.you(true)} pointed at ${q(m.c)} and said ${W}, which was their word for ${q(this.meant(m))}.</p>`;
    const { know, say } = this.sayers(m, t);
    if (gone) {
      const n = gone.y - x.came, key = gone.who[0] + ':' + gone.y, d = this.told.has(key) ? `It went with ${this.p.person(gone.who[0])} too.` : this.last(m, gone).replace(/ dies at /, ' died at ').replace(/ has stopped\./, ' gave it up.');
      this.told.add(key); s += `<p>${n <= 1 ? 'It did not last the year.' : `It lasted ${plural(n, 'year')}. At most ${plural(m.peak || 0, 'person', 'people')} knew it. ${d}`}</p>`;
      const kids = m.any ? h.children(m.l, t).filter((c) => h.living(c, t) && (h.senses(c, t).length || i.lexemes[c].quiet)) : [];
      if (kids.length) s += `<p>But it was built into other words before it went, and is still in ${list(kids.slice(0, 4).map((c) => `${p.word(c, t)}${i.lexemes[c].c >= 0 ? ' ' + q(i.lexemes[c].c) : ''}`))}.</p>`;
    } else if (now.length) {
      const senses = [...new Set(now.map((r) => r.c))], vs = new Set(now.map((r) => r.v)).size;
      s += `<p>In the year ${t} it is the usual word in ${plural(vs, 'village')}${senses.length === 1 && senses[0] === m.c ? '' : `, for ${list(senses.map(q))}`}.</p><ul class="rows">${now.slice(0, 16).map((r) => `<li><span class="grow">${p.word(r.l, t)} <span class="small soft">${senses.length > 1 ? `‘${gloss(r.c)}’, ` : ''}${p.village(r.v, t)}</span></span>${this.say(r.l, t)}</li>`).join('')}</ul>`;
      const far = now.map((r) => [h.life(r.l, t).length, r]).sort((a, b) => b[0] - a[0])[0][1];
      s += `<div class="btns"><button class="btn quiet" data-w="${far.l}">Its life so far</button></div>`;
    } else if (know) s += `<p>${say ? `${cap(plural(say, 'person', 'people'))} still ${say === 1 ? 'says' : 'say'} it. It has not become anybody’s usual word.` : `${cap(plural(know, 'person', 'people'))} would still know what it meant. Nobody says it first.`}</p>`;
    else s += '<p>It is too soon to say.</p>';
    const alt = this.h.without && this.h.without.said.get(m.c);
    if (alt && !gone && t > x.came + 20) {
      const r = alt.rows.filter(([y]) => y <= t).pop(), lost = alt.end < Math.min(t, this.h.without.until);
      s += `<p class="small soft">On the island where nobody came, ${lost ? `the village was empty by ${alt.end + 1}` : r && r[1] ? `they say <i>${r[1]}</i> for ‘${gloss(m.c)}’ here` : `they have no word for ‘${gloss(m.c)}’ here`}.</p>`;
    }
    return `<h2 class="fate"><span class="w">${h.word(m.l, x.came)}</span> <span class="soft">${gloss(m.c)}</span></h2>${s}`;
  }
  // pictures, each with its word; one picture for each thing pointed at
  kindRow(rows, t) { const { e } = this.kinds; return `<div class="kinds">${rows.map(({ k, s, w }) => `<a data-kind="${w}" class="kind"><span>${e.pic(IDEAS[k], s, w)}</span><i>${e.word(w, t)}</i></a>`).join('')}</div>`; }
  // What became of a name for one kind of fish. Read from the villages' own record of their kinds.
  kindFate(r, t) {
    const { e } = this.kinds, { h, p, x } = this, I = IDEAS[r.k], K = e.k, root = K.words[r.w].root;
    const now = h.villages(t).flatMap((v) => e.split(v, I, t).filter((q) => q.w && K.words[q.w].root === root).map((q) => ({ v, ...q })));
    const seen = Math.max(...K.words.filter((q) => q && q.root === root && q.year <= t).map((q) => q.seen)), n = seen - x.came;
    const life = now.length ? `<p>In the year ${t} it is what most people say in ${plural(new Set(now.map((q) => q.v)).size, 'village')}.</p>${now.map((q) => `<div class="split"><span class="small soft">${p.village(q.v, t)}</span><div class="kinds"><a class="kind" data-kind="${q.w}"><span>${q.sorts.map((s) => e.pic(I, s, q.w)).join('')}</span><i>${e.word(q.w, t)}</i></a></div></div>`).join('')}`
      : t <= x.came + 5 ? '<p>It is too soon to say.</p>' : seen + 5 >= t ? '<p>Some people still say it. It is nobody’s usual word.</p>' : n < 5 ? '<p>It did not last.</p>' : `<p>It lasted about ${plural(n, 'year')}.</p>`;
    return `<h2 class="fate"><span class="w">${e.word(r.w, x.came)}</span> <span class="soft">a kind of ${gloss(I.c)}</span></h2><p>They could tell this one from the others, but had only the one word for them all. ${this.you(true)} called it <a class="w" data-kind="${r.w}">${e.word(r.w, x.came)}</a>.</p><div class="kinds"><span class="kind"><span>${e.pic(I, r.s, r.w)}</span></span></div>${life}`;
  }
  say(l, t) { return `<button class="say" data-say="${l}" data-t="${t}" aria-label="Hear it"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4.5v-15L8 9zM16 8.2a5 5 0 0 1 0 7.6l-1-1.3a3.3 3.3 0 0 0 0-5zM18.6 5.6a8.6 8.6 0 0 1 0 12.8l-1.1-1.3a6.8 6.8 0 0 0 0-10.2z"/></svg></button>`; }
  // what a borrowed word meant to them on the day
  meant(m) { let b = m.c, n = 0; for (let c = 0; c < N; c++) if (c !== m.c && this.h.usual(this.x.v, c, this.x.came) === m.l) { const s = this.h.share(this.x.v, c, this.x.came); if (s > n) { n = s; b = c; } } return n ? b : this.h.i.lexemes[m.l].c; }

  family(t) {
    const kin = new Set([this.x.guest.id]), all = this.h.i.people; let kids = 0, living = 0;
    for (let k = this.x.guest.id + 1; k < all.length && all[k].born <= t; k++) { const P = all[k].parents; if (P && (kin.has(P[0]) || kin.has(P[1]))) { kin.add(k); if (P.includes(this.x.guest.id)) kids++; if (all[k].died < 0 || all[k].died > t) living++; } }
    return { kids, living };
  }

  page(t) {
    const { x, h, p } = this, g = x.guest, name = h.personName(g.id), Y = this.you(true);
    if (t < x.came) return `<h1>${x.mine ? 'Before you' : 'Before the stranger'}</h1><p>${Y} ${x.mine ? 'come' : 'comes'} ashore at ${p.village(x.v, Math.max(t, x.v.founded))} in ${x.came}. Nothing here knows that yet.</p>`;
    let s = `<h1>${x.mine ? 'What you left' : 'What the stranger left'}</h1><p>${Y} came ashore at ${p.village(x.v, x.came)} in ${x.came}${name ? `, and ${x.mine ? 'were' : 'was'} called <i>${name}</i>` : ''}. `;
    if (!x.stays) s += t > x.came ? `${x.mine ? 'You' : 'They'} left in the spring.</p>` : `It is still that winter.</p>`;
    else {
      const dead = g.died >= 0 && g.died <= t, f = this.family(t);
      s += dead ? `${x.mine ? 'You' : 'They'} stayed, and died in ${g.v === x.v.id ? '' : p.village(h.i.villages[g.v], g.died) + ' in '}${g.died}, aged ${g.died - g.born}.</p>` : `${x.mine ? 'You are' : 'They are'} ${t - g.born} now, and still there.</p>`;
      if (f.kids || dead) s += `<p>${f.kids ? `${cap(plural(f.kids, 'child', 'children'))}. ${f.living ? `${cap(plural(f.living, 'person', 'people'))} alive in ${t} ${f.living === 1 ? 'goes' : 'go'} back to ${x.mine ? 'you' : 'them'}.` : 'Nobody alive now goes back to ' + (x.mine ? 'you.' : 'them.')}` : 'No children.'}</p>`;
    }
    if (!x.marks.length && !x.kin.length) s += `<p>${x.mine ? 'You said' : 'They said'} nothing that was not already theirs. The island is different all the same: somebody was there who had not been.</p>`;
    // what lasted first; what was gone within the year or two, all together
    const lasted = (m) => (m.gone >= 0 && m.gone <= t ? m.gone : 1e4 - { gift: 0, coined: 1, mistake: 2 }[m.kind]) - x.came, row = x.marks.map((m, k) => [m, k]).sort((a, b) => lasted(b[0]) - lasted(a[0])), brief = row.filter(([m]) => lasted(m) <= 2);
    this.told = new Set(); s += row.filter((r) => !brief.includes(r)).map(([m, k]) => this.fate(m, k, t)).join('');
    if (brief.length) s += `<h2>${brief.length === row.length ? 'None of it lasted' : 'What didn’t last'}</h2><p>${cap(list(brief.map(([m]) => `${this.word(m)} for ${q(m.c)}`)))}. Nobody took ${brief.length === 1 ? 'it' : 'them'} up.</p>`;
    s += x.kin.map((r) => this.kindFate(r, t)).join('');
    s += `<div class="btns"><button class="btn" data-share="1">${framed() ? 'Copy this island’s name' : 'Copy a link to this'}</button><button class="btn quiet" data-unvisit="1">The island without ${x.mine ? 'you' : 'them'}</button></div>`;
    const { told, toldKinds } = x;
    if (told.size) s += `<h2>What ${x.mine ? 'you were' : 'the stranger was'} told</h2><ul class="rows">${[...told].map(([c, l]) => `<li><span class="grow">${p.word(l, x.came)}</span><span class="grow soft">${q(c)}</span>${this.say(l, x.came)}</li>`).join('')}</ul>`;
    if (toldKinds.length) s += `<h2>And which is which</h2>${this.kindRow(toldKinds, x.came)}`;
    return s + '<p class="small soft" style="margin-top:16px">A stranger’s words are kept or dropped by the same rules as anybody’s. Most words are dropped.</p>';
  }
}
const framed = () => typeof window !== 'undefined' && window.parent !== window;
const article = (c) => { const g = CONCEPTS[c].gloss; return c === CI.rope ? 'a length of rope' : `a ${g}`; };
