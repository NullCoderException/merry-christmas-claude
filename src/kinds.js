// Asking which things a village tells apart, and showing it.

import { IDEAS, IDEA_OF } from './sim/kinds.js';
import { spell, ipa, syllables } from './sim/phonology.js';
import { cap, gloss } from './history.js';
import { q, num, list } from './prose.js';
import { picture } from './ui/sorts.js';
import { tint, rgb } from './ui/color.js';

const PLAIN = 'rgb(150,176,171)';   // a thing with no word but the plain one
const HERE = .12;                   // below this, a sort is hardly ever met with
const say = (segs, v) => `<button class="say" data-sounds="${segs.join('.')}" data-sv="${v.id}" aria-label="Hear it"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4.5v-15L8 9zM16 8.2a5 5 0 0 1 0 7.6l-1-1.3a3.3 3.3 0 0 0 0-5zM18.6 5.6a8.6 8.6 0 0 1 0 12.8l-1.1-1.3a6.8 6.8 0 0 0 0-10.2z"/></svg></button>`;

export const ideaOf = (c) => IDEA_OF.get(c) || null;

export class Kinds {
  constructor(h) { this.h = h; this.k = h.i.kinds; }

  form(w, t) { const f = this.k.words[w].forms; let at = f[1]; for (let j = 0; j < f.length && f[j] <= t; j += 3) at = f[j + 1]; return at; }
  segs(w, t) { return this.k.forms.get(this.form(w, t)); }
  word(w, t) { return spell(this.segs(w, t)); }

  // [{ w, sorts }] for one idea in one village: a row for each word that covers
  // something, and what is left to the plain word last, as w 0.
  split(v, I, t) {
    const st = this.k && this.k.of[v.id], by = new Map(), rest = [];
    if (!st) return [];
    I.sorts.forEach(({ s }) => {
      const T = st.top[I.k][s];
      let w = 0;
      for (let j = 0; j < T.length && T[j] <= t; j += 3) w = T[j + 1];
      if (w) { if (!by.has(w)) by.set(w, []); by.get(w).push(s); } else if (st.near[I.k][s] > HERE) rest.push(s);
    });
    const out = [...by].map(([w, sorts]) => ({ w, sorts }));
    if (rest.length) out.push({ w: 0, sorts: rest });
    return out;
  }
  many(v, I, t) { return this.split(v, I, t).filter((r) => r.w).length; }

  // A colour for each family of words, in the order they caught on.
  color(w) {
    if (!w) return PLAIN;
    const { words, events } = this.k;
    if (this.upTo !== events.length) {
      this.order = IDEAS.map(() => new Map()); this.upTo = events.length;
      for (const e of events) if (e.type === 'kind') { const m = this.order[e.k], r = words[e.w].root; if (!m.has(r)) m.set(r, m.size); }
    }
    const x = words[w];
    return rgb(tint(this.order[x.k].get(x.root) ?? 0));
  }
  pic(I, s, w) { return picture(I.id, I.sorts[s].id, this.color(w), I.sorts[s].gloss); }

  chain(w) { const out = [this.k.words[w]]; while (out[0].from) out.unshift(this.k.words[out[0].from]); return out; }
  cousins(w, t) {
    const me = this.k.words[w], out = [];
    for (const v of this.h.villages(t)) if (v.id !== me.v) for (const r of this.split(v, IDEAS[me.k], t)) if (r.w && this.k.words[r.w].root === me.root) out.push({ v, ...r });
    return out;
  }
}

export class KindPages {
  constructor(h, p) { this.h = h; this.p = p; this.e = new Kinds(h); }

  link(w, t) { return `<a class="w" data-kind="${w}">${this.e.word(w, t)}</a>`; }

  // One village's way of cutting an idea up: pictures, and under them the word they share.
  strip(v, I, t) {
    const plain = this.h.usual(v, I.c, t);
    return `<div class="kinds">${this.e.split(v, I, t).map(({ w, sorts }) => `<${w ? `a data-kind="${w}"` : plain ? `a data-w="${plain}"` : 'span'} class="kind${w ? '' : ' plain'}"><span>${sorts.map((s) => this.e.pic(I, s, w)).join('')}</span><i>${w ? this.e.word(w, t) : plain ? this.h.word(plain, t) : '…'}</i></${w || plain ? 'a' : 'span'}>`).join('')}</div>`;
  }

  // On an idea's page.
  concept(c, t) {
    const I = ideaOf(c), { h, p, e } = this;
    if (!I || !e.k) return '';
    const rows = h.villages(t).map((v) => ({ v, n: e.many(v, I, t) })).sort((a, b) => b.n - a.n || a.v.id - b.v.id), some = rows.filter((r) => r.n);
    if (!some.length) return '';
    const none = rows.filter((r) => !r.n);
    return `<h2>Which ${gloss(c)}?</h2>${some.map(({ v }) => `<div class="split"><span class="small soft">${p.village(v, t)}</span>${this.strip(v, I, t)}</div>`).join('')}${none.length ? `<p class="small soft" style="margin-top:12px">One word is enough in ${list(none.map((r) => p.village(r.v, t)))}.</p>` : ''}`;
  }

  // On a village's page.
  village(v, t) {
    if (!this.e.k) return '';
    const rows = IDEAS.map((I) => ({ I, n: this.e.many(v, I, t) })).filter((r) => r.n).sort((a, b) => b.n - a.n);
    return rows.length ? `<h2>What they tell apart</h2>${rows.map(({ I }) => `<div class="split"><a class="small soft" data-c="${I.c}">${gloss(I.c)}</a>${this.strip(v, I, t)}</div>`).join('')}` : '';
  }

  // On the page of things to ask for.
  ask() {
    return this.e.k ? `<section><h2>Where one word may not do</h2><div class="pick">${IDEAS.map((I) => `<a class="withpic" data-c="${I.c}">${picture(I.id, I.sorts[0].id, 'rgb(207,224,219)')}${gloss(I.c)}</a>`).join('')}</div></section>` : '';
  }

  made(x) {
    const by = this.p.person(x.by), at = `in ${this.p.village(this.h.i.villages[x.v], x.year)} in ${x.year}`, of = (x.of || []).map((l, k) => `${this.p.word(l, x.year)} ${q(x.parts[k])}`);
    if (x.how === 'compound') return `Put together ${at} by ${by}, from ${of.join(' and ')}.`;
    if (x.how === 'stretch') return `Only ${of[0]} at first, which ${by} tried ${at} when nothing else would do.`;
    return `First said ${at} by ${by}, who needed to say which.`;
  }

  word(w, t) {
    const { e, h, p } = this, x = e.k.words[w], v = h.i.villages[x.v], I = IDEAS[x.k], T = Math.max(t, x.year), chain = e.chain(w), first = chain[0];
    const now = h.alive(v, T) ? e.split(v, I, T).find((r) => r.w === w) : null, S = I.sorts;
    let s = `<h1 class="w">${e.word(w, T)}${say(e.segs(w, T), v)}</h1><p class="soft">/${ipa(e.segs(w, T))}/, ${p.village(v, T)}</p>`;
    s += now ? `<div class="kinds large">${now.sorts.map((j) => `<span class="kind"><span>${e.pic(I, j, w)}</span></span>`).join('')}</div><p>A kind of ${q(I.c)}: ${list(now.sorts.map((j) => S[j].gloss))}.</p>` : `<p>A kind of ${q(I.c)}. It is nobody’s usual word any more.</p>`;
    s += `<p>${this.made(first)}${first.s >= 0 && !(now && now.sorts.includes(first.s)) ? ` It was for ${S[first.s].gloss} then.` : ''}</p>`;
    const life = [];
    chain.forEach((m, j) => {
      const until = chain[j + 1] ? chain[j + 1].year : T;
      for (let f = 0; f < m.forms.length; f += 3) if (m.forms[f] <= until) {
        const ch = m.forms[f + 2], c = ch >= 0 ? h.i.changes[ch] : null;
        life.push([m.forms[f], m.forms[f + 1], c ? `<span class="rule">${h.sign(c)}</span><br>${h.rule(c).name}` : f ? 'worn shorter by use' : m.how === 'inherited' ? `taken along to ${p.village(h.i.villages[m.v], T)}` : m.how === 'borrowed' ? `borrowed into ${p.village(h.i.villages[m.v], T)}` : 'first said']);
      }
    });
    s += `<h2>Its life so far</h2><ul class="life">${life.map(([y, f, why]) => `<li><time>${y}</time><div><span class="f">${spell(e.k.forms.get(f))}</span> <div class="why">${why}</div></div></li>`).join('')}</ul>`;
    const kin = e.cousins(w, T);
    if (kin.length) s += `<h2>Its cousins elsewhere</h2>${kin.map((r) => `<div class="split"><span class="small soft">${p.village(r.v, T)}</span><div class="kinds"><a class="kind" data-kind="${r.w}"><span>${r.sorts.map((j) => e.pic(I, j, r.w)).join('')}</span><i>${e.word(r.w, T)}</i></a></div></div>`).join('')}`;
    return s;
  }

  // One line, as it happens. Most new words come and go unannounced.
  line(x) {
    const { p, e, h } = this, v = h.i.villages[x.v], I = IDEAS[x.k];
    if (!h.alive(v, x.y)) return null;
    if (x.type === 'one') return [`In ${p.village(v, x.y)} they have given up telling one ${gloss(I.c)} from another. One word will do.`, 2];
    const guest = h.i.visit && h.i.visit.kin.some((r) => e.k.words[r.w].root === e.k.words[x.w].root);
    if (x.n > 1 && x.n < 5 && !guest) return null;
    const st = e.k.of[v.id].top[I.k], s = st.findIndex((T) => { for (let j = 0; j < T.length; j += 3) if (T[j] === x.y) return T[j + 1] === x.w; return false; });
    if (s < 0) return null;
    if (guest) return [`In ${p.village(v, x.y)} they say ${this.link(x.w, x.y)} for one kind of ${gloss(I.c)} now. It is ${h.i.visit.mine ? 'your' : 'the stranger’s'} word: ${e.pic(I, s, x.w)}`, 4];
    return [`In ${p.village(v, x.y)} ${x.n === 1 ? `one word for ${q(I.c)} is no longer enough. This is ${this.link(x.w, x.y)}:` : `they now have ${num(x.n)} words for ${q(I.c)}. The latest is ${this.link(x.w, x.y)}:`} ${e.pic(I, s, x.w)}`, x.n === 1 ? 1.6 : 2.2];
  }

  // Small things worth telling.
  tales(t, add) {
    const { e, p, h } = this, live = h.villages(t);
    if (!e.k) return;
    for (const I of IDEAS) {
      const rows = live.map((v) => ({ v, n: e.many(v, I, t), l: h.usual(v, I.c, t) })).sort((a, b) => b.n - a.n || a.v.id - b.v.id), top = rows[0], low = rows.filter((r) => r.l).pop();
      if (top && low && top.n > 2 && top.n - low.n > 1) add('kinds', 7.3 + (top.n - low.n) * .3, `${cap(num(top.n))} words for ${gloss(I.c)}`, `${this.strip(top.v, I, t)}That is ${p.village(top.v, t)}. In ${p.village(low.v, t)} ${low.n ? 'they tell far fewer apart' : `it is all ${p.word(low.l, t)}`}.`, { c: I.c });
      for (const { v } of rows) for (const { w, sorts } of e.split(v, I, t)) {
        const x = w ? e.chain(w)[0] : null;
        if (x && x.how === 'compound' && t - x.year > 150 && syllables(e.segs(w, t)) < 3) add('kindhidden', 6.8 + (t - x.year) / 900, 'A name for one of them', `${e.pic(I, sorts[0], w)} In ${p.village(v, t)} this is ${this.link(w, t)}. In ${x.year} it was ${p.word(x.of[0], x.year)}-${p.word(x.of[1], x.year)}, ${q(x.parts[0])} and ${q(x.parts[1])}. Nobody hears either in it now.`, { kind: x.id });
      }
    }
  }
}
