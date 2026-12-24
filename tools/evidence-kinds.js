// Do surroundings decide how many words a village has for a thing?
//
// The same islands, with what is different about each place taken away: first
// which sorts are to be met with there, then how much the thing is talked of,
// then both. `npm run evidence:kinds`

import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import os from 'node:os';
import { Island } from '../src/sim/sim.js';
import { IDEAS } from '../src/sim/kinds.js';

const SEEDS = (process.argv[2] || 'quiet-heron-417,ember,windward-owl-7,b3,lark-9,far-otter-88').split(',');
const T = 800, mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const WHERE = { fish: 'sea', wave: 'sea', tree: 'forest', snow: 'mountain', goat: 'mountain', reed: 'marsh' };

function run({ seed, opt }) {
  const i = new Island(seed, { ...opt, grammar: 0 }), out = [];
  while (i.year < T && i.step());
  for (const v of i.villages) if (v.ended < 0) for (const I of IDEAS) {
    const w = i.kinds.state(v).top[I.k].map((t) => t[t.length - 2] || 0).filter(Boolean);
    out.push({ idea: I.id, env: i.world.sites[v.site].env[WHERE[I.id]], words: new Set(w).size, sorts: w.length });
  }
  return out;
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage({ id: job.id, out: run(job) }));
else {
  const ways = [['as it is', {}], ['every sort everywhere', { sameSorts: 1 }], ['talked of equally', { sameTalk: 1 }], ['both the same', { sameSorts: 1, sameTalk: 1 }]];
  const jobs = ways.flatMap(([, opt], k) => SEEDS.map((seed) => ({ k, seed, opt }))).map((j, id) => ({ ...j, id })), done = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, os.availableParallelism()) }, () => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url));
    const give = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else { w.terminate(); ok(); } };
    w.on('message', ({ id, out }) => { done[id] = out; give(); });
    w.on('error', no);
    give();
  })));
  console.log(`${SEEDS.length} islands in the year ${T}. Words for kinds of a thing, in villages with much of its country about (over .5) and little (under .2)\n`);
  ways.forEach(([name], k) => {
    const rows = jobs.filter((j) => j.k === k).flatMap((j) => done[j.id]);
    console.log(name);
    for (const I of IDEAS) {
      const r = rows.filter((x) => x.idea === I.id), a = r.filter((x) => x.env > .5), b = r.filter((x) => x.env < .2), named = r.filter((x) => x.words);
      console.log(`  ${I.id.padEnd(5)} much ${WHERE[I.id].padEnd(8)} ${mean(a.map((x) => x.words)).toFixed(1)} (${a.length} villages)   little ${mean(b.map((x) => x.words)).toFixed(1)} (${b.length})   sorts to a word ${named.length ? (mean(named.map((x) => x.sorts)) / mean(named.map((x) => x.words))).toFixed(2) : '-'}`);
    }
  });
}
