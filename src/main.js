import { Island, END } from './sim/sim.js';
import { randomSeedName, cleanSeed } from './sim/rng.js';
import { CONCEPTS, CI, N } from './sim/concepts.js';
import { needName } from './endings.js';
import { spell } from './sim/phonology.js';
import { History, gloss } from './history.js';
import { num } from './prose.js';
import { paintTerrain } from './ui/terrain.js';
import { IslandMap } from './ui/map.js';
import { River } from './ui/river.js';
import { Sheet } from './ui/sheet.js';
import { Ear } from './ui/audio.js';
import { Ashore } from './ashore.js';
import { without } from './castaway.js';
import { pack, unpack, replay } from './sim/visit.js';
import { IDEAS } from './sim/kinds.js';
import { ideaOf } from './kinds.js';

const $ = (id) => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const app = {
  t: 0, playing: false, pace: 1, focus: -1, view: ['island'], trail: [], seen: 0, begun: false, eventAt: 0, sayClock: 0, walkClock: 0, voiceClock: 0,
};
window.isogloss = app; // for the curious, in the console

const ear = new Ear();
const ashore = app.ashore = new Ashore(ear);
const map = new IslandMap($('map'));
const sheet = new Sheet(app);
const river = new River($('river'), (y, drag) => { if (y !== null) seek(y); app.dragging = !!drag; }, (v) => open(['village', v.id]));

// --- arriving ---------------------------------------------------------------

function readHash() {
  return readName(location.hash.slice(1));
}
// island, then perhaps a visit, then perhaps a year
function readName(s) {
  const m = /^([a-z0-9-]+?)(?:--v([A-Za-z0-9_]+))?(?:--y(\d+))?$/.exec(s.trim());
  if (!m) return null;
  let visit = null;
  if (m[2]) try { visit = unpack(m[2]); visit.code = m[2]; } catch (e) { console.warn('That visit could not be read:', e.message); }
  return { seed: cleanSeed(m[1]), visit, year: m[3] ? Math.min(END, +m[3]) : visit ? visit.year : 0 };
}
const nameNow = () => app.seed + (app.code ? '--v' + app.code : '');

async function settle(seed, year = 0, visit = null) {
  const mine = app.arrival = (app.arrival || 0) + 1;
  app.island = null;
  $('seed').value = seed;
  const island = new Island(seed);
  if (visit) island.hold = visit.year;
  await new Promise((ok) => setTimeout(ok, 20));
  const painted = await paintTerrain(island.world);
  if (mine !== app.arrival) return;
  const h = new History(island);
  Object.assign(app, { island, h, t: 0, focus: -1, view: ['island'], trail: [], eventAt: 0, endingAt: 0, kindAt: 0, songAt: 0, saidAt: 0, seed, want: year, painted, visiting: visit, code: visit ? visit.code : '', visitAt: 0 });
  sheet.setWorld(h); sheet.foundAt = -1;
  map.setWorld(island, h, painted);
  river.setWorld(island, h);
  layout(); refresh(true); label();
  if (visit || location.hash.slice(1).split('--')[0] !== seed || location.hash.includes('--v')) history.replaceState(null, '', '#' + nameNow());
  greet();
}

// The first page, a little different if somebody has been here.
function greet() {
  const v = app.visiting;
  $('hello').textContent = v ? `In the year ${v.year} a stranger was washed ashore on this island, without a word.` : 'Twenty-six people are about to land on an island. None of them has a word for anything.';
  $('hello2').textContent = v ? 'They were taught a few, and said a few of their own. Then the years went on, as they do here.' : 'Nobody has written their language, and neither have I. They will point at things, make noises, misunderstand one another and slowly agree. Then they will have children, move away, and stop agreeing.';
  $('begin').textContent = v ? 'See what became of them' : 'Watch them land';
  $('wash').hidden = !!v;
}

// --- going there yourself ------------------------------------------------------

async function goAshore(village, year) {
  if (app.away || !app.painted || !app.island) return;
  app.away = true; app.playing = false; ear.hush(); label();
  const { seed, painted, island: before, h: was, t } = app;
  const got = await ashore.land({ seed, painted, village, year }, () => {});
  app.away = false;
  if (!got) { app.t = t; label(); return; }
  const { island, visit } = got, h = new History(island);
  h.without = without(before, was, visit);
  island.hold = Infinity;
  app.stranger = { island, visit };
  Object.assign(app, { island, h, t: year, want: 0, focus: -1, view: ['visit'], trail: [['island']], code: pack(visit), visiting: null, visitAt: 0, playing: true, pace: 3, lastDrawn: undefined });
  sheet.setWorld(h); sheet.foundAt = -1; map.setWorld(island, h, painted); river.setWorld(island, h); skipTo(year);
  const m = sheet.left.main(); if (m) app.focus = m.c;
  history.replaceState(null, '', '#' + nameNow());
  if (!app.begun) begin();
  $('sheet').classList.toggle('shut', innerWidth <= 820);
  layout(); map.fit(true); map.flyTo(visit.v, 1.5); setTimeout(() => { if (app.island === island) map.fit(false); }, 9000);
  label(); refresh(true); ashore.close();
}

function begin() {
  if (!app.island) return;
  app.begun = true; app.playing = true;
  document.body.classList.remove('before');
  ear.wake();
  $('intro').classList.add('gone');
  setTimeout(() => { $('intro').hidden = true; }, 1000);
  $('sheet').classList.toggle('shut', innerWidth <= 820);
  layout(); label(); refresh(true);
  if (app.visiting) app.goOn = true;
  if (app.t < 40 && !app.visiting) { map.flyTo(app.island.villages[0], 2.1); app.close = true; }
}

// --- time -------------------------------------------------------------------

// The first years go slowly, because that is when everything is being named.
const rate = (t) => (t < 1 ? .16 : t < 4 ? .3 : t < 12 ? .8 : t < 40 ? 2 : 4.5);
function seek(y) { app.t = Math.max(0, Math.min(app.island ? app.island.past : 0, y)); app.want = 0; skipTo(app.t); refresh(); }
function skipTo(t) {
  const e = app.island.events;
  app.eventAt = 0;
  while (app.eventAt < e.length && e[app.eventAt].y <= t) app.eventAt++;
  const g = app.island.grammar ? app.island.grammar.events : [];
  app.visitAt = 0;
  const w = app.island.visit ? app.island.visit.events : [];
  while (app.visitAt < w.length && w[app.visitAt].y <= t) app.visitAt++;
  app.endingAt = 0;
  while (app.endingAt < g.length && g[app.endingAt].y <= t) app.endingAt++;
  const k = app.island.kinds ? app.island.kinds.events : [];
  app.kindAt = 0;
  while (app.kindAt < k.length && k[app.kindAt].y <= t) app.kindAt++;
  const s = app.island.songs ? app.island.songs.events : [];
  app.songAt = 0;
  while (app.songAt < s.length && s[app.songAt].y <= t) app.songAt++;
  $('caption').classList.remove('on');
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000);
  last = now;
  requestAnimationFrame(frame);
  if (app.away) return ashore.frame(dt);
  const i = app.island;
  if (!i) return;
  if (app.visiting && !i.visit && i.past >= i.hold && !i.under) arrive(i);
  if (!i.done || i.under) i.advance(document.hidden ? 30 : app.want ? 45 : (app.begun ? 7 : 11) * Math.min(4, Math.max(1, dt * 60)));
  if (app.want) {
    if (i.past >= app.want) { seek(app.want); app.want = 0; app.playing = !!app.goOn; app.goOn = false; label(); refresh(true); } else { app.t = i.past; }
  } else if (app.playing && !app.dragging) {
    app.t = Math.min(i.past, app.t + dt * rate(app.t) * app.pace);
    if (app.t >= END) { app.playing = false; label(); }
    happen(); chatter(dt);
  }
  roads(dt);
  const y = Math.floor(app.t);
  if ($('year').textContent !== String(y)) $('year').textContent = y;
  if (app.lastDrawn === undefined || Math.abs(y - app.lastDrawn) >= gap()) refresh();
  map.draw(still ? dt * .3 : dt, app.t, mapView());
  river.draw(dt, app.t, app.view[0] === 'village' ? i.villages[app.view[1]] : null);
}
const gap = () => (app.view[0] === 'island' ? (app.t < 12 ? 1 : app.t < 60 ? 3 : 10) : app.view[0] === 'concept' || app.view[0] === 'need' ? 5 : 25);

// Somebody else's visit, done again from its link.
function arrive(i) {
  try { replay(i, app.visiting); } catch (e) { console.warn('That visit does not fit this island:', e.message); i.visit = null; app.code = ''; }
  i.hold = Infinity;
  if (i.visit) { const m = sheet.left.main(); app.view = ['visit']; app.trail = [['island']]; if (m) app.focus = m.c; }
  label();
}

// --- what the map shows -----------------------------------------------------

function mapView() {
  const { h, t, focus } = app;
  const selected = app.view[0] === 'village' ? app.island.villages[app.view[1]] : null;
  if (app.view[0] === 'need') {
    const f = app.view[1], E = sheet.ends.e, roots = [...new Set(h.villages(t).map((v) => E.way(v, f, t)?.x.root).filter(Boolean))].sort((a, b) => a - b);
    // one colour for each source; if they all share one, for word against ending
    const cls = (v) => { const w = E.way(v, f, t); return !w ? -1 : roots.length > 1 ? roots.indexOf(w.x.root) : w.bound ? 0 : 1; };
    return { key: 'n' + f + '.' + roots.join('.'), classOf: cls, strength: .5, selected, label: (v) => { const w = E.way(v, f, t); return w ? { main: E.sign(w), sub: h.villageName(v, t), word: true, cls: cls(v) } : { main: h.villageName(v, t) || '·' }; } };
  }
  if (app.view[0] === 'song') { // where it is sung, and how its first line goes there
    const e = sheet.songs.e, by = new Map(e.singers(app.view[1], t).map((x) => [x.v.id, x])), cls = (v) => (by.has(v.id) ? 0 : -1), here = app.singer || (sheet.songs.now && sheet.songs.now.song === app.view[1] ? sheet.songs.now.v : null);
    const all = [...by.values()], ways = (all.length ? e.words(all[0].ver, 0) : []).map((k) => [k, new Set(all.map((x) => e.s.versions[x.ver].forms[k])).size]), k = ways.reduce((a, b) => (b[1] > a[1] ? b : a), [0, 0])[0]; // the word they differ over most
    return { key: 's' + app.view[1], classOf: cls, strength: .5, selected: here && by.has(here.id) ? here : null, label: (v) => { const x = by.get(v.id); return x ? { main: spell(e.segs(x.ver, k)), sub: h.villageName(v, t), word: true, cls: 0 } : { main: h.villageName(v, t) || '·' }; } };
  }
  if (focus >= 0) {
    if (app.famAt !== focus + ':' + Math.floor(app.island.past / 50)) { app.famAt = focus + ':' + Math.floor(app.island.past / 50); app.fam = sheet.families(focus, t); }
    const cls = (v) => { const l = h.usual(v, focus, t); return l ? app.fam.get(h.root(l)) ?? -1 : -1; };
    const I = ideaOf(focus), E = sheet.kinds.e, pics = (v) => (I && E.k ? E.split(v, I, t).map((r) => [I.id, I.sorts[r.sorts[0]].id, E.color(r.w), r.w]) : null);
    return { key: 'c' + focus, classOf: cls, strength: .5, selected, label: (v) => { const l = h.usual(v, focus, t); return l ? { main: h.word(l, t), sub: h.villageName(v, t), word: true, cls: cls(v), l, pics: pics(v) } : { main: h.villageName(v, t) || '·' }; } };
  }
  const L = new Map();
  for (const x of h.languages(t)) for (const v of x.villages) L.set(v.id, x.id);
  return { key: 'l', classOf: (v) => L.get(v.id) ?? 0, strength: t < 60 ? 0 : .36, selected, label: (v) => ({ main: h.villageName(v, t) }) };
}

// People talking. These are real exchanges from the simulation, not decoration.
function chatter(dt) {
  const i = app.island, s = i.said, y = Math.max(1, Math.floor(app.t) + (app.t < 1 ? 1 : 0));
  app.sayClock -= dt; app.voiceClock -= dt;
  if (app.sayClock > 0 || y > i.past) return;
  app.sayClock = app.t < 6 ? .75 : app.t < 40 ? 1 : app.focus >= 0 ? 4 : 1.5;
  let lo = 0, hi = s.length / 8;
  while (lo < hi) { const m = (lo + hi) >> 1; if (s[m * 8] < y) lo = m + 1; else hi = m; }
  if (app.close && app.t > 40) { app.close = false; map.fit(false); }
  if (which(y) || cradle()) return;
  let n = 0;
  while (lo + n < s.length / 8 && s[(lo + n) * 8] === y) n++;
  if (!n) return;
  const k = (lo + (app.t < 1 ? Math.floor(app.t * n) : Math.floor(Math.random() * n))) * 8;
  const [, v, who, , form, c, ok] = s.slice(k, k + 8), V = i.villages[v];
  if (!app.h.alive(V, app.t)) return;
  const word = spell(i.forms.get(form)), meant = gloss(c);
  const sub = ok === 2 ? `a new word: ${meant}` : ok ? meant : app.t < 40 ? `${meant}? not understood` : meant;
  map.say(V, word, sub, ok === 2 ? '#ffd0a8' : ok ? '#ffffff' : '#c3d2ce');
  // More is said than you can make out. Leave some air between voices.
  if (app.voiceClock <= 0 && (app.t < 14 || Math.random() < .5)) {
    app.voiceClock = 1.1 + Math.random() * 1.9;
    const p = i.people[who], at = map.place(V);
    at.pan = Math.max(-.8, Math.min(.8, at.pan + (who * 37 % 21 - 10) / 25)); // not all standing on the same spot
    if (!ear.playing || app.quietUntil === undefined || performance.now() > app.quietUntil) ear.say([{ segs: i.forms.get(form), stress: V.stress, who: { id: who, age: y - p.born }, at }], { soft: .85, over: true });
  }
}

// Now and then, and oftener if you have asked, somebody says which one they mean.
// What they mean is drawn, not translated.
function which(y) {
  const k = app.island.kinds, I = app.focus >= 0 ? ideaOf(app.focus) : null;
  if (!k || (app.focus >= 0 && !I) || Math.random() > (I ? .8 : .16)) return false;
  const s = k.said, all = [];
  let lo = 0, hi = s.length / 7;
  while (lo < hi) { const m = (lo + hi) >> 1; if (s[m * 7] < y - 4) lo = m + 1; else hi = m; }
  for (let j = lo * 7; j < s.length && s[j] <= y; j += 7) if (s[j + 6] && (!I || k.words[s[j + 3]].k === I.k) && app.h.alive(app.island.villages[s[j + 1]], app.t)) all.push(j);
  if (!all.length) return false;
  const [at, v, who, w, form, sort] = s.slice(all[Math.floor(Math.random() * all.length)]), V = app.island.villages[v], idea = IDEAS[k.words[w].k], segs = k.forms.get(form);
  map.say(V, spell(segs), '', '#ffffff', false, [idea.id, idea.sorts[sort].id, sheet.kinds.e.color(w)]);
  if (app.voiceClock <= 0 && (!ear.playing || app.quietUntil === undefined || performance.now() > app.quietUntil)) {
    app.voiceClock = 1.4 + Math.random() * 1.9;
    ear.say([{ segs, stress: V.stress, who: { id: who, age: at - app.island.people[who].born }, at: map.place(V) }], { soft: .85, over: true });
  }
  return true;
}

// Every so often, from somewhere on the island, a line of a song.
function cradle() {
  if (app.t < 60 || app.voiceClock > 0 || performance.now() < (app.songClock || 0) || Math.random() > .3) return false;
  const e = sheet.songs.e, all = e.s ? app.h.villages(app.t).flatMap((v) => e.here(v, app.t).slice(0, 2)) : [];
  if (!all.length || (ear.playing && app.quietUntil !== undefined && performance.now() < app.quietUntil)) return false;
  const x = all[Math.floor(Math.random() * all.length)];
  app.songClock = performance.now() + 26000 + Math.random() * 20000; app.voiceClock = 8;
  map.say(x.v, e.text(x.ver), '', '#ffe3cf', false, null, 7);
  ear.sing([e.score(x.ver, 0, x.v.stress)], { who: e.who(x.v, app.t, x.song), at: map.place(x.v), soft: .8, over: true });
  return true;
}

// Somebody asked to hear it.
function hearSong(d) {
  const [how, a, b] = d.split(','), pages = sheet.songs, e = pages.e, { h, island: i } = app, name = (n) => document.querySelectorAll(n);
  const off = () => { name('.on-now').forEach((x) => x.classList.remove('on-now')); }, on = (x) => { off(); if (x) x.classList.add('on-now'); };
  const hold = (secs) => { app.quietUntil = performance.now() + secs * 1000; app.reading = true; }, done = () => { off(); app.singer = null; app.reading = false; app.quietUntil = 0; };
  const float = (v, ver, line) => { if (h.alive(v, app.t)) map.say(v, e.text(ver, line), '', '#ffe3cf', false, null, 6.5); };
  if (how === 'one') { // from a list, without opening its page
    const v = i.villages[+b], t = app.t, x = e.at(v, +a, t); if (!x) return;
    hold(12); float(v, x[0], 0);
    return ear.sing([0, 1].map((n) => e.score(x[0], n, v.stress)), { who: e.who(v, t, +a), done });
  }
  const now = pages.now; if (!now) return;
  if (how === 'all' || how === 'at') {
    const x = how === 'at' ? { v: i.villages[+a], ver: e.at(i.villages[+a], now.song, now.t)[0] } : now, order = how === 'all' ? [0, 1, 2, 0] : [0, 1];
    hold(26); app.singer = how === 'at' ? x.v : null; const row = how === 'at' ? document.querySelector(`[data-v-row="${x.v.id}"]`) : null; if (row) on(row);
    return ear.sing(order.map((n) => e.score(x.ver, n, x.v.stress)), { who: e.who(x.v, now.t, now.song), at: how === 'at' ? map.place(x.v) : undefined, done, step: (n, k) => {
      if (n >= 0 && how === 'all') on(document.querySelector(`#lines [data-n="${order[n]}"]`)?.children[k]);
    } });
  }
  const stops = how === 'round' ? pages.round(now.song, now.v, now.t).map((x) => ({ v: x.v, ver: x.ver, y: now.t, row: `[data-v-row="${x.v.id}"]` })) : pages.eras(now.ver, now.v, now.t).map((x, k) => ({ ...x, row: `.eras [data-k="${k}"]` }));
  const some = how === 'era' ? [stops[+a]] : stops;
  hold(some.length * 7);
  ear.sing(some.map((s) => e.score(s.ver, 0, s.v.stress)), { more: some.map((s, k) => ({ who: e.who(s.v, s.y, now.song + k), at: how === 'round' ? map.place(s.v) : {} })), done, step: (n, k) => {
    if (n < 0 || k) return; const row = document.querySelector(some[n].row); on(row); if (row && some.length > 1) row.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
    if (how === 'round') app.singer = some[n].v;
  } });
}

function roads(dt) {
  app.walkClock -= dt;
  if (app.walkClock > 0) return;
  app.walkClock = 1.6;
  const { h, t, island: i } = app, live = h.villages(t);
  if (live.length < 2) return;
  const a = live[Math.floor(Math.random() * live.length)];
  const near = live.filter((b) => b !== a).map((b) => ({ b, c: i.travel.cost[a.site][b.site] })).sort((x, y) => x.c - y.c).slice(0, 3);
  const b = near[Math.floor(Math.random() * near.length)];
  const boats = i.events.find((e) => e.type === 'boats');
  if (i.boats && !(boats && boats.y <= t)) return;
  if (b.c < 400) map.travel(a, b.b, i.travel.route(a.site, b.b.site), true);
}

// An ending is born, or dies. Rare enough to be worth a line.
function endings() {
  const g = app.island.grammar, { ends, p } = sheet;
  while (g && app.endingAt < g.events.length && g.events[app.endingAt].y <= app.t) {
    const x = g.events[app.endingAt++], m = g.markers[x.m], v = app.island.villages[x.v];
    if (x.type === 'ending') { const x0 = ends.e.first(m), sign = ends.e.sign({ x: m, at: m.track.find((s) => s.how === 'joined'), bound: true }); const was = p.word(x0.src, x0.year), it = `<a class="w" data-marker="${v.id},${m.need}">${sign}</a>`; caption(sign.replace(/-/g, '') === app.h.word(x0.src, x0.year) ? `In ${p.village(v, x.y)}, ${was} has been forgotten as a word for ‘${gloss(x0.c)}’, and lives on only as ${it}, on the ${m.side === 'after' ? 'end' : 'front'} of others.` : `In ${p.village(v, x.y)}, what was once ${was} ‘${gloss(x0.c)}’ is only <a class="w" data-marker="${v.id},${m.need}">${sign}</a> now, on the ${m.side === 'after' ? 'end' : 'front'} of other words.`, 3.2); }
    if (x.type === 'lost') caption(`In ${p.village(v, x.y)} the last sound of an old ending has gone. There is no way now to say ‘${needName(m.need)}’.`, 3.2);
  }
}

// One word stops being enough, or is enough again.
function finer() {
  const k = app.island.kinds;
  while (k && app.kindAt < k.events.length && k.events[app.kindAt].y <= app.t) { const s = sheet.kinds.line(k.events[app.kindAt++]); if (s) caption(s[0], s[1]); }
}

// A song catches on, or outlives its meaning.
function sung() {
  const s = app.island.songs;
  while (s && app.songAt < s.events.length && s.events[app.songAt].y <= app.t) { const x = sheet.songs.news(s.events[app.songAt++]); if (x) caption(x[0], x[1]); }
}

// News of the stranger's words.
function aftermath() {
  const x = app.island.visit;
  while (x && app.visitAt < x.events.length && x.events[app.visitAt].y <= app.t) { const s = sheet.left.line(x.events[app.visitAt++]); if (s) caption(s[0], s[1]); }
}

// Things worth looking up for, said once and quietly.
function happen() {
  endings(); finer(); sung(); aftermath();
  const i = app.island, e = i.events, { p } = sheet, h = app.h;
  while (app.eventAt < e.length && e[app.eventAt].y <= app.t) {
    const x = e[app.eventAt++], v = x.v !== undefined ? i.villages[x.v] : null, at = Math.max(x.y, 1);
    let s = '', w = 1;
    if (x.type === 'landing') { s = 'They come ashore. Nobody has said anything yet.'; w = 3; }
    if (x.type === 'named') { s = `The people ${v.id ? 'of the new village' : 'here'} have started calling this place ${p.village(v, at)}: ${x.parts.map(gloss).join('-')}.`; w = 2; }
    if (x.type === 'founding') { s = `${p.person(x.p)} leads ${num(x.n - 1)} others out of ${p.village(i.villages[x.from], at)} to live somewhere new.`; w = 2; }
    if (x.type === 'abandoned') { s = `${p.village(v, at)} is empty. ${x.n ? `The last ${x.n === 1 ? 'one goes' : num(x.n) + ' go'} to live in ${p.village(i.villages[x.to], at)}.` : ''}`; w = 3; }
    if (x.type === 'lastspeaker' && x.unlike > .16) { s = `${p.person(x.p)} dies, the last to speak the way they did in ${p.village(v, v.ended)}.`; w = 4; }
    if (x.type === 'invention') { s = `In ${p.village(v, at)}, ${p.person(x.p)} has made something new, and calls it ${x.l ? p.word(x.l, at) : 'nothing yet'}: a ${gloss(x.c)}.`.replace('a bronze', 'bronze').replace('a cloth', 'cloth').replace('a bread', 'bread').replace('a writing', 'writing'); w = 2; }
    if (x.type === 'stranger' && !i.visit.mine) { s = `A stranger is washed ashore at ${p.village(v, at)}, without a word.`; w = 4.5; }
    if (x.type === 'gift' && !i.visit.mine) { s = `In ${p.village(v, at)} the stranger has something nobody has seen, and calls it ${p.word(x.l, at)}: a ${gloss(x.c)}.`; w = 4.6; }
    if (x.type === 'taboo') { s = `${p.person(x.p)} has died, and in ${p.village(v, at)} no one will say ${p.word(x.l, at)}, ‘${gloss(x.c)}’, any more.`; w = 3; }
    if (x.type === 'proverb') { const pr = i.proverbs[x.pr]; s = `${p.person(pr.by)}, in ${p.village(v, at)}: “${p.english(pr)}”`; w = 1.5; }
    if (x.type === 'famine') s = `A hungry winter in ${p.village(v, at)}. ${x.lost} die.`;
    if (x.type === 'surge') { s = `The sea comes up into ${p.village(v, at)} at night. ${x.lost} are lost.`; w = 2; }
    if (x.type === 'mountain') { s = `Part of the mountain comes down on ${p.village(v, at)}. ${x.lost} die.`; w = 3; }
    if (x.type === 'sickness' && x.first === x.v) { s = `A sickness begins in ${p.village(v, at)}, and goes where the paths go.`; w = 3; }
    if (x.type === 'fading') s = `${{ fish: 'The fish have stopped coming to', river: 'The river has moved away from', snow: 'The winters are getting longer at', soil: 'The ground is tired around' }[x.why]} ${p.village(v, at)}.`;
    if (x.type === 'language') { const vs = x.vs.map((k) => i.villages[k]); s = `People from elsewhere can no longer follow what is said in ${vs.slice(0, 3).map((k) => p.village(k, at)).join(', ')}.`; w = 3.5; }
    if (x.type === 'change') { const c = i.changes[x.ch]; if (c.hit > 60 && c.eg) { s = `In ${p.village(v, at)} ${p.word(c.eg, at - 1)} has become ${p.word(c.eg, at)}, and so has every word like it. <span class="soft">${h.sign(c)}</span>`; w = 1.4; } }
    if (s) caption(s, w);
  }
}
function caption(s, w) {
  const now = performance.now();
  if (now < (app.capUntil || 0) && w <= (app.capWeight || 0)) return;
  app.capUntil = now + 4200 + w * 700; app.capWeight = w;
  const c = $('caption');
  c.innerHTML = s; c.classList.add('on');
  clearTimeout(app.capTimer);
  app.capTimer = setTimeout(() => c.classList.remove('on'), 6500);
}

// --- the sheet --------------------------------------------------------------

function open(view, { back = false } = {}) {
  if (!back && JSON.stringify(view) !== JSON.stringify(app.view)) app.trail.push(app.view);
  if (app.trail.length > 60) app.trail.shift();
  if (app.reading) { app.reading = false; app.singer = null; ear.hush(); app.quietUntil = 0; }
  app.view = view;
  if (view[0] === 'concept') app.focus = view[1];
  if (view[0] === 'island' || view[0] === 'need' || view[0] === 'song') app.focus = -1;
  if (view[0] === 'visit') { const m = sheet.left.main(); app.focus = m ? m.c : -1; }
  if (view[0] === 'need' || view[0] === 'song') map.fit(false);
  if (view[0] === 'village' && !back) map.flyTo(app.island.villages[view[1]]);
  $('sheet').classList.remove('shut');
  layout(); refresh(true);
  $('page').scrollTop = 0;
  if (view[0] === 'ask' && matchMedia('(hover:hover)').matches) $('hunt').focus();
  label();
}

function refresh(force) {
  if (!app.island) return;
  app.lastDrawn = Math.floor(app.t);
  if ($('sheet').classList.contains('shut')) return;
  if (!force && (app.view[0] === 'ask' || app.view[0] === 'about' || app.view[0] === 'person' || app.view[0] === 'guess' || app.reading)) return;
  $('page').innerHTML = sheet.render(app.view, Math.floor(app.t));
  $('where').textContent = sheet.title(app.view);
  $('back').style.visibility = app.trail.length ? '' : 'hidden';
}

function label() {
  $('play').textContent = app.playing ? '❚❚' : '▶';
  $('play').setAttribute('aria-label', app.playing ? 'Pause' : 'Play');
  $('pace').textContent = app.pace + '×';
  $('sound').textContent = ear.on ? 'Sound on' : 'Sound off';
  $('sound').setAttribute('aria-pressed', ear.on);
  $('yours').hidden = !(app.island && app.island.visit) || !app.begun;
  $('yours').textContent = app.island && app.island.visit && !app.island.visit.mine ? 'Their words' : 'Your words';
  $('askword').textContent = app.focus >= 0 ? gloss(app.focus) + '?' : 'anything?';
}

const voiceOf = (v, t, k = 0) => app.h.someone(v, t, k);
function sayKind(w, t) {
  const v = app.island.villages[app.island.kinds.words[w].v];
  app.quietUntil = performance.now() + 2500;
  ear.say([{ segs: sheet.kinds.e.segs(w, t), stress: v.stress, who: voiceOf(v, t, w) }]);
}
function sayWord(l, t, soft) {
  const x = app.island.lexemes[l], v = app.island.villages[x.v];
  app.quietUntil = performance.now() + 2500;
  ear.say([{ segs: app.h.segs(l, t), stress: v.stress, who: voiceOf(v, t, l) }], { soft });
}

document.addEventListener('click', (e) => {
  if (!app.island) return;
  const a = e.target.closest('[data-w],[data-v],[data-p],[data-c],[data-say],[data-go],[data-compare],[data-hearlife],[data-tour],[data-saying],[data-share],[data-leave],[data-guess],[data-option],[data-sayopt],[data-marker],[data-need],[data-sounds],[data-land],[data-unvisit],[data-kind],[data-song],[data-sing]');
  if (!a) return;
  const d = a.dataset, i = app.island;
  if (d.say) return sayWord(+d.say, +d.t);
  if (d.land) return goAshore(+d.land, Math.floor(app.t));
  if (d.unvisit) { const y = Math.floor(app.t); return settle(app.seed, y).then(() => { app.goOn = false; open(['island']); }); }
  if (d.sounds) {
    const v = i.villages[+d.sv], who = voiceOf(v, Math.min(app.t, v.ended >= 0 ? v.ended - 1 : app.t), 1);
    app.quietUntil = performance.now() + 2500;
    return ear.say(d.sounds.split(',').map((s) => ({ segs: s.split('.').map(Number), stress: v.stress, who, at: map.place(v) })), { phrase: true });
  }
  if (d.marker) return open(['marker', ...d.marker.split(',').map(Number)]);
  if (d.need) return open(['need', +d.need]);
  if (d.sing) return hearSong(d.sing);
  if (d.song) return open(['song', ...d.song.split(',').map(Number)]);
  if (d.kind) { const w = +d.kind, x = i.kinds.words[w]; sayKind(w, Math.max(app.t, x.year)); return open(['kind', w]); }
  if (d.w) { sayWord(+d.w, Math.max(app.t, i.lexemes[+d.w].year)); return open(['word', +d.w]); }
  if (d.v) return open(['village', +d.v]);
  if (d.p) return open(['person', +d.p]);
  if (d.c) return open(['concept', +d.c]);
  if (d.go) return open([d.go]);
  if (d.compare) return open(['compare', ...d.compare.split(',').map(Number)]);
  if (d.guess) { app.playing = false; label(); const z = sheet.puzzle(Math.floor(app.t)); return open(['guess', z], { back: app.view[0] === 'guess' }); }
  if (d.option) { const z = app.view[1]; z.picked = +d.option; refresh(true); return ear.say([{ segs: z.options.find((o) => o.right).segs, stress: 'penult', who: voiceOf(i.villages[0], 30) }]); }
  if (d.sayopt) return ear.say([{ segs: app.view[1].options[+d.sayopt].segs, stress: 'penult', who: voiceOf(i.villages[0], 30) }]);
  if (d.share) return share(a);
  if (d.leave) { $('intro').hidden = false; requestAnimationFrame(() => $('intro').classList.remove('gone')); app.playing = false; app.begun = false; document.body.classList.add('before'); $('sheet').classList.add('shut'); ear.hush(); layout(); label(); return; }
  if (d.hearlife) {
    const l = +d.hearlife, life = app.h.life(l, Math.max(app.t, i.lexemes[l].year)), items = [], ks = [];
    life.forEach((m, k) => { if (m.kind !== 'meaning' && m.kind !== 'also' && (!items.length || m.form !== items[items.length - 1].form)) { items.push({ form: m.form, segs: i.forms.get(m.form), stress: m.v.stress, who: voiceOf(m.v, m.y, k), gap: .65 }); ks.push(k); } });
    app.quietUntil = performance.now() + items.length * 1500; app.reading = true;
    const mark = (k) => { document.querySelectorAll('#life li').forEach((li) => { const on = +li.dataset.k === k; li.classList.toggle('now', on); if (on) li.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }); }); };
    return ear.say(items, { step: (n) => mark(ks[n]), done: () => { mark(-1); app.reading = false; } });
  }
  if (d.tour) {
    const c = +d.tour, vs = app.h.villages(app.t).map((v) => ({ v, l: app.h.usual(v, c, app.t) })).filter((x) => x.l);
    app.quietUntil = performance.now() + vs.length * 1300;
    const t = app.t;
    return ear.say(vs.map(({ v, l }, k) => ({ segs: app.h.segs(l, t), stress: v.stress, who: voiceOf(v, t, k), at: map.place(v), gap: .5 })), { step: (n) => map.say(vs[n].v, app.h.word(vs[n].l, t), '', '#ffb79c', true) });
  }
  if (d.saying) {
    const pr = i.proverbs[+d.saying], t = +d.t, v = i.villages[pr.v], who = voiceOf(v, t, pr.id);
    app.quietUntil = performance.now() + 4000;
    return ear.say(sheet.p.order(pr).map((k) => ({ segs: app.h.segs(pr.ls[k], t), stress: v.stress, who })), { phrase: true });
  }
});

const framed = window.parent !== window;
function share(b) {
  // Inside a frame the address is not one anybody could visit; the name is enough.
  const name = nameNow() + (app.t > 5 ? '--y' + Math.floor(app.t) : ''), url = framed ? name : location.href.split('#')[0] + '#' + name;
  const ok = () => { const was = b.textContent; b.textContent = 'Copied'; setTimeout(() => { b.textContent = was; }, 1800); };
  const no = () => { const s = document.createElement('p'); s.className = 'small'; s.textContent = url; b.closest('.btns').after(s); };
  if (navigator.clipboard) navigator.clipboard.writeText(url).then(ok, no); else no();
}

document.addEventListener('input', (e) => {
  if (e.target.id !== 'hunt') return;
  const s = e.target.value.trim().toLowerCase();
  document.querySelectorAll('#page section').forEach((sec) => {
    let any = false;
    sec.querySelectorAll('.pick a').forEach((a) => { const on = !s || a.textContent.toLowerCase().includes(s); a.hidden = !on; any = any || on; });
    sec.hidden = !any;
  });
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'hunt' && e.key === 'Enter') { const a = [...document.querySelectorAll('#page .pick a')].find((x) => !x.hidden); if (a) a.click(); return; }
  if (e.target.tagName === 'INPUT' || !app.begun || app.away) return;
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('play').click(); }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') seek(app.t + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 50 : 5));
  if (e.key === 'Escape') $('shut').click();
});

map.onpick = (x) => {
  if (!app.begun) return;
  if (!x) { if (innerWidth <= 820) { $('sheet').classList.add('shut'); layout(); } return; }
  if (app.view[0] === 'song' && sheet.songs.e.singers(app.view[1], app.t).some((s) => s.v === x.v)) { open(['song', app.view[1], x.v.id]); return hearSong('at,' + x.v.id); }
  if (x.l) { sayWord(x.l, app.t); return open(['word', x.l]); }
  open(['village', x.v.id]);
};

$('begin').onclick = begin;
$('wash').onclick = () => goAshore(-1, 180 + Math.floor(Math.random() * 240));
$('yours').onclick = () => open(['visit']);
$('play').onclick = () => { if (app.t >= END - 1) { seek(0); } app.playing = !app.playing; ear.wake(); label(); };
$('pace').onclick = () => { app.pace = { 1: 3, 3: 8, 8: .5, .5: 1 }[app.pace]; label(); };
$('sound').onclick = () => { ear.wake(); ear.mute(ear.on); label(); };
$('ask').onclick = () => open(['ask']);
$('home').onclick = () => (app.view[0] === 'island' && !$('sheet').classList.contains('shut') ? open(['about']) : open(['island']));
$('back').onclick = () => { if (app.trail.length) open(app.trail.pop(), { back: true }); };
$('shut').onclick = () => { $('sheet').classList.add('shut'); app.focus = app.view[0] === 'concept' ? app.focus : -1; layout(); label(); };
$('other').onclick = () => settle(randomSeedName());
$('seedform').onsubmit = (e) => { e.preventDefault(); const got = readName($('seed').value) || { seed: cleanSeed($('seed').value), year: 0 }, seed = got.seed || randomSeedName(); if (seed !== app.seed || got.year || got.visit || app.code) settle(seed, got.year, got.visit); };
window.addEventListener('hashchange', () => { const h = readHash(); if (!h) return; if (h.seed !== app.seed || (h.visit ? h.visit.code : '') !== (app.code || '')) settle(h.seed, h.year, h.visit); else if (h.year) app.want = h.year; });

function layout() {
  const small = innerWidth <= 820, shut = $('sheet').classList.contains('shut') || !app.begun, bar = $('bar').offsetHeight;
  map.resize(); river.resize();
  map.pad = app.begun ? (small ? { l: 8, r: 8, t: 60, b: shut ? bar : innerHeight * .52 + bar } : { l: 20, r: shut ? 20 : $('sheet').offsetWidth, t: 40, b: bar }) : { l: small ? 0 : innerWidth * .26, r: 0, t: 20, b: small ? innerHeight * .5 : 60 };
  map.fit(!app.begun || app.view[0] !== 'village');
}
let sizing;
window.addEventListener('resize', () => { clearTimeout(sizing); sizing = setTimeout(layout, 80); });

const first = readHash();
settle(first ? first.seed : 'quiet-heron-417', first ? first.year : 0, first ? first.visit : null);
requestAnimationFrame(frame);
void CONCEPTS; void CI; void N;
