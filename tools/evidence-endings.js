// Do endings grow by themselves, or did I put them there?
//
// The same islands, with the two things that could wear a helper word down
// taken away, one at a time and then together. `npm run evidence:endings`

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { Island } from '../src/sim/sim.js';
import { NEEDS, THINGS, DEEDS } from '../src/sim/grammar.js';
import { CONCEPTS } from '../src/sim/concepts.js';

const SEEDS = (process.argv[2] || 'quiet-heron-417,ember,windward-owl-7,b3,lark-9,far-otter-88').split(',');
const T = 1000, mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

function run({ seed, opt }) {
  const i = new Island(seed, opt), g = i.grammar;
  while (i.year < T && i.step());
  const live = i.villages.filter((v) => v.ended < 0), out = { ends: [], heard: [], odd: [0, 0], even: [0, 0], oddN: [], when: NEEDS.map(() => []), roots: new Set(), lost: 0, renewed: 0, replaced: 0 };
  for (const v of live) {
    const st = g.of[v.id];
    let n = 0;
    st.top.forEach((q, f) => { const x = g.markers[q[q.length - 2] || 0]; if (x) out.roots.add(f + ':' + x.c); if (x && x.bound >= 0) n++; });
    out.ends.push(n); out.oddN.push(st.odd.size); out.heard.push(st.heard[st.heard.length - 1]);
    for (let f = 0; f < NEEDS.length; f++) {
      const x = g.markers[st.top[f][st.top[f].length - 2] || 0];
      if (!x || x.bound < 0) continue;
      for (const c of NEEDS[f].cls === 'n' ? THINGS : DEEDS) {
        const l = v.top[c].length ? v.top[c][v.top[c].length - 2] : 0;
        if (!l) continue;
        const k = st.odd.has(l * NEEDS.length + f) ? out.odd : out.even;
        k[0] += CONCEPTS[c].freq; k[1]++;
      }
    }
  }
  for (const e of g.events) {
    const m = g.markers[e.m];
    if (e.type === 'lost') { out.lost++; const q = g.of[e.v].top[m.need]; for (let k = 0; k < q.length; k += 3) if (q[k] > e.y && q[k + 1] && q[k + 1] !== e.m) { out.renewed++; break; } }
    if (e.type === 'replaced') out.replaced++;
    if (e.type === 'ending') out.when[m.need].push(e.y);
  }
  out.roots = [...out.roots];
  return out;
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage({ id: job.id, out: run(job) }));
else {
  void workerData;
  const kinds = [['as it is', {}], ['helpers said with care', { wear: 0 }], ['no sound change', { soundChange: 0 }], ['neither', { wear: 0, soundChange: 0 }]];
  const jobs = kinds.flatMap(([name, opt], k) => SEEDS.map((seed) => ({ k, name, seed, opt }))).map((j, id) => ({ ...j, id })), done = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, os.availableParallelism()) }, () => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url));
    const give = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else { w.terminate(); ok(); } };
    w.on('message', ({ id, out }) => { done[id] = out; give(); });
    w.on('error', no);
    give();
  })));
  console.log(`${SEEDS.length} islands, ${T} years each, ${NEEDS.length} things an ending could be for\n`);
  kinds.forEach(([name], k) => {
    const r = jobs.filter((j) => j.k === k).map((j) => done[j.id]);
    console.log(name.padEnd(24), `endings per village ${mean(r.flatMap((x) => x.ends)).toFixed(1)}   (by island: ${r.map((x) => mean(x.ends).toFixed(1)).join(' ')})   understood ${(mean(r.flatMap((x) => x.heard)) * 100).toFixed(0)}%   irregular words per village ${mean(r.flatMap((x) => x.oddN)).toFixed(0)}`);
  });
  const r = jobs.filter((j) => j.k === 0).map((j) => done[j.id]), sum = (f) => r.reduce((a, x) => a + f(x), 0);
  console.log(`\nAs it is: endings worn to nothing ${sum((x) => x.lost)}, of those later replaced by a new helper ${sum((x) => x.renewed)}; endings pushed out by a fresher helper ${sum((x) => x.replaced)}`);
  console.log(`How often the idea comes up: words with an irregular form ${(sum((x) => x.odd[0]) / sum((x) => x.odd[1])).toFixed(1)}, regular ones ${(sum((x) => x.even[0]) / sum((x) => x.even[1])).toFixed(1)}`);
  console.log('Where endings came from:');
  NEEDS.forEach((n, f) => { const m = new Map(); for (const x of r) for (const z of x.roots) { const [a, c] = z.split(':').map(Number); if (a === f) m.set(c, (m.get(c) || 0) + 1); } const w = r.flatMap((x) => x.when[f]); console.log(`  ${n.gloss.padEnd(22)} became an ending ${String(w.length).padStart(3)} times   helper words, by number of islands: ${[...m].sort((a, b) => b[1] - a[1]).map(([c, k]) => `${CONCEPTS[c].id} ${k}`).join(', ')}`); });
}
