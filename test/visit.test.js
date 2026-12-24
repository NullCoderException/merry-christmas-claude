import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Island } from '../src/sim/sim.js';
import { Visit, canLand, hear, pack, unpack, replay } from '../src/sim/visit.js';
import { CI } from '../src/sim/concepts.js';
import { spell, sayable } from '../src/sim/phonology.js';
import { History } from '../src/history.js';
import { Prose } from '../src/prose.js';
import { VisitPages } from '../src/castaway.js';

const grow = (seed, y, opt) => { const i = new Island(seed, opt); while (i.year < y) i.step(); return i; };
const print = (i) => createHash('sha1').update(JSON.stringify([i.forms.list, i.events, i.villages.map((v) => [v.site, v.pop, v.top]), i.lexemes.map((x) => x && x.forms)])).digest('hex');
const VIEW = ['sea', 'fire', 'stone', 'tree', 'dog', 'boat'].map((x) => CI[x]);
const shore = (i) => i.villages.find((v) => canLand(i, v)).id;
function day(i, stays = false) {
  const x = new Visit(i, shore(i));
  x.call(hear('Chris')); x.ask(0, CI.sea); x.answer(0, CI.sea, CI.fire); x.answer(0, CI.sea, CI.sea);
  x.say(1, CI.stone, i.segs(x.best(1, CI.sea) || x.best(0, CI.sea)), VIEW);
  x.say(1, CI.dog, hear('lumo'), VIEW); x.say(1, CI.dog, hear('lumo'), VIEW);
  for (const c of x.gifts) x.give(c, hear(c % 2 ? 'bela' : 'tomi'));
  x.end(stays); return x;
}

// Taken from the island before strangers could come. Links people have shared depend on this.
test('islands nobody visits are exactly as they always were', () => {
  assert.equal(print(grow('quiet-heron-417', 260)), '4e8c4f8e3fbaf2b4440c93a27d96ae7a7c161cc3');
  assert.equal(print(grow('test-gull-1', 260)), 'af3a65a00f9372a76deb39e58a398ebaaea3f0e1');
});

test('a visit can be written into a link and done again, to the letter', () => {
  for (const stays of [false, true]) {
    const a = grow('test-gull-1', 200), x = day(a, stays), code = pack(x), v = unpack(code);
    assert.match(code, /^[A-Za-z0-9_]+$/);
    assert.equal(v.year, 200);
    const b = grow('test-gull-1', v.year), y = replay(b, v);
    assert.equal(pack(y), code);
    for (let k = 0; k < 60; k++) { a.step(); b.step(); }
    assert.equal(print(a), print(b));
    assert.deepEqual(a.visit.events, b.visit.events);
  }
});

test('links from the first version still mean what they did', () => {
  // from a visit made before the wreck held more than one thing
  const v = unpack('13I0100044vyi42K40Z41142Ko0g0P0M110D161K0U0Z1w1g1m1s1y2K1f1lc164y8y880Z1wc0U41BuHd1g68A8D0D9160P51fd1K4DBxH91f2Kd1s4uA8Dd1168A8D0D60Do0b0Q0R110D161K0U0Z1y2K1fe1f68A8D0De0U8iy2yvy4yg2R41BuHk00');
  const i = grow('test-gull-1', v.year), x = replay(i, v);
  assert.equal(x.gifts.length, 1);
  while (i.year < 260) i.step();
  assert.equal(print(i), 'b14f41cbd4e4b7a2c551ddaf5792b95c3ba8a170');
});

test('coming ashore changes nothing before the day, and something after', () => {
  const a = grow('test-gull-1', 200), b = grow('test-gull-1', 200), was = print(a);
  assert.equal(print(b), was);
  day(b);
  while (a.year < 230) { a.step(); b.step(); }
  assert.deepEqual(a.events.filter((e) => e.y < 200), b.events.filter((e) => e.y < 200));
  assert.notEqual(print(a), print(b));
});

test('if nobody can learn, a stranger’s word goes nowhere', () => {
  const i = grow('test-gull-1', 200); i.opt.learning = 0;
  const x = new Visit(i, shore(i)), r = x.say(1, CI.dog, hear('lumo'), VIEW);
  assert.equal(r.learned, false);
  assert.equal(x.weight(x.company[1], CI.dog, r.l), 0);
});

test('a stranger’s only new words are the ones they chose', () => {
  const i = grow('test-gull-1', 200), x = day(i, true);
  while (i.year < 250) i.step();
  for (const l of i.lexemes) if (l && l.by === x.guest.id) assert.equal(l.how, 'stranger');
});

test('letters are heard as sounds a mouth can make', () => {
  assert.equal(spell(hear('luma')), 'luma');
  assert.equal(spell(hear('Chris')), 'kris');
  for (const w of ['Strengths', 'xyz', 'Zoë', 'bbbb', 'a', 'qwrtpsdf', 'schtroumpf', 'Åse', 'christopher', 'mmm', 'aeiou', 'Thomas', '<b>hi</b>']) { const s = hear(w); assert.ok(s && sayable(s) && s.length <= 10, w); }
  assert.equal(hear('123 !'), null);
});

test('broken links are turned away', () => {
  const i = grow('test-gull-1', 200), code = pack(day(i));
  for (const bad of ['', '1', '9' + code.slice(1), code.slice(0, -2), code + 'z', 'hello', '1zzzzzzzz']) assert.throws(() => unpack(bad), Error, bad);
});

test('what it says about a visit is whole, whatever became of it', () => {
  for (const [seed, stays] of [['test-gull-1', false], ['castaway-3', true]]) {
    const i = grow(seed, 200), x = day(i, stays); x.mine = stays;
    while (i.year < 420) i.step();
    const h = new History(i), pages = new VisitPages(h, new Prose(h));
    for (const t of [100, 200, 201, 230, 300, 419]) assert.doesNotMatch(pages.page(t), /undefined|NaN|\[object|null/);
    for (const e of x.events) { const s = pages.line(e); if (s) assert.doesNotMatch(s[0], /undefined|NaN|\[object|null/); }
    assert.ok(x.events.some((e) => e.type === 'left' || e.type === 'died'));
  }
});
