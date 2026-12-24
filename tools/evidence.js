// Do languages really emerge here, or does it only look that way?
//
// Grows a handful of islands, some with an ingredient removed, and asks
// questions whose answers could come out badly. `npm run evidence`

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { Island } from '../src/sim/sim.js';
import { History, alignSegs } from '../src/history.js';
import { N, CONCEPTS } from '../src/sim/concepts.js';

const SEEDS = (process.argv[2] || 'quiet-heron-417,ember,windward-owl-7,b3,lark-9,far-otter-88').split(',');
const T = 1000;
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

function splitYear(i, a, b) { // when did the ancestors of a and b last share a fire?
  const up = (v) => { const p = []; for (let x = v; x; x = x.parent >= 0 ? i.villages[x.parent] : null) p.push(x); return p; };
  const A = up(a), B = up(b), m = A.find((x) => B.includes(x)), k = A.indexOf(m), l = B.indexOf(m);
  return Math.min(k ? A[k - 1].founded : 1e9, l ? B[l - 1].founded : 1e9);
}
function ranks(a) { const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = []; for (let i = 0; i < o.length;) { let j = i; while (j < o.length && o[j][0] === o[i][0]) j++; for (let k = i; k < j; k++) r[o[k][1]] = (i + j - 1) / 2; i = j; } return r; }
function spearman(a, b) { const x = ranks(a), y = ranks(b), mx = mean(x), my = mean(y); let p = 0, q = 0, r = 0; x.forEach((v, i) => { p += (v - mx) * (y[i] - my); q += (v - mx) ** 2; r += (y[i] - my) ** 2; }); return p / Math.sqrt(q * r); }

// Knowing how village a says a word, guess each sound of village b's version from
// all the OTHER words the two share. Shuffled: the same, with b's words dealt out at random.
function regularity(h, a, b, shuffle) {
  const rows = [];
  for (let c = 0; c < N; c++) { const x = h.usual(a, c, T), y = h.usual(b, c, T); if (x && y && h.root(x) === h.root(y)) rows.push([h.segs(x, T), h.segs(y, T)]); }
  if (rows.length < 40) return null;
  const right = shuffle ? rows.map((_, k) => rows[(k + 17) % rows.length][1]) : rows.map((r) => r[1]);
  const pairs = rows.map((r, k) => alignSegs(r[0], right[k])), count = new Map();
  const put = (p, q, d) => { if (!count.has(p)) count.set(p, new Map()); const m = count.get(p); m.set(q, (m.get(q) || 0) + d); };
  pairs.forEach((w) => w.forEach(([p, q]) => put(p, q, 1)));
  let ok = 0, n = 0;
  for (const w of pairs) {
    w.forEach(([p, q]) => put(p, q, -1));
    for (const [p, q] of w) { if (p < 0) continue; let best = null, k = 0; for (const [s, m] of count.get(p)) if (m > k) { k = m; best = s; } n++; if (best === q) ok++; }
    w.forEach(([p, q]) => put(p, q, 1));
  }
  return ok / n;
}

function run({ seed, opt, years }) {
  const i = new Island(seed, opt), early = {};
  while (i.year < years && i.step()) if ([1, 5, 20, 50].includes(i.year)) early[i.year] = i.villages[0].heard[i.year - 1];
  const out = { early };
  if (years < T) return out;
  const h = new History(i), live = h.villages(T), D = [], ages = [], roads = [], reg = [], shuf = [];
  const walk = i.world.costs().cost, d = (a, b) => h.apart(a, b, T);
  for (let x = 0; x < live.length; x++) for (let y = 0; y < x; y++) {
    D.push(d(live[x], live[y])); ages.push(T - splitYear(i, live[x], live[y])); roads.push(walk[live[x].site][live[y].site]);
    if ((x + y) % 4 === 0) { const r = regularity(h, live[x], live[y], false); if (r !== null) { reg.push(r); shuf.push(regularity(h, live[x], live[y], true)); } }
  }
  const cog = (a, b) => { let s = 0, n = 0; for (let c = 0; c < N; c++) { const x = h.usual(a, c, T), y = h.usual(b, c, T); if (x && y) { n++; if (h.root(x) === h.root(y)) s++; } } return 1 - s / n; };
  const C = []; for (let x = 0; x < live.length; x++) for (let y = 0; y < x; y++) C.push(cog(live[x], live[y]));
  let good = 0, all = 0, goodC = 0;
  for (const a of live) for (const b of live) for (const c of live) {
    if (!(a.id < b.id && b.id < c.id)) continue;
    const s = [splitYear(i, a, b), splitYear(i, a, c), splitYear(i, b, c)], m = Math.max(...s);
    if (s.filter((x) => x === m).length > 1) continue;
    const e = [d(a, b), d(a, c), d(b, c)];
    const f = [cog(a, b), cog(a, c), cog(b, c)];
    if (f.indexOf(Math.min(...f)) === s.indexOf(m)) goodC++;
    all++; if (e.indexOf(Math.min(...e)) === s.indexOf(m)) good++;
  }
  Object.assign(out, {
    villages: live.length, languages: h.languages(T).length, apart: mean(D), byAge: spearman(D, ages), byRoad: spearman(D, roads), triples: good / all, triplesC: goodC / all, kinAge: spearman(C, ages), kinRoad: spearman(C, roads), shared: 1 - mean(C), regular: mean(reg), shuffled: mean(shuf),
    understood: mean(live.map((v) => h.understanding(v, T))), concepts: CONCEPTS.length,
    stamp: hash(i),
  });
  return out;
}
function hash(i) { let x = 7; for (const f of i.forms.list) for (const s of f) x = Math.imul(x, 31) + s | 0; for (const e of i.events) x = Math.imul(x, 33) ^ e.y; return (x >>> 0).toString(16); }

if (!isMainThread) {
  parentPort.on('message', (job) => parentPort.postMessage({ job, out: run(job) }));
} else {
  void workerData;
  const jobs = [];
  for (const seed of SEEDS) {
    jobs.push({ name: 'as it is', seed, opt: {}, years: T }, { name: 'no visiting', seed, opt: { contact: 0 }, years: T }, { name: 'no sound change', seed, opt: { soundChange: 0 }, years: T }, { name: 'nobody learns', seed, opt: { learning: 0 }, years: 50 });
  }
  jobs.push({ name: 'again', seed: SEEDS[0], opt: {}, years: T });
  const total = jobs.length, res = [], queue = jobs.slice();
  await new Promise((done) => {
    for (let k = 0; k < Math.min(os.cpus().length, total); k++) {
      const w = new Worker(new URL(import.meta.url));
      const next = () => { const j = queue.shift(); if (j) w.postMessage(j); else w.terminate(); };
      w.on('message', (m) => { res.push(m); if (res.length === total) done(); next(); });
      w.on('error', (e) => { throw e; });
      next();
    }
  });
  const of = (name, f) => mean(res.filter((r) => r.job.name === name).map((r) => f(r.out)));
  const pc = (x) => Math.round(x * 100) + '%';
  const base = 'as it is';
  console.log(`${SEEDS.length} islands, ${T} years each\n`);
  console.log('1. Do they come to understand each other? (understood first time, first village)');
  for (const n of [base, 'nobody learns']) console.log('  ', n.padEnd(16), [1, 5, 20, 50].map((y) => `year ${y}: ${pc(of(n, (o) => o.early[y]))}`).join('   '));
  console.log('\n2. Do villages drift apart? (0 = same everyday words, 1 = nothing alike)');
  for (const n of [base, 'no visiting', 'no sound change']) console.log('  ', n.padEnd(16), `apart ${of(n, (o) => o.apart).toFixed(2)}   languages ${of(n, (o) => o.languages).toFixed(1)} among ${of(n, (o) => o.villages).toFixed(1)} villages`);
  console.log('\n3. What does the distance follow? (rank correlation)');
  for (const n of [base, 'no visiting']) console.log('  ', n.padEnd(16), `how words sound: years since parting ${of(n, (o) => o.byAge).toFixed(2)}, length of the road ${of(n, (o) => o.byRoad).toFixed(2)}   which words they use: ${of(n, (o) => o.kinAge).toFixed(2)}, ${of(n, (o) => o.kinRoad).toFixed(2)}   (${pc(of(n, (o) => o.shared))} of words shared)`);
  console.log('\n4. Is the sound change regular? (guessing a sister word sound by sound; 100% impossible)');
  console.log('  ', base.padEnd(16), `${pc(of(base, (o) => o.regular))} right, against ${pc(of(base, (o) => o.shuffled))} when the words are shuffled`);
  console.log('\n5. Can the family tree be recovered from the words alone? (which two of three villages are closest kin; luck is 33%)');
  for (const n of [base, 'no visiting']) console.log('  ', n.padEnd(16), `by ear ${pc(of(n, (o) => o.triples))}   by counting shared roots ${pc(of(n, (o) => o.triplesC))}`);
  const a = res.find((r) => r.job.name === 'again').out.stamp, b = res.find((r) => r.job.name === base && r.job.seed === SEEDS[0]).out.stamp;
  console.log(`\n6. Same name, same island? ${a === b ? 'Yes' : 'NO'} (${a}, ${b})`);
  process.exit(0);
}
