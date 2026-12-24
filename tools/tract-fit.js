// Finds a tube shape for each vowel: start from a plain pipe and bend it, a little
// at a time, until it rings in the right places. Prints the table used in
// src/voice/tract.js. `node tools/tract-fit.js`, or
// `node tools/tract-fit.js ia` for some of them.

import { Tract, areaAt, TUBE_RATE } from '../src/voice/tract.js';
import { VOWEL } from '../src/voice/synth.js';

const N = 2205, STEP = 10; // a twentieth of a second, looked at every 10 Hz
export function rings(c) {
  const t = new Tract(1), a = Float64Array.from({ length: t.n }, (_, i) => areaAt(c, (i + .5) / t.n));
  t.reshape(a, 0); t.reshape(a, 0);
  const y = new Float64Array(N); for (let i = 0; i < N; i++) y[i] = t.step(i ? 0 : 1, 0, 1);
  const mag = [], peaks = [];
  for (let f = 150; f < 4600; f += STEP) { const w = 2 * Math.cos(2 * Math.PI * f / TUBE_RATE); let p = 0, q = 0; for (let i = 0; i < N; i++) { const z = y[i] + w * p - q; q = p; p = z; } mag.push(Math.sqrt(p * p + q * q - w * p * q)); }
  for (let i = 1; i < mag.length - 1; i++) if (mag[i] > mag[i - 1] && mag[i] >= mag[i + 1]) { const [a1, b1, c1] = [mag[i - 1], mag[i], mag[i + 1]].map(Math.log); peaks.push(150 + STEP * (i + .5 * (a1 - c1) / (a1 - 2 * b1 + c1))); }
  const clear = []; // ripples close together are one resonance
  for (const f of peaks) if (!clear.length || f - clear[clear.length - 1] > 220) clear.push(f);
  return clear;
}
if (process.argv[1].endsWith('tract-fit.js')) {
  let s = 5; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647 - .5;
  for (const [v, F] of Object.entries(VOWEL)) {
    if (process.argv[2] && !process.argv[2].includes(v)) continue;
    const want = [...F, Math.max(3500, F[2] + 500)], cost = (c) => {
      const p = rings(c); let e = 0; for (let j = 0; j < 4; j++) e += (p[j] ? Math.log(p[j] / want[j]) ** 2 : 4) * [6, 6, 3, .3][j];
      for (let k = 1; k < 6; k++) e += .0006 * c[k] ** 2 * k; // no wilder a shape than it needs
      return e;
    };
    // three beginnings: a plain pipe, narrow at the front, narrow at the back
    const start = [[1.1, 0, 0, 0, 0, 0], [1.1, 1.3, -.4, -.8, 0, 0], [1.1, -1, 0, .3, 0, 0]].map((c) => { let b = c, x = cost(c); for (let k = 0; k < 160; k++) { const d = b.map((z, j) => (j ? z + rnd() * 1.6 : z)), y = cost(d); if (y < x) { x = y; b = d; } } return [x, b]; }).sort((a, b) => a[0] - b[0])[0];
    let [e, best] = start;
    for (let round = 0, size = .6; round < 700; round++, size = Math.max(.02, size * .994)) { const c = best.map((x, k) => (k ? x + rnd() * size * 2 : x)), y = cost(c); if (y < e) { e = y; best = c; } }
    console.log(`  ${v}: [${best.map((x) => +x.toFixed(2)).join(', ')}], // rings at ${rings(best).slice(0, 4).map(Math.round).join(', ')}; wanted ${F.join(', ')}`);
  }
}
