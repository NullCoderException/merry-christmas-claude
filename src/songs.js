// Asking what is sung, and showing it.

import { CONCEPTS, N } from './sim/concepts.js';
import { SHAPES } from './sim/songs.js';
import { spell, formDistance, syllables } from './sim/phonology.js';
import { fit } from './voice/sing.js';
import { cap, gloss } from './history.js';
import { q, num, list } from './prose.js';

const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18.5a2.8 2.8 0 1 1-1.6-2.5V5.6L19 3.4v12.1a2.8 2.8 0 1 1-1.6-2.5V7.2L9 8.8z"/></svg>';
const KNOWN = .2;     // as unlike as a word may sound and still be taken for it, the same as in the simulation
const SUNG = .1;      // fewer singers than this in a village, and it isn't one of its songs
const btn = (what, label) => `<button class="say" data-sing="${what}" aria-label="${label}">${SPEAKER}</button>`;

export class Songs {
  constructor(h) { this.h = h; this.s = h.i.songs; }

  // [version, singers, grown people] in one village
  at(v, song, t) {
    const T = this.s && this.s.of[v.id] && this.s.of[v.id].track.get(song);
    let got = null;
    if (T) for (let j = 0; j < T.length && T[j] <= t; j += 4) got = [T[j + 1], T[j + 2], T[j + 3]];
    return got && got[1] ? got : null;
  }
  here(v, t) {
    const st = this.s && this.s.of[v.id], out = [];
    if (st) for (const song of st.track.keys()) { const a = this.at(v, song, t); if (a && a[1] >= Math.max(2, a[2] * SUNG)) out.push({ v, song, ver: a[0], n: a[1], share: a[1] / a[2] }); }
    return out.sort((a, b) => b.share - a.share || a.song - b.song);
  }
  singers(song, t) { return this.h.villages(t).map((v) => this.here(v, t).find((x) => x.song === song)).filter(Boolean).sort((a, b) => b.share - a.share || a.v.id - b.v.id); }

  segs(ver, k) { return this.s.forms.get(this.s.versions[ver].forms[k]); }
  words(ver, line) { const { words } = this.s.songs[this.s.versions[ver].song], out = []; words.forEach((w, k) => { if (w.line === line) out.push(k); }); return out; }
  text(ver, line = 0) { return cap(this.words(ver, line).map((k) => spell(this.segs(ver, k))).join(' ')); }

  // What this would be taken for, by people who live in v at t: the concept, or -1
  sense(v, form, t) {
    const key = v.id + ':' + Math.floor(t / 5), m = this.senses && this.senses.key === key ? this.senses : (this.senses = Object.assign(new Map(), { key }));
    if (m.has(form)) return m.get(form);
    const segs = this.s.forms.get(form), n = segs.length; let best = -1, d = KNOWN + 1e-9;
    for (let c = 0; c < N; c++) {
      const l = this.h.usual(v, c, t); if (!l) continue;
      const o = this.h.segs(l, t); if (Math.abs(o.length - n) * .7 >= d * Math.max(n, o.length)) continue;
      const x = formDistance(segs, o); if (x < d) { d = x; best = c; }
    }
    m.set(form, best);
    return best;
  }
  got(ver, v, t) { const x = this.s.versions[ver], { words } = this.s.songs[x.song]; return words.map((w, k) => { const c = this.sense(v, x.forms[k], t); return { k, c, ok: c === w.c }; }); }
  // of the different words in it, how many are still understood
  clear(ver, v, t) { const f = this.s.versions[ver].forms, a = this.got(ver, v, t).filter((_, k) => f.indexOf(f[k]) === k); return [a.filter((x) => x.ok).length, a.length]; }

  // Whose mouths it came through, oldest first
  chain(ver) { const out = []; for (let x = ver; x >= 0; x = this.s.versions[x].from) out.unshift(this.s.versions[x]); return out; }
  // How it was sung every so often on the way to this
  years(ver, t) {
    const c = this.chain(ver), first = this.s.songs[c[0].song].year, gap = Math.max(40, Math.ceil((t - first) / 9 / 10) * 10), out = [];
    const v = this.s.versions[ver];
    for (let y = first; y < t - gap * .4; y += gap) { let x = c[0]; for (const m of c) if (m.year <= y) x = m; out.push({ y, x }); }
    out.push({ y: Math.floor(t), x: v });
    return out;
  }
  // Someone to sing it. Whoever they are, they live there.
  who(v, t, k = 0) { return this.h.someone(v, t, k); }

  // What the voice needs for one line of it
  score(ver, line, stress) { const T = this.s.tunes[this.s.versions[ver].tune]; return this.words(ver, line).map((k) => ({ segs: this.segs(ver, k), stress, notes: T[k] })); }
  english(song, line) {
    const { s, cs } = this.s.songs[song].lines[line];
    return SHAPES[s].en.replace(/\{(\d)(?::(\w))?\}/g, (_, k, how) => { const w = gloss(cs[+k]); return how === 'v' ? w + 's' : how === 'g' ? w + 'ing' : how === 'A' ? cap(w) : w; });
  }
}

export class SongPages {
  constructor(h, p) { this.h = h; this.p = p; this.e = new Songs(h); }

  // The tune, drawn: long and short, high and low, with the word it carries under it.
  word(ver, k, v, t, plain) {
    const { e } = this, x = e.s.versions[ver], segs = e.segs(ver, k), T = fit(syllables(segs), e.s.tunes[x.tune][k]).flat(), beats = T.reduce((a, n) => a + n[1], 0), u = 11;
    let at = 0; const notes = T.map(([p, d]) => { const s = `<rect x="${(at * u + 1).toFixed(1)}" y="${(25 - (p + 5) * 1.75).toFixed(1)}" width="${(d * u - 2.5).toFixed(1)}" height="4" rx="2"/>`; at += d; return s; }).join('');
    const { c, w } = this.read(ver, k, v, t);
    return `<span class="sung ${w}" data-k="${k}"><svg viewBox="0 0 ${beats * u} 32" width="${beats * u}" height="32" aria-hidden="true">${notes}</svg><a class="w" data-w="${e.s.songs[x.song].words[k].l}">${spell(segs)}</a>${plain ? '' : `<small>${c >= 0 ? gloss(c) : ' '}</small>`}</span>`;
  }
  read(ver, k, v, t) { const x = this.e.s.versions[ver], c = this.e.sense(v, x.forms[k], t); return { c, w: c < 0 ? 'lost' : c === this.e.s.songs[x.song].words[k].c ? 'known' : 'other' }; }
  line(ver, n, v, t) { return `<div class="line" data-n="${n}">${this.e.words(ver, n).map((k) => this.word(ver, k, v, t)).join('')}</div>`; }
  // One line in a row, for lists: bright where it is still understood
  brief(ver, v, t) { return this.e.words(ver, 0).map((k) => `<span class="${this.read(ver, k, v, t).w}">${spell(this.e.segs(ver, k))}</span>`).join(' '); }
  link(song, v, t, ver) { return `<a class="w" data-song="${song},${v.id}">${this.e.text(ver)}</a>`; }

  title(song) { return this.e.english(song, 0); }

  page(song, vid, t) {
    const { e, h, p } = this, S = e.s.songs[song], all = e.singers(song, t), born = h.i.villages[S.v];
    let T = t, me = all.find((x) => x.v.id === vid) || all[0], over = false;
    if (!me) { // look back to when it was last sung
      over = true;
      for (T = Math.floor(t); T > S.year && !me; T -= 5) me = e.singers(song, T)[0];
      if (!me) me = { v: born, ver: S.first, n: 1, share: 0 }; else T += 5;
      T = Math.max(T, S.year);
    }
    this.now = { song, v: me.v, ver: me.ver, t: T };
    const { v, ver } = me, [ok, of] = e.clear(ver, v, T), fresh = T - S.year < 1;
    let s = `<h1 class="song">${this.title(song)}</h1><p class="soft">A lullaby. ${p.person(S.by)} made it in ${p.village(born, S.year)} in ${S.year}.</p>`;
    s += `<div class="lines" id="lines">${[0, 1, 2].map((n) => this.line(ver, n, v, T)).join('')}</div>`;
    s += `<div class="btns"><button class="btn" data-sing="all">Hear it sung</button></div>`;
    s += over ? `<p>Nobody sings this any more. The last were in ${p.village(v, T)}, around ${Math.floor(T)}.</p>` : `<p>This is how they sing it in ${p.village(v, T)}. ${fresh ? '' : ok === of ? 'Every word still means what it did.' : ok ? `Of its ${num(of)} words they understand ${num(ok)}.` : 'They don’t understand a word of it.'}${this.misheard(ver, v, T)}</p>`;
    const rows = this.eras(ver, v, T);
    if (rows.length > 1) s += `<h2>Down the years</h2><ul class="rows eras">${rows.map(({ y, html }, k) => `<li data-k="${k}"><time>${y}</time><span class="grow w">${html}</span>${btn('era,' + k, `Hear it in ${y}`)}</li>`).join('')}</ul><div class="btns"><button class="btn quiet" data-sing="eras">Hear it change</button></div>`;
    if (T > S.year + 20) s += `<p class="small soft">When it was made it said: “${[0, 1, 2].map((n) => e.english(song, n)).join(' ')}”</p>`;
    else s += `<p>“${[0, 1, 2].map((n) => e.english(song, n)).join(' ')}”</p>`;
    s += this.keeps(ver, v, T);
    const others = over ? [] : this.round(song, v, T);
    if (others.length) s += `<h2>Also sung in</h2><ul class="rows round">${others.map((x) => `<li data-v-row="${x.v.id}"><span class="grow"><a class="w brief" data-song="${song},${x.v.id}">${x.html}</a><br><span class="small soft">${list(x.vs.map((u) => p.village(u, T)))}</span></span>${btn('at,' + x.v.id, 'Hear it there')}</li>`).join('')}</ul><div class="btns"><button class="btn quiet" data-sing="round">Hear them all</button></div>`;
    return s;
  }
  // The first line down the years: a row each time it, or what they make of it, has changed
  eras(ver, v, t) {
    const out = [], all = this.e.years(ver, t);
    for (const { y, x } of all) { const u = this.living(this.h.i.villages[x.v], v, y), html = this.brief(x.id, u, y); if (!out.length || out[out.length - 1].html !== html) out.push({ y, ver: x.id, v: u, html }); }
    return out;
  }
  // The same elsewhere: a row for each way of singing it
  round(song, v, t) {
    const by = new Map();
    for (const x of this.e.singers(song, t)) if (x.v !== v) { const html = this.brief(x.ver, x.v, t); if (by.has(html)) by.get(html).vs.push(x.v); else by.set(html, { ...x, vs: [x.v], html }); }
    return [...by.values()];
  }
  // the village it was sung in that year, or if that is gone or not begun, the nearest thing to it
  living(u, v, y) { for (let x = this.h.alive(u, y) ? u : v; ; x = this.h.i.villages[x.parent]) if (this.h.alive(x, y) || x.parent < 0) return x; }

  misheard(ver, v, t) {
    const { e } = this, S = e.s.songs[e.s.versions[ver].song], f = e.s.versions[ver].forms, m = e.got(ver, v, t).filter((x) => x.c >= 0 && !x.ok && f.indexOf(f[x.k]) === x.k);
    if (!m.length) return '';
    const x = m.find((a) => CONCEPTS[S.words[a.k].c].cls !== 'g' && CONCEPTS[a.c].cls !== 'g') || m[0];
    return ` Where it said ${q(S.words[x.k].c)}, they hear ${q(x.c)}.`;
  }

  // Words of it that have gone out of everyday speech
  kept(ver, v, t) {
    const { e, h } = this, x = e.s.versions[ver], S = e.s.songs[x.song], said = new Set(), seen = new Set(), out = [], near = new Set();
    for (const u of h.villages(t)) for (let c = 0; c < N; c++) { const l = h.usual(u, c, t); if (l) { said.add(h.root(l)); if (u === v) near.add(h.root(l)); } }
    S.words.forEach((w, k) => { const r = h.root(w.l); if (seen.has(r)) return; seen.add(r); if (x.roots[k] === r && !near.has(r)) out.push({ k, w, now: h.usual(v, w.c, t), nowhere: !said.has(r) }); });
    return out;
  }
  keeps(ver, v, t) {
    const { e, p } = this, a = this.kept(ver, v, t); if (!a.length || t - e.s.songs[e.s.versions[ver].song].year < 30) return '';
    const none = a.filter((x) => x.nowhere);
    return `<h2>Words only the song remembers</h2><ul class="rows">${a.map((x) => `<li><span class="grow"><a class="w" data-w="${x.w.l}">${spell(e.segs(ver, x.k))}</a> ${q(x.w.c)}</span><span class="small soft">${x.now ? `they say ${p.word(x.now, t)}` : 'they have no word now'}</span></li>`).join('')}</ul><p class="small soft" style="margin-top:8px">${none.length === a.length && a.length > 1 ? 'Nobody on the island says any of these.' : none.length ? `${cap(list(none.map((x) => spell(e.segs(ver, x.k)))))} ${none.length === 1 ? 'isn’t' : 'aren’t'} said anywhere on the island now.` : 'They are still said elsewhere on the island, but not here.'}</p>`;
  }

  // On a village's page.
  village(v, t) {
    if (!this.e.s) return '';
    const a = this.e.here(v, t).slice(0, 4);
    return a.length ? `<h2>What they sing to children</h2><ul class="rows">${a.map((x) => { const S = this.e.s.songs[x.song]; return `<li><span class="grow"><a class="w brief" data-song="${x.song},${v.id}">${this.brief(x.ver, v, t)}</a><br><span class="small soft">“${this.title(x.song)}” ${S.year}</span></span>${btn(`one,${x.song},${v.id}`, 'Hear it')}</li>`; }).join('')}</ul>` : '';
  }

  // The songs most sung on the island
  most(t, n = 6) {
    const by = new Map();
    for (const v of this.h.villages(t)) for (const x of this.e.here(v, t)) { if (!by.has(x.song)) by.set(x.song, { song: x.song, n: 0, best: x }); const b = by.get(x.song); b.n += x.n; if (x.n > b.best.n) b.best = x; }
    return [...by.values()].sort((a, b) => b.n - a.n || a.song - b.song).slice(0, n);
  }
  ask(t) {
    const a = this.e.s ? this.most(t, 8) : [];
    return a.length ? `<section><h2>Songs</h2><div class="pick">${a.map((x) => `<a data-song="${x.song},${x.best.v.id}">${this.title(x.song).replace(/\.$/, '')}</a>`).join('')}</div></section>` : '';
  }

  // One line, as it happens.
  news(x) {
    const { e, h, p } = this, v = h.i.villages[x.v];
    if (x.type === 'song' || !h.alive(v, x.y)) return null;
    const S = e.s.songs[x.song], a = this.link(x.song, v, x.y, x.ver);
    if (x.type === 'caught') return [`In ${p.village(v, x.y)} they are singing children to sleep with a song that ${p.person(S.by)} made: ${a}`, 2.4];
    if (x.type === 'lost') return [`In ${p.village(v, x.y)} they still sing ${a}. ${x.got ? 'Hardly a word of it means' : 'Not a word of it means'} anything to them now.`, 2.6];
    return null;
  }

  tales(t, add) {
    const { e, h, p } = this; if (!e.s) return;
    for (const v of h.villages(t)) for (const x of e.here(v, t)) {
      const S = e.s.songs[x.song], age = t - S.year; if (age < 120 || x.share < .15) continue;
      const [ok, of] = e.clear(x.ver, v, t);
      if (ok / of < .35) add('song', 8.4 + age / 500 + x.share, 'A song nobody follows', `${btn(`one,${x.song},${v.id}`, 'Hear it')} In ${p.village(v, t)} they sing children to sleep with ${this.link(x.song, v, t, x.ver)}. It is ${Math.floor(age / 10) * 10} years old, and ${ok ? `of its ${num(of)} words they understand ${num(ok)}` : 'they don’t understand a word of it'}.`, { song: x.song });
      if (age > 200) { const k = this.kept(x.ver, v, t).find((a) => a.nowhere && CONCEPTS[a.w.c].cls !== 'g'); if (k) add('keeps', 7.8 + age / 600, 'Only in a song', `Nobody on the island says ${p.word(k.w.l, S.year)} ${q(k.w.c)} any more. But in ${p.village(v, t)} it is still sung, as <i>${spell(e.segs(x.ver, k.k))}</i>, in ${this.link(x.song, v, t, x.ver)}.`, { word: k.w.l }); }
    }
  }
}
