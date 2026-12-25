// One day on the beach.
//
// This is only the manners of the thing: who comes, who waits, what is shown
// and when it gets dark. What is understood, and what anyone takes home with
// them, is decided in sim/visit.js by the same rules as everything else.

import { Island } from './sim/sim.js';
import { CONCEPTS, CI } from './sim/concepts.js';
import { spell } from './sim/phonology.js';
import { Rng } from './sim/rng.js';
import { IDEAS } from './sim/kinds.js';
import { Visit, hear, canLand } from './sim/visit.js';
import { makeVoice } from './voice/synth.js';
import { Shore, THINGS } from './ui/shore.js';

const $ = (id) => document.getElementById(id);
const YOU = '#ffc2a6', THEY = '#fff6df';
class Gone extends Error {}

export class Ashore {
  constructor(ear) {
    this.ear = ear; this.shore = new Shore($('shore')); this.on = false; this.turn = 0; this.speed = 1;
    $('shore').addEventListener('click', (e) => { if (this.tap) this.tap(this.shore.hit(e.offsetX, e.offsetY, true)); });
    $('shore').addEventListener('pointerleave', () => { this.shore.hover = null; });
    $('shore').addEventListener('pointermove', (e) => { const k = this.tap && e.pointerType === 'mouse' ? this.shore.hit(e.offsetX, e.offsetY, true) : null; this.shore.hover = k; $('shore').style.cursor = k ? 'pointer' : ''; });
    $('goback').onclick = () => { const f = this.back; this.close(); if (f) f(); };
    let clock; window.addEventListener('resize', () => { if (!this.on || document.activeElement === $('noise')) return; clearTimeout(clock); clock = setTimeout(() => this.fit(), 120); });
    // keep the line you are typing above a phone's keyboard
    const vv = window.visualViewport; if (vv) vv.addEventListener('resize', () => { $('hands').style.bottom = document.activeElement === $('noise') ? Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px' : ''; });
  }

  fit() { return this.shore.resize(innerWidth <= 820 ? 204 : Math.min(190, innerHeight * .27)); }

  frame(dt) { if (this.on && this.painted) this.shore.draw(dt); }

  close() { this.on = false; this.turn++; this.painted = false; this.tap = null; this.ear.fire(false); this.ear.hush(); $('ashore').classList.remove('on'); setTimeout(() => { if (!this.on) $('ashore').hidden = true; }, 900); }

  // --- small helpers. All of them give up if you have gone.

  here(mine) { if (mine !== this.turn) throw new Gone(); }
  async wait(ms) { const mine = this.turn; await new Promise((ok) => setTimeout(ok, ms / this.speed)); this.here(mine); }
  tell(text, soft = false) { const p = $('tell'); if (p.textContent === text) return; p.classList.remove('in'); void p.offsetWidth; p.textContent = text; p.classList.toggle('soft', soft); p.classList.add('in'); }
  // Some things only need saying once. After that, watch.
  once(id, text) { if (this.said.has(id)) this.tell(''); else { this.said.add(id); this.tell(text); } }
  // buttons, or things on the beach: whichever is touched first
  choose(list, { things = false } = {}) {
    const mine = this.turn;
    return new Promise((ok, no) => {
      const done = (x) => { this.tap = null; this.shore.invite = false; this.shore.hover = null; $('offer').replaceChildren(); if (mine !== this.turn) no(new Gone()); else ok(x); };
      $('offer').replaceChildren(...list.map(([label, value, cls]) => { const b = document.createElement('button'); b.textContent = label; b.className = cls || 'chip'; if (label === '?') b.setAttribute('aria-label', 'Ask what it is'); b.onclick = () => done(value); return b; }));
      $('offer').scrollLeft = 0;
      this.shore.invite = things === true;
      this.tap = things ? (k) => { if (k) done({ k }); } : null;
    });
  }

  person(k) { return this.shore.people.find((p) => p.k === k); }
  voice(k) { if (k === 'you') return { id: this.myVoice, age: 27 }; const p = this.visit.company[k]; return { id: p.id, age: this.island.age(p) }; }
  async speak(k, segs, { at = null, big = 1, soft = .85, color } = {}) {
    const mine = this.turn, p = k === 'you' ? null : this.person(k), x = p ? this.shore.at('who' + k)[0] : this.shore.w / 2, len = 500 + segs.length * 95;
    this.shore.word(spell(segs), at || (p ? 'who' + k : [this.shore.w / 2, this.shore.sh * .985]), { color: color || (p ? THEY : YOU), big, id: k, life: 2.9 });
    if (p) p.talk = len / 1000 - .2;
    await Promise.race([new Promise((ok) => this.ear.say([{ segs, stress: this.visit.v.stress, who: this.voice(k), at: { pan: p ? (x / this.shore.w - .5) * .9 : 0, far: p ? .1 : 0 } }], { done: ok, soft })), new Promise((ok) => setTimeout(ok, (this.ear.ready ? len + 500 : 4500) / this.speed))]);
    this.here(mine);
  }
  look(k, at) { const p = this.person(k); if (p) p.look = at; }
  point(k, thing) { const p = this.person(k); if (!p) return; p.arm = thing ? this.shore.spot(thing) : null; p.look = p.arm; if (thing) this.shore.ring(thing, THEY); }
  show(thing) { return CI[thing]; }
  things() { return this.shore.things(); }
  view() { return this.things().map((k) => CI[k]); }
  keyOf(c) { return THINGS.find((k) => CI[k] === c); }
  // A word you have heard and could try.
  keep(segs) { const s = spell(segs); this.words.delete(s); this.words.set(s, segs.slice()); }
  // what you have been told stays beside the thing, and brightens once you have used it and been understood
  label(thing, segs, sure = true) { const was = this.shore.labels.get(thing), text = spell(segs); this.shore.labels.set(thing, { text, t: was && was.text === text ? 1 : 0, sure: sure || (!!was && was.sure && was.text === text) }); }
  enter(k) { if (this.person(k)) return; const p = this.visit.company[k]; this.shore.people.push({ k, id: p.id, age: this.island.age(p), come: 0 }); }

  // --- a word of your own ---------------------------------------------------------

  async noise(ask, { chips = [], quiet = null, voice = false } = {}) {
    const mine = this.turn, form = $('make'), box = $('noise');
    form.hidden = false; box.value = ''; $('low').hidden = !voice; $('sounds').textContent = '';
    this.tell(ask);
    // the hands take up more room now: keep whatever is on the mat in sight
    if (this.shore.tray) { const m = this.shore.mat(); $('shore').style.transform = `translateY(${-Math.max(0, m.y + m.h + 12 - $('tell').getBoundingClientRect().top)}px)`; }
    try {
      return await new Promise((ok, no) => {
        const leave = setInterval(() => { if (mine !== this.turn) { clearInterval(leave); no(new Gone()); } }, 200), done = (x) => { clearInterval(leave); ok(x); };
        box.oninput = () => { const w = hear(box.value); $('sounds').textContent = !box.value.trim() ? '' : w ? (spell(w) === box.value.trim().toLowerCase() ? '' : `sounds like ${spell(w)}`) : 'nobody could say that'; };
        form.onsubmit = (e) => { e.preventDefault(); const w = hear(box.value); if (w) { box.blur(); done(w); } else box.focus(); };
        $('any').onclick = () => { const w = this.babble(); box.value = spell(w); $('sounds').textContent = ''; this.ear.say([{ segs: w, stress: this.visit.v.stress, who: this.voice('you') }]); };
        $('low').onclick = () => { this.pickVoice(!this.lowVoice); const w = hear(box.value) || hear('ha'); this.ear.say([{ segs: w, stress: this.visit.v.stress, who: this.voice('you') }]); };
        $('offer').replaceChildren(...[...chips.map(([t, w]) => [t, w]), ...(quiet ? [[quiet, null]] : [])].map(([t, w]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (w ? ' w' : ''); b.textContent = t; b.onclick = () => done(w); return b; }));
        if (matchMedia('(hover:hover)').matches) box.focus();
      });
    } finally { form.hidden = true; $('shore').style.transform = ''; $('offer').replaceChildren(); $('hands').style.bottom = ''; }
  }
  babble() { const r = new Rng(String(Math.random())), C = ['p', 't', 'k', 'm', 'n', 's', 'l', 'r', 'w', 'h', 'b', 'd', 'sh'], V = ['a', 'e', 'i', 'o', 'u', 'a']; let s = ''; for (let i = 0, n = 1 + r.weighted([1, 7, 3]); i < n; i++) s += r.pick(C) + r.pick(V); if (r.chance(.3)) s += r.pick(['n', 's', 'l', 'm', 'k']); return hear(s); }
  pickVoice(low) { this.lowVoice = low; for (let id = this.visit.guest.id; ; id++) if ((makeVoice({ id, age: 27 }).f0 < 160) === low) { this.myVoice = id; break; } $('low').textContent = low ? 'Speak higher' : 'Speak lower'; }

  // --- the day ----------------------------------------------------------------------

  // where: { seed, painted, year, village }. Resolves with the island and its visit, or null.
  async land(where, back) {
    const mine = ++this.turn; this.on = true; this.painted = false; this.back = back;
    $('ashore').hidden = false; $('hands').style.bottom = ''; $('make').hidden = true; $('offer').replaceChildren(); $('tell').textContent = ''; $('drift').classList.remove('off');
    requestAnimationFrame(() => $('ashore').classList.add('on'));
    this.ear.wake();
    try {
      const i = this.island = new Island(where.seed); i.hold = where.year;
      this.tell('The boat went over in the dark. You hold on to what is left of it, and the sea takes you where it likes.');
      while (i.past < where.year || i.under) { i.advance(26); $('when').textContent = i.past; await new Promise((ok) => setTimeout(ok)); this.here(mine); }
      let v = i.villages[where.village];
      if (!v || !canLand(i, v)) v = i.villages.filter((x) => canLand(i, x)).sort((a, b) => b.people.length - a.people.length)[0];
      if (!v) { this.close(); return null; }
      this.visit = new Visit(i, v.id); this.visit.mine = true; this.words = new Map(); this.said = new Set(); this.with = 0; this.pickVoice(Math.random() < .5);
      Object.assign(this.shore, { people: [], day: .03, dayTo: .03, held: null, mine: null, thoughts: [], words: [], look: null, hush: false, tray: null, room: 0,
        loose: this.visit.gifts.filter((c) => c !== CI.boat).map((c) => CONCEPTS[c].id), rare: ['goat', 'eagle', 'owl'].filter((k) => this.visit.named(CI[k]) < .6) }); this.shore.labels.clear();
      const site = i.world.sites[v.site];
      await this.wait(1200);
      this.fit(); // sets the size; set() paints
      await this.shore.set({ world: i.world, hAt: where.painted.hAt, site, env: site.env }); this.here(mine);
      this.painted = true; $('drift').classList.add('off'); this.tell('');
      await this.wait(2200);
      await this.meet(); await this.morning(); await this.talkOn(); await this.night(); await this.leave();
      this.ear.fire(false);
      return { island: i, visit: this.visit };
    } catch (e) { if (e instanceof Gone) return null; throw e; }
  }

  async meet() {
    const { visit, island: i } = this, host = visit.company[0];
    this.tell('Someone has seen you.'); this.enter(0); await this.wait(2600);
    const name = host.name >= 0 ? i.forms.get(host.name) : null, me = this.person(0);
    if (name) {
      me.arm = [this.shore.at('who0')[0] - this.shore.u * .02, this.shore.at('who0')[1] - this.shore.u * .3]; me.nod = .6;
      this.tell('A hand on the chest.'); await this.speak(0, name, { big: 1.1 }); await this.wait(900);
    }
    me.arm = [this.shore.w * .5 + 14, this.shore.h * 1.1]; me.puzzled = 3;
    const said = await this.noise(name ? 'Then the hand turns to you.' : 'A hand is held out, open. You are being asked something.', { voice: true });
    me.arm = null; await this.speak('you', said);
    const back = visit.call(said); await this.wait(500);
    me.nod = 1; me.glad = 2.5; await this.speak(0, back, { big: 1.1 });
    this.tell(spell(back) === spell(said) ? 'That will do. It is what you are called here.' : `You said ${spell(said)}. Here, you are ${spell(back)}.`);
    await this.wait(2400);
  }

  async morning() {
    const r = new Rng(this.visit.guest.id + '/shown'), near = r.shuffle(['fire', 'sea', 'stone', 'tree', 'dog', 'house', 'sun', 'boat', 'mountain']).filter((k) => this.things().includes(k) && this.visit.best(0, CI[k]));
    this.tell('They start with what is near.');
    const forms = new Set(), shown = [];
    for (const k of near) {
      if (forms.size > 2) break; const l = this.visit.best(0, CI[k]), f = spell(this.island.segs(l)); if (forms.has(f)) continue; forms.add(f);
      this.point(0, k); await this.wait(650); this.visit.ask(0, CI[k]); await this.speak(0, this.island.segs(l), { at: k }); this.keep(this.island.segs(l)); this.label(k, this.island.segs(l), false); shown.push(k); await this.wait(1150); this.day(.035);
    }
    // then the first of them again, and they wait for you
    const k = shown[0]; if (!k) { this.point(0, null); return; }
    const me = this.person(0); this.point(0, k); this.shore.ring(k, THEY, 60); await this.wait(700); me.look = null; me.puzzled = 3; this.tell('Say it back.');
    const words = [...this.words].map(([s, segs]) => [s, segs, 'chip w']), segs = await this.choose(words); me.arm = null; this.shore.ring(null, THEY);
    this.shore.mine = { k }; await this.say(k, segs); this.shore.mine = null; this.point(0, null); await this.wait(300);
  }

  day(by) { const to = Math.min(.86, (this.shore.dayTo ?? this.shore.day) + by); this.glide(to, 1600); }
  glide(to, ms) { const s = this.shore, from = s.day, t0 = performance.now(), mine = this.turn, id = this.gliding = (this.gliding || 0) + 1; s.dayTo = to; const go = () => { if (mine !== this.turn || id !== this.gliding) return; const u = Math.min(1, (performance.now() - t0) / ms * this.speed); s.day = from + (to - from) * u * u * (3 - 2 * u); if (u < 1) requestAnimationFrame(go); }; go(); }

  async talkOn() {
    let fed = false;
    for (let n = 0; this.shore.dayTo < .82; n++) {
      if (n === 6) { fed = true; await this.supper(); }
      if (n === 4) { this.enter(1); this.with = 1; this.tell('A child has come to look at you, and would like a turn.'); await this.wait(2600); this.look(0, null); }
      if (n % 3 === 2) await this.theirs(); else if (await this.yours(n > 2 ? 'Let the day go by' : null, n)) break;
      this.day(.066);
    }
    if (!fed) await this.supper();
  }

  // They say something, and wait to see where you look.
  async theirs() {
    const { visit, island: i } = this, w = this.with, here = this.things();
    const known = here.filter((k) => { const l = visit.best(w, CI[k]); return l && this.words.has(spell(i.segs(l))); }), fresh = known.filter((k) => !this.shore.labels.has(k)), k0 = (fresh.length ? fresh : known)[Math.floor(Math.random() * (fresh.length || known.length))];
    if (!k0) return;
    const c = CI[k0], segs = i.segs(visit.best(w, c)), me = this.person(w); this.look(w, null); this.shore.ring(null, THEY); this.shore.hush = true;
    await this.speak(w, segs, { big: 1.1 }); this.once('where', 'Which? Point.'); if (this.said.has('where2')) this.tell('Which?'); this.said.add('where2'); me.arm = [this.shore.w * .5, this.shore.h * 1.05]; me.puzzled = 2; this.shore.think(w, null, 60);
    let got; do { got = await this.choose([['Hear it again', 'again', 'chip']], { things: true }); if (got === 'again') await this.speak(w, segs, { big: 1.1 }); } while (got === 'again' || got.k.startsWith('who'));
    me.arm = null; this.tell(''); this.shore.mine = { k: got.k }; this.shore.ring(got.k, YOU); this.look(w, this.shore.spot(got.k)); visit.answer(w, c, CI[got.k]); await this.wait(800); this.shore.hush = false; this.look(w, null);
    // two things can have one name
    const same = got.k !== k0 && visit.best(w, CI[got.k]) && spell(i.segs(visit.best(w, CI[got.k]))) === spell(segs);
    if (got.k === k0 || same) { me.nod = 1; me.glad = 2.5; this.label(got.k, segs); this.shore.think(w, got.k, 2.4); await this.wait(1700); } else {
      me.shake = 1; this.shore.think(w, k0, 4); await this.wait(1100); this.point(w, k0); await this.speak(w, segs, { at: k0 }); this.label(k0, segs, false); await this.wait(900); this.point(w, null);
    }
    this.shore.mine = null;
  }

  // Supper is laid out, and it turns out that one word was not all there was to say.
  async supper() {
    const { visit, island: i, shore } = this, tray = visit.lay(0); if (!tray) return;
    const { k: idea, who: w, sorts } = tray, plain = visit.best(w, IDEAS[idea].c), at = (n) => 'kind' + n, form = (l) => i.kinds.segs(l), named = [], bare = [];
    this.tell('Supper has come up from the water. They put it down where you can see.');
    this.enter(w); this.with = w; const me = this.person(w); for (const p of shore.people) { p.arm = null; p.look = null; }
    shore.ring(null, YOU); shore.ring(null, THEY); shore.mine = null; shore.lay(sorts.map((s) => IDEAS[idea].sorts[s].id)); this.day(.05);
    await this.wait(3600); this.tell('');
    // all of it has one name
    if (plain) { visit.ask(w, IDEAS[idea].c); await this.sweep(w, i.segs(plain)); this.keep(i.segs(plain)); await this.wait(1100); }
    // and each has its own
    for (let n = 0; n < sorts.length; n++) {
      const l = visit.kindWord(w, idea, sorts[n], sorts); if (!l) { bare.push(n); continue; }
      this.point(w, at(n)); await this.wait(550); visit.teach(sorts[n]); await this.speak(w, form(l), { at: at(n) }); this.label(at(n), form(l), false); named.push({ n, l, text: spell(form(l)) }); await this.wait(900);
    }
    this.point(w, null); shore.ring(null, THEY); await this.wait(500);
    const all = [...new Map(named.map((x) => [x.text, x])).values()], order = new Rng(String(Math.random())).shuffle(all.slice());
    // which is which?
    for (const x of order.slice(0, 2)) {
      shore.hush = true; await this.speak(w, form(x.l), { big: 1.1 }); this.tell('Which?'); me.arm = [shore.w * .5, shore.h * 1.05]; me.puzzled = 2;
      let got; do { got = await this.choose([['Hear it again', 'again', 'chip'], ['Enough', 'enough', 'chip']], { things: true }); if (got === 'again') await this.speak(w, form(x.l), { big: 1.1 }); } while (got === 'again' || (got.k && !got.k.startsWith('kind')));
      me.arm = null; this.tell(''); shore.hush = false; if (got === 'enough') return this.cleared();
      const p = +got.k[4]; shore.mine = { k: got.k }; shore.ring(got.k, YOU); this.look(w, shore.spot(got.k)); await this.wait(700); this.look(w, null);
      if (visit.pick(sorts[x.n], sorts[p]) || named.some((y) => y.n === p && y.text === x.text)) { me.nod = 1; me.glad = 2.5; this.label(got.k, form(x.l)); shore.think(w, got.k, 2.2); await this.wait(1600); } else { me.shake = 1; await this.wait(900); this.point(w, at(x.n)); await this.speak(w, form(x.l), { at: at(x.n) }); await this.wait(900); this.point(w, null); }
      shore.mine = null; shore.ring(null, YOU); shore.ring(null, THEY);
    }
    // now you say one
    const x = order[2] || order[0], chips = () => new Rng(String(Math.random())).shuffle([...new Map([...all.map((y) => [y.text, form(y.l)]), ...(plain ? [[spell(i.segs(plain)), i.segs(plain)]] : [])])]);
    for (let tries = 0; tries < 3; tries++) {
      shore.hush = true; shore.labels.delete(at(x.n)); this.point(w, at(x.n)); shore.ring(at(x.n), THEY, 60); await this.wait(600); me.look = null; me.puzzled = 3; this.tell(tries ? 'Yes. But which?' : 'And this one? You say it.');
      const segs = await this.choose(chips().map(([s, g]) => [s, g, 'chip w'])), r = visit.sayKind(sorts[x.n], segs); this.tell(''); me.puzzled = 0;
      await this.speak('you', segs, { at: at(x.n) }); await this.wait(350);
      if (r.plain && tries < 2) { me.nod = .7; await this.sweep(w, i.segs(plain)); await this.wait(700); continue; }
      shore.hush = false; await this.answered(w, x.n, x.l, r); break;
    }
    shore.hush = false; this.point(w, null); shore.ring(null, THEY);
    // and one they have nothing to call but what they call them all
    if (bare.length && plain) {
      const n = bare[0]; this.point(w, at(n)); shore.ring(at(n), THEY, 60); await this.wait(600); await this.speak(w, i.segs(plain), { at: at(n) }); await this.wait(700); me.shake = .7; await this.wait(1100); me.look = null; me.puzzled = 4;
      const segs = await this.noise('They have nothing more to call this one. Have you?', { chips: all.map((y) => [y.text, form(y.l)]), quiet: 'No' });
      if (segs) { const r = visit.sayKind(sorts[n], segs); this.tell(''); me.puzzled = 0; await this.speak('you', segs, { at: at(n) }); await this.wait(400); if (r.plain) { me.nod = 1; await this.wait(900); } else await this.answered(w, n, 0, r); } else me.nod = .5;
    }
    return this.cleared();
  }
  // What they make of what you called it. l: what they call it themselves, if anything.
  async answered(w, n, l, r) {
    const { visit, island: i, shore } = this, me = this.person(w), k = 'kind' + n, said = i.kinds.segs.bind(i.kinds); if (r.plain) return;
    if (r.ok) { shore.think(w, k, 3); me.nod = 1; me.glad = 3; await this.speak(w, said(r.w)); this.label(k, said(r.w)); await this.wait(1300); return; }
    if (r.guess >= 0) { me.puzzled = 2; shore.think(w, 'kind' + visit.tray.sorts.indexOf(r.guess), 2.8); await this.wait(1900); } else { me.puzzled = 2; shore.think(w, null, 1.4); await this.wait(1400); }
    if (!l && r.learned) { me.arm = null; me.look = null; shore.think(w, k, 3.4); me.nod = .6; await this.speak(w, said(r.w), { soft: .85 }); this.label(k, said(r.w)); if (r.made) this.once('first', 'They had no word for that. Now they have yours.'); await this.wait(2200); return; }
    me.shake = 1; await this.wait(700);
    if (l) { this.point(w, k); await this.speak(w, said(l), { at: k }); this.label(k, said(l), false); await this.wait(1100); }
  }
  // An open hand passed over the whole of it.
  async sweep(w, segs) {
    const { shore } = this, me = this.person(w), n = shore.tray.sorts.length, from = shore.at('kind0'), to = shore.at('kind' + (n - 1)), m = shore.mat(), t0 = performance.now(), mine = this.turn, ms = 1900;
    const go = () => { if (mine !== this.turn) return; const u = Math.min(1, (performance.now() - t0) / ms * this.speed), e = u * u * (3 - 2 * u); me.arm = me.look = [from[0] + (to[0] - from[0]) * e, from[1]]; if (u < 1) requestAnimationFrame(go); }; go();
    shore.ringAll(THEY, 2.8); await this.wait(350); await this.speak(w, segs, { at: [m.x + m.w / 2, m.y + m.h * .5], big: 1.15 }); await this.wait(Math.max(0, ms - (performance.now() - t0))); me.arm = me.look = null;
  }
  async cleared() { const { shore } = this; for (const p of shore.people) { p.arm = null; p.look = null; p.puzzled = 0; } shore.marks = []; shore.mine = null; shore.hush = false; for (const p of shore.people) shore.think(p.k, null, 0); shore.lay(null); this.tell('It goes to the fire.'); this.day(.05); await this.wait(1700); this.tell(''); }

  // You point at something. Then ask, or say something.
  async yours(enough, n = 9) {
    const others = this.shore.people.length > 1;
    if (others) this.once('turn', 'Your turn. You can turn to someone else, too.'); else this.once('point', 'Now you. Point at anything.');
    let got = await this.choose(enough ? [[enough, 'enough', 'chip']] : [], { things: true });
    for (;;) {
      if (got === 'enough') return true;
      if (got.k.startsWith('who')) { this.with = +got.k[3]; const p = this.person(this.with); for (const q of this.shore.people) q.look = q === p ? null : [this.shore.at(got.k)[0], this.shore.at(got.k)[1] - this.shore.u * .8]; p.glad = 1.5; this.tell(''); got = await this.choose(enough ? [[enough, 'enough', 'chip']] : [], { things: true }); continue; }
      const k = got.k; this.shore.ring(k, YOU, 60); this.shore.mine = { k }; this.look(this.with, this.shore.spot(k)); this.once('ask', 'Ask, or say what you think it is.');
      const words = [...this.words].reverse().slice(0, 14).map(([s, segs]) => [s, { say: segs }, 'chip w']);
      got = await this.choose([['?', 'ask', 'chip main ask'], ...words, ['a new word', 'own', 'chip']], { things: 'quiet' });
      if (got === 'ask') { await this.ask(k); break; }
      if (got === 'own') { const w = await this.noise('What will you call it?', { quiet: 'Never mind' }); if (!w) { got = { k }; continue; } got = { say: w }; }
      if (got.say) { await this.say(k, got.say); break; }
    }
    this.shore.ring(null, YOU); this.shore.mine = null; this.point(this.with, null); return false;
  }

  async ask(k) {
    const { visit, island: i } = this, w = this.with, l = visit.ask(w, CI[k]), me = this.person(w); await this.wait(250);
    if (!l) { me.puzzled = 3.5; this.shore.think(w, null, 3); await this.wait(1300); me.shake = .8; this.look(w, null); this.once('none', 'They have no word for it.'); await this.wait(1900); return; }
    this.tell(''); me.arm = me.look = this.shore.spot(k); await this.speak(w, i.segs(l), { at: k }); this.keep(i.segs(l)); this.label(k, i.segs(l), false); await this.wait(800);
  }

  async say(k, segs) {
    const { visit, island: i } = this, w = this.with, me = this.person(w), c = CI[k];
    this.look(w, null); this.tell(''); await this.speak('you', segs, { at: k });
    const r = visit.say(w, c, segs, this.view()), form = i.segs(r.l), own = () => { const l = visit.best(w, c); return l && l !== r.l ? i.segs(l) : null; };
    await this.wait(420);
    if (r.ok) { this.shore.think(w, k, 3); me.nod = 1; me.glad = 3; await this.speak(w, form); this.keep(form); this.label(k, form); await this.wait(1300); return; }
    if (r.taken >= 0 && r.taken !== c) {
      const other = this.keyOf(r.taken); me.puzzled = 2; this.shore.think(w, other, 3); await this.wait(700); this.point(w, other); this.once('other', 'That is not what you meant.'); await this.wait(1900);
      this.look(w, this.shore.spot(k)); me.arm = null; this.shore.ring(null, THEY); await this.wait(700);
    } else { me.puzzled = 2.5; this.shore.think(w, null, 1.6); this.look(w, this.shore.spot(k)); await this.wait(1300); }
    if (r.learned) {
      this.look(w, null); this.shore.think(w, k, 3.4); await this.speak(w, form, { soft: .85 }); this.keep(form); if (!r.had) this.label(k, form);
      const bent = r.made && spell(form) !== spell(segs);
      if (bent) this.once('bent', `You said ${spell(segs)}. It comes back as ${spell(form)}, but it comes back.`); else if (!r.had) this.once('first', 'They had no word for that. Now they have yours.'); else this.once('try', 'They try it your way.');
      await this.wait(2200);
    } else {
      const o = own(); me.shake = 1; await this.wait(500);
      if (o) { this.shore.think(w, k, 3.2); this.point(w, k); await this.speak(w, o, { at: k }); this.keep(o); this.label(k, o, false); this.once('own', 'They already have a word for it.'); }
      await this.wait(1900);
    }
  }

  async night() {
    const { visit } = this;
    this.shore.ring(null, YOU); this.tell('The light is going. They make room for you by the fire.'); this.enter(1); this.enter(2); this.with = 2; this.glide(1, 6500); this.ear.fire(true); await this.wait(6300);
    for (let n = 0; n < 3; n++) if (await this.yours('Enough for tonight', 3)) break;
    if (!visit.gifts.length) { this.tell('They talk across you, not unkindly, until the fire is low.'); await this.wait(3600); return; }
    let n = 0; for (const c of visit.gifts) await this.offer(c, n++);
  }

  // Something of yours, handed round. If you have named it already, it goes by that.
  async offer(c, n) {
    const { visit, island: i, shore } = this, boat = c === CI.boat, before = visit.log.filter(([op, , x]) => op === 's' && x === c).pop();
    for (const p of shore.people) p.look = boat ? shore.spot('boat') : null;
    if (boat) { shore.mine = { k: 'boat' }; shore.ring('boat', YOU, 60); } else this.held(c);
    this.tell(n ? 'And this.' : boat ? 'Nobody here has seen a boat like it.' : 'This came ashore with you. Nobody here has seen one.');
    await this.wait(n ? 1500 : 2300); const ms = this.ear.play(CONCEPTS[c].id); if (ms) await this.wait(ms + 300);
    for (const p of shore.people) { p.look = null; p.puzzled = before ? 0 : 3; if (!before) shore.think(p.k, null, 60); }
    const segs = before ? before[3] : await this.noise('What is it called?', { chips: [...this.words].reverse().slice(0, 8), quiet: 'Say nothing' });
    for (const p of shore.people) shore.think(p.k, null, 0);
    const down = () => { shore.held = null; shore.mine = null; shore.ring(null, YOU); };
    if (!segs) { this.tell('You put it away.'); await this.wait(1600); down(); return; }
    await this.speak('you', segs); const { l } = visit.give(c, segs), form = i.segs(l); this.keep(form); await this.wait(400);
    if (boat) this.label('boat', form);
    this.once('round', 'It goes round the fire.');
    for (const k of n ? [2, 1] : [1, 0, 2]) { const p = this.person(k); p.glad = 3; p.nod = .5; await this.speak(k, form, { soft: k === 1 ? .85 : .75 }); }
    for (const x of [.1, .88]) { const q = visit.v.people[Math.floor(Math.random() * visit.v.people.length)]; shore.word(spell(form), [shore.w * x, shore.sh * .62], { color: 'rgba(255,246,223,.75)', big: .7, id: 'x' + x }); this.ear.say([{ segs: form, stress: visit.v.stress, who: { id: q.id, age: i.age(q) }, at: { pan: x * 1.4 - .7, far: .5 } }], { over: true, soft: .8 }); await this.wait(600); }
    await this.wait(1300); down(); await this.wait(400);
  }
  held(c) { this.shore.held = { c }; }

  async leave() {
    const { visit, shore } = this; this.tell(''); const t0 = performance.now(); while (shore.veil < .72) { shore.veil = Math.min(.72, (performance.now() - t0) / 2600); await this.wait(16); }
    this.tell('You could go with the fair weather, in the spring. Or you could stay, and grow old here.');
    const stay = await this.choose([['Go in the spring', 0, 'chip main'], ['Stay for good', 1, 'chip main']]);
    visit.end(stay === 1);
    this.tell(stay ? 'Then you stay.' : 'Then in the spring you go.'); await this.wait(1500); this.tell('The years will do the rest.'); await this.wait(2000);
    shore.veil = 0;
  }
}
