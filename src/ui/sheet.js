// The page at the side: what is known about a word, a village, a person.

import { CONCEPTS, CI, N } from '../sim/concepts.js';
import { SEG, RULES, applyRule, spell } from '../sim/phonology.js';
import { cap, gloss } from '../history.js';
import { Prose, q, num, plural, list } from '../prose.js';
import { find } from '../stories.js';
import { EndingPages, needName } from '../endings.js';
import { VisitPages } from '../castaway.js';
import { KindPages } from '../kinds.js';
import { SongPages } from '../songs.js';
import { NEEDS } from '../sim/grammar.js';
import { tint, rgb } from './color.js';

const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4.5v-15L8 9zM16 8.2a5 5 0 0 1 0 7.6l-1-1.3a3.3 3.3 0 0 0 0-5zM18.6 5.6a8.6 8.6 0 0 1 0 12.8l-1.1-1.3a6.8 6.8 0 0 0 0-10.2z"/></svg>';
export const sayBtn = (l, t, big) => `<button class="say${big ? ' big' : ''}" data-say="${l}" data-t="${Math.floor(t)}" aria-label="Hear it">${SPEAKER}</button>`;
const dot = (k) => `<i class="dot" style="background:${rgb(tint(k))}"></i>`;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const GROUPS = [
  ['The sea and the weather', 'water sea tide wave salt river rain snow ice dew cloud fog sky sun moon star wind thunder'],
  ['Land and what grows', 'fire smoke ash dust earth stone sand mountain hill cave island path tree wood forest leaf branch root bark seed grass reed flower fruit honey'],
  ['Creatures', 'bird heron gull crow owl eagle feather egg fish whale seal eel shell snake dog wolf deer goat frog spider bee'],
  ['People', 'I you person mother father child kin friend stranger ancestor elder who'],
  ['The body', 'head hair eye ear mouth tongue tooth hand finger foot breast heart blood bone skin belly breath tear body'],
  ['Doing', 'eat drink see hear speak sing sleep dream die live give hold go come fall burn bind wait seek laugh weep know forget remember'],
  ['How things are', 'big small old new good bad hot cold red white black green blue sweet heavy empty full hungry alone'],
  ['What can’t be pointed at', 'name word story song love grief fear anger joy spirit death luck debt peace time home secret'],
  ['Counting and pointing', 'not this one two three many five day night morning month winter summer'],
  ['House and craft', 'house door boat net rope pot cloth bread drum flute lamp bronze bridge market writing'],
].map(([a, b]) => [a, b.split(' ').map((x) => CI[x === 'I' ? 'i' : x])]);

export class Sheet {
  constructor(app) { this.app = app; }
  setWorld(h) { this.h = h; this.p = new Prose(h); this.ends = new EndingPages(h, this.p); this.left = new VisitPages(h, this.p); this.kinds = new KindPages(h, this.p); this.songs = new SongPages(h, this.p); }

  // Families of words for c across the island, in the order they first appeared.
  families(c, t) {
    const roots = new Map();
    for (const v of this.h.i.villages) {
      const T = v.top[c];
      for (let k = 0; k < T.length; k += 3) if (T[k + 1]) { const r = this.h.root(T[k + 1]); if (!roots.has(r) || roots.get(r) > T[k]) roots.set(r, T[k]); }
    }
    void t;
    const order = [...roots].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    return new Map(order.map(([r], i) => [r, i]));
  }

  render(view, t) {
    const [kind, id, id2] = view;
    return ({ island: () => this.island(t), ask: () => this.ask(t), concept: () => this.concept(id, t), word: () => this.word(id, t), village: () => this.village(id, t), person: () => this.person(id, t), compare: () => this.compare(id, id2, t), about: () => this.about(t), guess: () => this.guess(id, t, id2), stories: () => this.stories(t), marker: () => this.ends.marker(this.h.i.villages[id], id2, t), need: () => this.ends.need(id, t), kind: () => this.kinds.word(id, t), visit: () => this.left.page(t), song: () => this.songs.page(id, id2, t) })[kind]();
  }
  title(view) {
    return { island: 'The island', ask: 'Ask for a word', concept: 'On the map', word: 'The life of a word', village: 'A village', person: 'A person', compare: 'Side by side', about: 'About', guess: 'A question of ancestors', stories: 'Small things found', marker: 'The life of an ending', need: 'On the map', kind: 'One kind of it', song: 'A song', visit: 'A visit' }[view[0]];
  }

  island(t) {
    const { h, p } = this, live = h.villages(t), pop = live.reduce((a, v) => a + h.pop(v, t), 0), v0 = live[0];
    let s = `<h1>${t < 1 ? 'The landing' : 'Year ' + Math.floor(t)}</h1>`;
    if (t < 30 && live.length === 1) {
      const u = h.understanding(v0, t), known = CONCEPTS.filter((c) => c.cls !== 't' && h.usual(v0, c.i, t) && h.share(v0, c.i, t) > .5).length;
      s += t < 1 ? '<p>They are ashore, cold and wet, and there is a great deal to discuss.</p>'
        : `<p>${plural(pop, 'person', 'people').replace(/^./, (x) => x.toUpperCase())}, one fire. ${t < 5 ? 'Everyone has their own noises for things.' : known < 40 ? `They have agreed on ${num(known)} words so far.` : `Most of them now share ${known} words.`}</p>`;
      if (u) s += `<p>When someone speaks, they are understood first time <b>${Math.round(u * 100)}%</b> of the time.</p>`;
      if (t >= 1) s += `<h2>What they are calling things</h2><ul class="rows">${['fire', 'water', 'mother', 'fish', 'sea', 'rain', 'bird'].map((x) => {
        const c = CI[x], r = h.rivals(v0, c, t).slice(0, 4);
        return r.length ? `<li><a class="grow" data-c="${c}" style="border:0;flex:0 0 76px">${x}</a><span class="grow">${r.map(([l]) => p.word(l, t)).join(', ')}</span></li>` : '';
      }).join('')}</ul><p class="small soft" style="margin-top:10px">${t < 5 ? 'Several rivals for everything. Give them a few years.' : 'The first word in each row is winning.'}</p>`;
      return s;
    }
    const langs = h.languages(t);
    s += `<p>${cap(plural(live.length, 'village'))}, ${num(pop)} people, ${langs.length === 1 ? 'and one language, more or less' : num(langs.length) + ' languages'}.</p>`;
    s += `<ul class="rows">${langs.map((L) => { const n = h.languageName(L, t); return `<li>${dot(L.id)}<span class="grow"><i style="font-size:20px">${n.name}</i><br><span class="small soft">${list(L.villages.map((v) => p.village(v, t)))}</span></span>${n.l > 0 ? sayBtn(n.l, t) : ''}</li>`; }).join('')}</ul>`;
    if (langs.length > 1) s += '<p class="small soft" style="margin-top:8px">Each people is listed under its own word for ‘person’. Villages are counted as one language while they could still follow each other.</p>';
    const f = this.found(t);
    if (f.length) s += `<h2>Small things found</h2>${f.slice(0, 5).map((x) => this.tale(x)).join('')}${f.length > 5 ? '<div class="btns"><button class="btn quiet" data-go="stories">All of them</button></div>' : ''}`;
    s += this.shoreDoor(t);
    if (t > 350 && live.length > 4) s += '<h2>Be the linguist</h2><p>Hear one word from several villages, and work out what it was before they parted. Here, unlike anywhere else, you can check.</p><div class="btns"><button class="btn quiet" data-guess="new">Try one</button></div>';
    return s;
  }

  // Somewhere a stranger could come ashore, if this is still the island as it was.
  landing(t) { return this.h.i.visit || t < 40 || t > 1100 ? [] : this.h.villages(t).filter((v) => this.h.site(v).env.sea > .45 && this.h.pop(v, t) > 12); }
  shoreDoor(t) {
    if (this.h.i.visit) return `<h2>The stranger</h2><p>${this.h.i.visit.mine ? 'You came ashore here once.' : 'Somebody from outside came ashore here once.'}</p><div class="btns"><button class="btn quiet" data-go="visit">What was left behind</button></div>`;
    const at = this.landing(t); if (!at.length) return '';
    const v = at.sort((a, b) => this.h.pop(b, t) - this.h.pop(a, t))[0];
    return `<h2>Go there yourself</h2><p>Be washed ashore in the year ${Math.floor(t)}, a stranger without a word. See what they teach you, and what you leave behind.</p><div class="btns"><button class="btn quiet" data-land="${v.id}">Come ashore</button></div>`;
  }

  // A puzzle made of real words: their living descendants, and four candidates
  // for the word they all came from. Three of those never existed.
  puzzle(t, r = Math.random) {
    const { h } = this, live = h.villages(t), pool = [];
    for (let c = 0; c < N; c++) {
      const by = new Map();
      for (const v of live) { const l = h.usual(v, c, t); if (l) { const k = h.root(l); if (!by.has(k)) by.set(k, []); by.get(k).push(l); } }
      for (const [k, ls] of by) {
        const x = h.i.lexemes[k], n = new Set(ls.map((l) => h.formId(l, t))).size, len = h.i.forms.get(x.forms[1]).length;
        if (ls.length >= 4 && n >= 4 && len >= 4 && len <= 7 && x.how !== 'name' && t - x.year > 250) pool.push({ c, k, ls });
      }
    }
    if (!pool.length) return null;
    const { c, k, ls } = pool[Math.floor(r() * pool.length)], x = h.i.lexemes[k], truth = h.i.forms.get(x.forms[1]);
    const seen = new Set(), show = [];
    for (const l of ls.slice().sort(() => r() - .5)) { const f = h.formId(l, t); if (!seen.has(f) && show.length < 5) { seen.add(f); show.push(l); } }
    // Wrong answers go wrong the way a reasonable person might.
    const wrong = new Map([[spell(truth), truth]]);
    for (let tries = 0; wrong.size < 4 && tries < 400; tries++) {
      let w = truth.slice();
      for (let j = 0; j < 2 + Math.floor(tries / 80); j++) { const o = applyRule(RULES[Math.floor(r() * RULES.length)], w, 'penult'); if (o.length >= truth.length - 1) w = o; }
      if (!wrong.has(spell(w)) && ![...seen].some((f) => spell(h.i.forms.get(f)) === spell(w))) wrong.set(spell(w), w);
    }
    if (wrong.size < 4) return null;
    return { t, c, root: k, show, options: [...wrong.values()].sort(() => r() - .5).map((segs) => ({ segs, right: segs === truth })), picked: -1 };
  }
  guess(z, t) {
    if (!z) return `<h1>Not yet</h1><p>There are no good families of words to puzzle over in the year ${Math.floor(t)}. Try later on.</p>`;
    const { h, p } = this, done = z.picked >= 0, x = h.i.lexemes[z.root], ok = done && z.options[z.picked].right;
    return `<h1>${esc(gloss(z.c))}</h1><p>In the year ${z.t} these are all ‘${gloss(z.c)}’, and all of them come from one word. Play them, then choose what it was.</p>
<ul class="rows">${z.show.map((l) => `<li><span class="grow">${done ? p.word(l, z.t) : `<span class="w">${h.word(l, z.t)}</span>`} <span class="small soft">${p.village(h.i.villages[h.i.lexemes[l].v], z.t)}</span></span>${sayBtn(l, z.t)}</li>`).join('')}</ul>
<h2>${done ? (ok ? 'Yes. That is the word.' : 'Not that one.') : 'Which was first?'}</h2>
<ul class="rows options">${z.options.map((o, k) => `<li class="${done && o.right ? 'right' : done && k === z.picked ? 'off' : ''}"><button class="grow w" data-option="${k}"${done ? ' disabled' : ''}>${spell(o.segs)}</button><button class="say" data-sayopt="${k}" aria-label="Hear it">${SPEAKER}</button></li>`).join('')}</ul>
${done ? `<p style="margin-top:16px">${p.origin(z.root, z.t)}</p>${x.c !== z.c ? `<p>It meant ${q(x.c)} then, which no amount of listening would have told you.</p>` : ''}<div class="btns"><button class="btn" data-guess="new">Another</button><button class="btn quiet" data-w="${z.show[0]}">See how it changed</button></div>` : '<p class="small soft" style="margin-top:10px">A hint: sounds are worn away more often than they are added, and hard sounds between vowels turn soft far more often than the reverse.</p>'}`;
  }
  found(t) {
    const k = Math.floor(t / 10);
    if (this.foundAt !== k) { this.foundAt = k; this.foundList = t > 90 ? find(this.h, this.p, Math.floor(t), this.ends, this.kinds, this.songs) : []; }
    return this.foundList;
  }
  tale(x) { return `<div class="tale"><b>${x.title}</b>${x.text}</div>`; }
  stories(t) { const f = this.found(t); return `<h1>Small things found</h1><p class="soft">In the year ${Math.floor(t)}. Other years have others.</p>${f.map((x) => this.tale(x)).join('') || '<p>Nothing yet. They have only just begun.</p>'}`; }

  ask(t) {
    const { h } = this, live = h.villages(t), has = (c) => live.some((v) => h.usual(v, c, t));
    return `<input id="hunt" placeholder="heron, grief, mother…" autocomplete="off" aria-label="Find an idea">
<p class="small soft">Choose an idea to see how every village says it. Paler ones have no word yet.</p>
${GROUPS.map(([g, cs]) => `<section><h2>${g}</h2><div class="pick">${cs.map((c) => `<a data-c="${c}" class="${has(c) ? '' : 'none'}">${gloss(c)}</a>`).join('')}</div></section>`).join('')}${this.songs.ask(t)}${this.kinds.ask()}${h.i.grammar ? `<section><h2>Building on a word</h2><div class="pick">${NEEDS.map((n) => `<a data-need="${n.i}">${needName(n.i)}</a>`).join('')}</div></section>` : ''}`;
  }

  concept(c, t) {
    const { h, p } = this, live = h.villages(t), fam = this.families(c, t), rows = live.map((v) => ({ v, l: h.usual(v, c, t) }));
    const said = rows.filter((r) => r.l), roots = new Map();
    for (const r of said) { const k = h.root(r.l); if (!roots.has(k)) roots.set(k, []); roots.get(k).push(r); }
    let s = `<h1>${esc(gloss(c))}</h1>`;
    if (!said.length) return s + `<p>Nobody has a word for this yet.${CONCEPTS[c].cls === 't' ? ' Nobody has made one, either.' : ''}</p><p class="soft">Let the years run, and one may turn up.</p>`;
    s += `<p>${said.length === 1 ? 'One village has a word for it.' : roots.size === 1 ? 'Everyone uses the same word, or what has become of it.' : `${cap(num(roots.size))} unrelated words, each with its own colour. The pale lines on the map are where one gives way to another: isoglosses.`}</p>`;
    if (said.length > 1) s += '<div class="btns"><button class="btn" data-tour="' + c + '">Hear them all</button></div>';
    const finer = this.kinds.concept(c, t);
    if (finer) s += `${finer}<h2>The plain word</h2>`;
    for (const [r, rs] of [...roots].sort((a, b) => b[1].length - a[1].length)) {
      s += `<ul class="rows" style="margin-top:18px">${rs.map(({ v, l }) => `<li>${dot(fam.get(r))}<span class="grow">${p.word(l, t)} <span class="small soft">/${h.ipa(l, t)}/ ${p.village(v, t)}</span></span>${sayBtn(l, t)}</li>`).join('')}</ul><p class="small soft" style="margin-top:8px">${p.origin(rs[0].l, t)}</p>`;
    }
    const without = rows.filter((x) => !x.l);
    if (without.length) s += `<p class="small soft">No settled word in ${list(without.map((x) => p.village(x.v, t)))}.</p>`;
    return s;
  }

  word(l, t) {
    const { h, p } = this, i = h.i, x = i.lexemes[l], v = i.villages[x.v], T = Math.max(t, x.year), senses = h.senses(l, T), dead = !h.living(l, T);
    const at = dead && x.end > 0 && x.end < T ? x.end : dead && v.ended > 0 ? v.ended - 1 : T;
    let s = `<h1 class="w">${h.word(l, at)}${sayBtn(l, at, true)}</h1><p class="soft">/${h.ipa(l, at)}/, ${p.village(v, at)}</p>`;
    if (x.quiet) s += '<p>A name.</p>';
    else if (senses.length && !dead) s += `<p>Means ${list(senses.map(([c]) => q(c)))}. ${senses[0][1] / senses[0][2] > .9 ? 'Everyone here says it.' : senses[0][1] / senses[0][2] > .5 ? `${Math.round(100 * senses[0][1] / senses[0][2])}% of the village says it.` : 'Only some people say it.'}</p>`;
    else if (dead) s += `<p>Nobody says this any more. It was last heard around ${Math.floor(at)}${x.c >= 0 ? `, and once meant ${q(x.c)}` : ''}.</p>`;
    else s += '<p>No longer used by itself. It lives on in a saying or a name.</p>';
    s += `<p>${p.origin(l, T)}</p>`;
    const life = h.life(l, T);
    s += `<div class="btns"><button class="btn" data-hearlife="${l}">Hear it change</button></div>`;
    s += this.chart(l, T);
    s += `<h2>Its life so far</h2><ul class="life" id="life">${life.map((m, k) => {
      const say = `<span class="f">${spell(i.forms.get(m.form))}</span>`;
      let why = '';
      if (m.kind === 'birth') why = m.x.c >= 0 ? `first said, for ${q(m.x.c)}` : 'made as a name';
      else if (m.kind === 'inherited') why = `taken along to ${p.village(m.v, T)}`;
      else if (m.kind === 'borrowed') why = `borrowed into ${p.village(m.v, T)}`;
      else if (m.kind === 'worn') why = 'worn shorter by use';
      else if (m.kind === 'meaning') why = m.still ? `now mostly means ${q(m.c)}, and still ${q(m.was)}` : `now means ${q(m.c)}`;
      else if (m.kind === 'also') why = `also comes to mean ${q(m.c)}`;
      else { const r = h.rule(m.change); why = `<span class="rule">${h.sign(m.change)}</span><br>${r.name}. <span class="note">${r.note}</span>`; }
      return `<li data-k="${k}"><time>${m.y}</time><div>${m.kind === 'meaning' || m.kind === 'also' ? '' : say + ' '}<div class="why">${why}</div></div></li>`;
    }).join('')}</ul>`;
    const cousins = h.cousins(l, T);
    if (cousins.length) s += `<h2>Its cousins elsewhere</h2><ul class="rows">${cousins.map((c) => `<li><span class="grow">${p.word(c.l, T)} ${c.c >= 0 ? q(c.c) : '<span class="soft">in a name</span>'} <span class="small soft">${p.village(c.v, T)}</span></span>${sayBtn(c.l, T)}</li>`).join('')}</ul>`;
    const made = h.children(l, T).filter((k) => i.lexemes[k].how === 'compound').slice(0, 8);
    if (made.length) s += `<h2>Words built out of it</h2><p>${list(made.map((k) => `${p.word(k, i.lexemes[k].year)} ${q(i.lexemes[k].c)}`))}.</p>`;
    return s;
  }

  chart(l, t) {
    const f = this.h.fortune(l, t);
    if (f.length < 4) return '';
    const a = f[0][0], b = Math.max(f[f.length - 1][0], a + 10), X = (y) => ((y - a) / (b - a) * 340).toFixed(1), Y = (s) => (44 - s * 40).toFixed(1);
    return `<svg class="fortune" viewBox="0 0 340 46" preserveAspectRatio="none" role="img" aria-label="Share of people using this word over time"><path d="M0 44${f.map(([y, s]) => `L${X(y)} ${Y(s)}`).join('')}L${X(b)} 44Z" fill="#a9c2bd55"/><path d="M${f.map(([y, s]) => `${X(y)} ${Y(s)}`).join('L')}" fill="none" stroke="#cfe0db" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg><p class="small soft">How many of the people around it said it, from ${a} to ${b}.</p>`;
  }

  village(id, t) {
    const { h, p } = this, i = h.i, v = i.villages[id], T = Math.max(t, v.founded), gone = v.ended >= 0 && v.ended <= T, at = gone ? v.ended - 1 : T;
    const name = h.villageName(v, at), pl = i.places.find((x) => x.v === v.id);
    let s = `<h1>${name || (v.id === 0 ? 'The first camp' : 'Not yet named')}${name ? sayBtn(v.name, at, true) : ''}</h1>`;
    if (pl && pl.year <= at) s += `<p class="soft">${list(pl.parts.map((c) => `‘${gloss(c)}’`))}, when it was named in <a data-w="${v.name}">${pl.year}</a></p>`;
    if (v.parent >= 0) { const e = i.events.find((q_) => q_.type === 'founding' && q_.v === v.id); s += `<p>Founded in ${v.founded} by ${p.person(e.p)} and ${num(e.n - 1)} others from ${p.village(i.villages[v.parent], v.founded)}.`; } else s += '<p>Where they first came ashore.';
    if (gone) s += ` Given up in ${v.ended}.</p>`; else s += ` ${cap(num(h.pop(v, T)))} people live here now.</p>`;
    const L = h.languages(at).find((x) => x.villages.includes(v));
    if (L && L.villages.length > 1) s += `<p>They speak much as people do in ${list(L.villages.filter((u) => u !== v).map((u) => p.village(u, at)))}.</p>`;
    else if (L && at > 200) s += '<p>Nobody else on the island speaks quite like this.</p>';
    if (!gone && this.landing(T).includes(v)) s += `<div class="btns"><button class="btn quiet" data-land="${v.id}">Come ashore here</button></div>`;
    if (v.taboo) s += '<p>Here, a word that was part of a dead person’s name may not be said again.</p>';
    const sayings = h.sayings(v, at);
    if (sayings.length) s += `<h2>What they say</h2>${sayings.map((pr) => {
      const now = p.nowHeard(pr, at), o = p.order(pr), src = i.proverbs[pr.origin];
      return `<div class="tale"><span class="saying">${cap(o.map((k) => h.word(pr.ls[k], at)).join(' '))}</span><button class="say" data-saying="${pr.id}" data-t="${at}" aria-label="Hear it">${SPEAKER}</button><br>“${p.english(pr)}” <span class="small soft">${p.person(src.by)}, ${src.year}${src.after ? `, after the ${({ famine: 'famine', surge: 'great wave', sickness: 'sickness', mountain: 'mountain fell' })[src.after]}` : ''}.</span>${now ? `<br><span class="small">${now.lost ? 'Some of its words have left the language. What people hear now is' : 'But the words have shifted, and what people hear now is'} “${now.text}”</span>` : ''}</div>`;
    }).join('')}`;
    s += this.songs.village(v, at);
    s += this.kinds.village(v, at);
    s += this.ends.village(v, at);
    const others = h.villages(at).filter((u) => u !== v).map((u) => ({ u, d: h.apart(v, u, at) })).sort((a, b) => a.d - b.d);
    if (others.length) s += `<h2>Who they can talk to</h2><ul class="rows">${others.slice(0, 8).map(({ u, d }) => `<li><span style="width:42%">${p.village(u, at)}</span><span class="grow"><i class="bar" style="width:${Math.max(3, Math.round((1 - d) * 100))}%"></i></span><a class="small" data-compare="${v.id},${u.id}">compare</a></li>`).join('')}</ul><p class="small soft" style="margin-top:8px">Longer bars, more alike in everyday words.</p>`;
    const ch = h.changes(v, at);
    if (ch.length) s += `<h2>How their sounds have moved</h2><ul class="life">${ch.map((c) => `<li><time>${c.done}</time><div><span class="rule">${h.sign(c)}</span><div class="why">${h.rule(c).name}${c.eg && h.i.lexemes[c.eg].v === v.id ? `, as in ${spell(h.segs(c.eg, c.done - 1))} → <a class="w" data-w="${c.eg}">${h.word(c.eg, c.done)}</a>` : ''}. ${c.from >= 0 && !c.founder ? `Caught from ${p.village(i.villages[i.changes[c.from].v], c.start)}. ` : ''}${h.rule(c).note}</div></div></li>`).join('')}</ul>`;
    const inv = h.inventory(v, at), segs = [...inv].filter(([, n]) => n > 1).map(([k]) => SEG[k]);
    if (segs.length) s += `<h2>The sounds they use</h2><p class="sounds">${segs.filter((g) => !g.v).sort((a, b) => a.p - b.p || a.id - b.id).map((g) => `<span>${g.orth}</span>`).join('')}</p><p class="sounds">${segs.filter((g) => g.v).sort((a, b) => a.id - b.id).map((g) => `<span>${g.orth}</span>`).join('')}</p>`;
    s += `<h2>Everything they have a word for</h2><ul class="rows">${CONCEPTS.map((c) => [c, h.usual(v, c.i, at)]).filter((x) => x[1]).sort((a, b) => a[0].gloss.localeCompare(b[0].gloss)).map(([c, l]) => `<li><span style="width:40%"><a data-c="${c.i}" style="border:0">${c.gloss}</a></span><span class="grow">${p.word(l, at)}</span>${sayBtn(l, at)}</li>`).join('')}</ul>`;
    return s;
  }

  person(id, t) {
    const { h, p } = this, i = h.i, x = i.people[id], dead = x.died >= 0 && x.died <= t, home = i.villages[x.home];
    let s = `<h1>${h.personName(id) || 'Nameless'}</h1>`;
    if (x.nameC) s += `<p class="soft">named for ${list(x.nameC.map(q))}</p>`;
    if (x.guest) { s += `<p>A stranger, who came ashore at ${p.village(home, i.visit.came)} in ${i.visit.came}.${x.stays ? dead ? ` Stayed, and died in ${x.died}, aged ${x.died - x.born}.` : ' Stayed.' : ' Left in the spring.'}</p><p><a data-go="visit">What was left behind</a></p>`; } else s += x.born < 0 ? `<p>Came ashore in the landing, about ${-x.born} years old, without a word.` : `<p>Born in ${p.village(home, x.born)} in ${x.born}${x.parents ? `, child of ${list(x.parents.filter((k) => k >= 0).map((k) => p.person(k)))}` : ''}.`;
    if (!x.guest) s += dead ? ` Died in ${x.died}, aged ${x.died - x.born}.</p>` : x.born > t ? '' : ` ${Math.floor(t) - x.born} years old.</p>`;
    const words = [];
    for (let k = 1; k < i.lexemes.length; k++) if (i.lexemes[k].by === id && i.lexemes[k].year <= t) words.push(k);
    if (words.length) {
      const alive = words.filter((k) => h.living(k, t) || h.cousins(k, t).length);
      s += `<h2>${words.length === 1 ? 'A word they made' : `Words they made`}</h2><p>${list(words.slice(0, 40).map((k) => `${p.word(k, i.lexemes[k].year)} ${q(i.lexemes[k].c)}`))}.</p><p class="small soft">${alive.length ? `${cap(num(alive.length))} of ${words.length === 1 ? 'one' : num(words.length)} ${alive.length === 1 ? 'is' : 'are'} still alive somewhere on the island.` : 'None of them lasted.'}</p>`;
    }
    const said = i.proverbs.filter((r) => r.by === id && r.origin === r.id && r.year <= t);
    if (said.length) s += `<h2>Remembered for saying</h2>${said.map((r) => `<p class="saying">“${p.english(r)}”</p>`).join('')}`;
    const last = i.events.find((e) => e.type === 'lastspeaker' && e.p === id && e.y <= t);
    if (last) {
      const w = last.words, lost = new Set(last.lost.filter((_, k) => k % 2));
      s += `<h2>The last to speak the way they did in ${p.village(i.villages[last.v], i.villages[last.v].ended)}</h2><p>It was given up in ${last.since}. For ${num(last.y - last.since)} years these words had one more home. ${lost.size ? `The bright ones went with ${h.personName(id) || 'their last speaker'}; the others live on elsewhere.` : 'All of them live on elsewhere, in one shape or another.'}</p><div class="pick">${w.filter((_, k) => k % 2).map((l, k) => `<a class="w${lost.has(l) ? ' on' : ' none'}" data-w="${l}" title="${gloss(w[k * 2])}">${h.word(l, last.y)}</a>`).join('')}</div>`;
    }
    const kids = i.people.filter((k) => k.parents && k.parents.includes(id) && k.born <= t);
    if (kids.length) s += `<h2>Children</h2><p>${list(kids.map((k) => p.person(k.id)))}.</p>`;
    return s;
  }

  compare(a, b, t) {
    const { h, p } = this, A = h.i.villages[a], B = h.i.villages[b], at = Math.min(t, ...[A, B].map((v) => (v.ended >= 0 ? v.ended - 1 : 1e9))), { rows, pairs } = h.correspondences(A, B, at);
    const total = new Map();
    for (const x of pairs) total.set(x.p, (total.get(x.p) || 0) + x.n);
    const shifts = pairs.filter((x) => x.p >= 0 && x.q !== x.p && x.n >= 3 && x.n / total.get(x.p) > .25).slice(0, 14);
    const o = (s) => (s < 0 ? '∅' : SEG[s].orth);
    let s = `<h1>${h.villageName(A, at)} and ${h.villageName(B, at)}</h1><p>${rows.length ? `${cap(num(rows.length))} of their usual words for the same thing go back to the same first word.` : 'They have nothing left in common.'} In everyday talk they are ${Math.round((1 - h.apart(A, B, at)) * 100)}% alike.</p>`;
    if (shifts.length) s += `<h2>Where one says, the other says</h2><p class="small soft">Not chance: these hold across word after word. It is how relatives are recognised.</p><ul class="rows">${shifts.map((x) => {
      const eg = rows.filter((r) => { const m = h.segs(r.x, at), n = h.segs(r.y, at); return m.includes(x.p) && (x.q < 0 ? !n.includes(x.p) : n.includes(x.q)); }).slice(0, 2);
      return `<li><span style="font-size:21px;width:78px">${o(x.p)} : ${o(x.q)}</span><span class="grow small">${eg.map((r) => `${p.word(r.x, at)} : ${p.word(r.y, at)} ‘${gloss(r.c)}’`).join('<br>')}</span><span class="small soft">${x.n} of ${total.get(x.p)}</span></li>`;
    }).join('')}</ul>`;
    s += `<h2>Word by word</h2><ul class="rows">${CONCEPTS.map((c) => [c, h.usual(A, c.i, at), h.usual(B, c.i, at)]).filter((r) => r[1] && r[2]).map(([c, x, y]) => `<li><span style="width:27%" class="small">${c.gloss}</span><span class="grow">${p.word(x, at)}</span><span class="grow"${h.root(x) === h.root(y) ? '' : ' style="opacity:.5"'}>${p.word(y, at)}</span></li>`).join('')}</ul><p class="small soft" style="margin-top:8px">Faded where the two words are unrelated.</p>`;
    return s;
  }

  about(t) {
    const i = this.h.i;
    void t;
    return `<h1>An island called ${esc(i.seed)}</h1>
<p>This is one of a great many islands. Come back with the same name and every word, birth and quarrel will be the same.</p>
<div class="btns"><button class="btn" data-share="1">${window.parent !== window ? 'Copy its name' : 'Copy its link'}</button><button class="btn quiet" data-leave="1">Go to another</button></div>
<h2>What is really happening</h2>
<p>Each person has a private store of words: for every idea, up to four, and how much they trust each one. They talk in pairs. If the listener picks out what was meant, both trust the word a little more and its rivals a little less. If not, the speaker points, and the listener learns something, not always the right thing.</p>
<p>Nobody decides what a word will become. Children pick up accents from whoever they talk to, and when a new way of saying a sound has won over a village, every word with that sound changes at once. That regularity is what lets real linguists rebuild languages nobody wrote down.</p>
<p>Meanings slide when someone misreads what is being pointed at, or is stuck for a word and stretches one nearby.</p>
<p>Some things need saying again and again: that there are several, that it is over. People press an ordinary word into service for it. As the sounds of the language change it wears down, until it can’t stand alone, and then it is an ending. After that, sounds change inside the joined word as they do in any other, and leave irregular words behind.</p>
<p>Where people spend their days among many sorts of one thing, the plain word for it stops being enough, and they have to say which. How many words they end up with depends on what is about, and how much they talk of it.</p>
<p>Somebody with a child to get to sleep puts a few words to a tune. Children pick the song up by ear and go on singing it. If a word means something to them they may sing it as people say it now. If it doesn’t, they sing what they heard. The changes that run through everyday talk pass the songs by, except that nobody can sing a sound that nobody makes any more.</p>
<h2>What I put in by hand</h2>
<p>The list of ${N} things to talk about, which ideas sit close to each other, about eighty kinds of sound change and how often each tends to happen, the sorts of fish, tree, snow, goat, wave and reed there are and where each is found, the six small things a language might want an ending for and which words might be tried, the point at which a worn word counts as an ending, the frames for sayings and songs, the scales for the tunes, and the word order, which is drawn by lot at the landing. The words, their histories and the languages were not written by anyone.</p>
<h2>Isogloss</h2>
<p>A line on a map with one way of saying something on one side, and another on the other. Ask for a word and you will see some.</p>`;
  }
}
