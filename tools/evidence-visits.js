// Does a stranger's word get a fair hearing? Strangers wash ashore on a dozen
// islands and say new things, and the same count is made for them as for words
// the islanders coined themselves around the same time. Run: npm run evidence:visits
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Island } from '../src/sim/sim.js';
import { Visit, canLand } from '../src/sim/visit.js';
import { CONCEPTS, CI, N } from '../src/sim/concepts.js';
import { Rng } from '../src/sim/rng.js';
import { ID } from '../src/sim/phonology.js';

const CAME = 200, AFTER = [10, 50, 200], ISLANDS = +process.argv[2] || 12;
const THINGS = 'sea sun moon tree stone fire bird fish dog house cloud hand star shell flower mountain rain path'.split(' ').map((x) => CI[x]);

const grow = (seed) => { const i = new Island(seed); while (i.year < CAME) i.step(); return i; };
// is any descendant of this word still in ordinary use, by anyone, at year t?
function said(i, root, t, c = -1) {
  for (const v of i.villages) {
    let z = null;
    for (const q of v.census) if (q.y <= t) z = q; else break;
    if (!z || (v.ended >= 0 && v.ended <= t)) continue;
    for (let k = 0; k < z.rows.length; k += 3) if (i.lexemes[z.rows[k + 1]].root === root && (c < 0 || z.rows[k] === c)) return true;
  }
  return false;
}
const babble = (r) => { const C = ['p', 't', 'k', 'm', 'n', 's', 'l', 'r'].map((x) => ID[x]), V = ['a', 'e', 'i', 'o', 'u'].map((x) => ID[x]); return [r.pick(C), r.pick(V), r.pick(C), r.pick(V), ...(r.chance(.3) ? [r.pick(C), r.pick(V)] : [])]; };

function run(n) {
  const seed = 'castaway-' + n, out = {}, put = (k, row) => { (out[k] = out[k] || []).push(row); };
  const visit = (what, stays) => {
    const i = grow(seed), v = i.villages.find((x) => canLand(i, x));
    if (!v) return;
    const x = new Visit(i, v.id), r = new Rng(seed + what);
    if (what === 'gift') { for (const c of x.gifts) x.give(c, babble(r)); } else {
      const all = what === 'gap' ? CONCEPTS.filter((k) => k.cls === 'n' && k.point > .85 && x.named(k.i) < .5).map((k) => k.i) : THINGS.slice();
      for (const c of r.shuffle(all).slice(0, 5)) {
        const other = r.pick(THINGS), l = x.best(1, other), w = what === 'mistake' ? (l ? i.segs(l) : null) : babble(r);
        if (w && (what !== 'mistake' || other !== c)) for (let k = 0; k < 3; k++) x.say(1, c, w, THINGS); // three times, to a child
      }
    }
    x.end(stays);
    while (i.year < CAME + 200) i.step();
    for (const m of x.marks) put(what + (stays ? ', stays' : ''), AFTER.map((y) => said(i, m.root, CAME + y, m.any ? -1 : m.c)));
    if (what === 'gift' && !stays) for (const y of i.lexemes) if (y && (y.how === 'coined' || y.how === 'echo') && y.year > CAME - 40 && y.year <= CAME && CONCEPTS[y.c].point > .8) put('islanders', AFTER.map((t) => said(i, y.root, y.year + t)));
  };
  for (const w of ['gift', 'gap', 'coined', 'mistake']) for (const s of [false, true]) visit(w, s);
  return out;
}

if (!isMainThread) { parentPort.on('message', (n) => (n === null ? process.exit() : parentPort.postMessage(run(n)))); } else {
  const all = {}; let next = 0, left = ISLANDS;
  const names = { islanders: 'Islanders’ own new words', gift: 'A name for something new', gap: 'A name for something few of them had a word for', coined: 'A new name for something they know', mistake: 'Their own word, used wrongly' };
  for (let k = 0; k < Math.min(os.cpus().length, ISLANDS); k++) {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData }), feed = () => w.postMessage(next < ISLANDS ? next++ : null);
    w.on('message', (o) => {
      for (const key in o) (all[key] = all[key] || []).push(...o[key]);
      feed();
      if (--left) return;
      console.log(`${ISLANDS} islands, visited in the year ${CAME}. Still said after ${AFTER.join(', ')} years:\n`);
      for (const [key, rows] of Object.entries(all).sort((a, b) => Object.keys(names).indexOf(a[0].split(',')[0]) - Object.keys(names).indexOf(b[0].split(',')[0]))) {
        const [a, s] = key.split(','); console.log(`${(names[a] + (s ? ' (stranger stays)' : '')).padEnd(56)}${AFTER.map((_, j) => (Math.round(100 * rows.filter((r) => r[j]).length / rows.length) + '%').padStart(6)).join('')}   of ${rows.length}`);
      }
    });
    feed();
  }
}
void N;
