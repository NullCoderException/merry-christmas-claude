// Do songs outlive the language they were made in?
//
// Every song still sung somewhere is set beside the same words as people say them
// now, and then the things that might be keeping it are taken away one at a time.
// `npm run evidence:songs`

import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import os from 'node:os';
import { Island } from '../src/sim/sim.js';
import { formDistance } from '../src/sim/phonology.js';

const SEEDS = (process.argv[2] || 'quiet-heron-417,ember,windward-owl-7,b3,lark-9,far-otter-88').split(',');
const T = +(process.argv[3] || 900), mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const AGES = [[0, 100], [100, 250], [250, 500], [500, 2000]];

function run({ seed, opt }) {
  const i = new Island(seed, { ...opt, grammar: 0, kinds: 0 }), S = i.songs, rows = [];
  while (i.year < T && i.step());
  const live = i.villages.filter((v) => v.ended < 0), said = new Set();
  for (const v of live) for (const t of v.top) if (t.length && t[t.length - 2]) said.add(i.lexemes[t[t.length - 2]].root);
  for (const v of live) {
    const here = new Set(v.top.filter((t) => t.length && t[t.length - 2]).map((t) => i.lexemes[t[t.length - 2]].root));
    for (const [s, t] of S.state(v).track) {
      if (t[t.length - 2] < t[t.length - 1] * .1) continue;
      const song = S.songs[s], x = S.versions[t[t.length - 3]], first = S.versions[song.first];
      song.words.forEach((w, k) => {
        if (first.forms.indexOf(first.forms[k]) < k) return; // each word once
        const was = S.forms.get(first.forms[k]), root = i.lexemes[w.l].root, now = i.common(v, w.c), near = S.nearest(v, x.forms[k]);
        rows.push({ age: T - song.year, v: v.id, s, sung: formDistance(was, S.forms.get(x.forms[k])), kept: x.roots[k] === root, spoken: now ? formDistance(was, i.segs(now)) : 1, same: !!now && i.lexemes[now].root === root, got: !!near && near[0] === w.c, other: !!near && near[0] !== w.c, gone: !here.has(root), dead: !said.has(root) });
      });
    }
  }
  const lives = S.songs.filter((s) => s.year <= T - 300).map((s) => { let end = 0; for (const st of S.of) if (st) { const t = st.track.get(s.id); if (t) for (let j = 0; j < t.length; j += 4) end = Math.max(end, t[j + 2] ? (t[j + 4] ?? T) : t[j]); } return Math.max(0, end - s.year); });
  return { rows, lives, made: S.songs.length };
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage({ id: job.id, out: run(job) }));
else {
  const ways = [['as it is', {}], ['words never sung as people say them now', { songPull: 0 }], ['changes of sound go through songs too', { songShift: 1 }], ['misheard four times as often', { songSlip: .06 }], ['learned over and over, as talk is', { songOften: .5 }], ['no sound change', { soundChange: 0 }]];
  const jobs = ways.flatMap(([, opt], k) => SEEDS.map((seed) => ({ k, seed, opt }))).map((j, id) => ({ ...j, id })), done = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, os.availableParallelism()) }, () => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url));
    const give = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else { w.terminate(); ok(); } };
    w.on('message', ({ id, out }) => { done[id] = out; give(); });
    w.on('error', no);
    give();
  })));
  const pc = (a, f) => `${Math.round(100 * mean(a.map((x) => +f(x))))}%`.padStart(5), un = (a, f) => mean(a.map(f)).toFixed(2).padStart(5);
  console.log(`${SEEDS.length} islands in the year ${T}. Each word of each song sung by at least a tenth of a village.\n`);
  ways.forEach(([name], k) => {
    const mine = jobs.filter((j) => j.k === k).map((j) => done[j.id]), rows = mine.flatMap((o) => o.rows), lives = mine.flatMap((o) => o.lives).sort((a, b) => a - b);
    console.log(`${name}   (${mine.reduce((a, o) => a + o.made, 0)} songs made; of those made by ${T - 300}, half were gone after ${lives[lives.length >> 1]} years, and ${pc(lives, (x) => x > 300).trim()} lasted more than 300)`);
    for (const [a, b] of AGES) {
      const r = rows.filter((x) => x.age >= a && x.age < b); if (!r.length) continue;
      const by = new Map(); for (const x of r) { const key = x.v + '/' + x.s; if (!by.has(key)) by.set(key, []); by.get(key).push(x); }
      console.log(`  ${(b > 1000 ? `over ${a}` : `${a}-${b}`).padEnd(8)} years old ${String(r.length).padStart(5)} words   unlike the first singer's: sung ${un(r, (x) => x.sung)}  spoken ${un(r, (x) => x.spoken)}   still the same word: sung ${pc(r, (x) => x.kept)}  spoken ${pc(r, (x) => x.same)}   understood ${pc(r, (x) => x.got)}   taken for another ${pc(r, (x) => x.other)}   sung but no longer said here ${pc(r, (x) => x.kept && x.gone)}, anywhere ${pc(r, (x) => x.kept && x.dead)}   most of it lost on them ${pc([...by.values()], (w) => mean(w.map((x) => +x.got)) < .5)}`);
    }
  });
}
