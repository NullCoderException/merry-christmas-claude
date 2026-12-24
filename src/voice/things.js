// Sounds that aren't voices: a fire, a flute, a hand drum. Each is worked out
// sample by sample and handed back as plain numbers, so it can be heard, or
// measured, without a page.
const TAU = Math.PI * 2;

// A band of noise that can be moved while it runs.
const band = () => { let lo = 0, bp = 0; return (x, hz, q, R) => { const f = 2 * Math.sin(Math.PI * Math.min(hz, R / 7) / R); lo += f * bp; bp += f * (x - lo - bp / q); return bp / q; }; };
// A slow wander between 0 and 1, about `hz` turns a second.
const wander = (hz, R, rand) => { let a = rand(), b = rand(), t = 0; return () => { t += hz / R; if (t >= 1) { t -= 1; a = b; b = rand(); } return a + (b - a) * t * t * (3 - 2 * t); }; };
// A fire is nearly all crackle: dozens of ticks a second, most of them tiny and a
// few loud, coming in flurries, over a breath of flame that is hardly there. (With
// more flame it sounds like wind in a microphone; with fewer ticks, like typing.)
// Two sides, and no seam where it loops.
export function fire(R, secs = 17, rand = Math.random) {
  const n = Math.round(R * secs), x = Math.round(R * .4), l = new Float32Array(n), r = new Float32Array(n), flame = new Float32Array(n + x);
  const slow = wander(.6, R, rand), quick = wander(11, R, rand), gust = wander(2.2, R, rand), flick = wander(14, R, rand), k1 = 1 - Math.exp(-1330 / R), k2 = 1 - Math.exp(-180 / R);
  let a = 0, b = 0, c = 0, h = 0, g = 0;
  for (let i = 0; i < n + x; i++) {
    const w = rand() * 2 - 1, s = slow(), f = quick();
    a += (w - a) * k1; b += (a - b) * k1; c += (b - c) * k2; h += (w - h) * .5; g += (h - g) * .18;
    flame[i] = (b - c) * (.2 + .8 * s) * (.2 + .8 * f * f) * .04 + (h - g) * (gust() * (.5 + .5 * flick())) ** 4 * .012;
  }
  for (let i = 0; i < n; i++) l[i] = r[i] = i < x ? flame[i] * Math.sqrt(i / x) + flame[n + i] * Math.sqrt(1 - i / x) : flame[i];
  const busy = wander(1.1, R / 32, rand);
  for (let i = 0; i < n; i += 32) {
    if (rand() > 38 * (.25 + 2.2 * busy() ** 3) * 32 / R) continue;
    const u = rand(), v = .14 * (.04 + .12 * rand() + .9 * u ** 10), dec = R * (.0001 + .0013 * rand() ** 2 + (u > .94 ? .003 * rand() : 0)), soft = .3 + .7 * rand(), low = .01 + .09 * rand(), side = .3 + .4 * rand();
    let p = 0, q = 0;
    for (let k = 0; k < dec * 7; k++) {
      const w = (k < 2 ? (rand() < .5 ? -1.6 : 1.6) : rand() * 2 - 1) * Math.exp(-k / dec), at = (i + k) % n; p += (w - p) * soft; q += (p - q) * low;
      l[at] += (p - q) * v * (1 - side) * 1.4; r[at] += (p - q) * v * side * 1.4;
    }
  }
  return [l, r];
}

// A skin over a hollow log, played with the fingers: a low open stroke, and a
// lighter one near the edge, where the higher shapes of the skin ring.
const SKIN = [1, 1.59, 2.14, 2.3, 2.65, 2.92, 3.5];
export function drum(R, rand = Math.random) {
  const beats = [[0, 1, 0], [.44, .42, 1], [.67, .6, 1], [1.1, .9, 0], [1.33, .3, 1], [1.55, .5, 1], [1.78, .55, 1], [2.22, .95, 0], [2.66, .38, 1], [2.9, .28, 1], [3.32, .7, 0]], a = new Float32Array(Math.round(R * 4.3));
  for (const [t, v0, edge] of beats) {
    const at = Math.round(R * Math.max(0, t + (rand() - .5) * .022)), v = v0 * (.88 + .24 * rand()), f0 = 124 * (1 + (rand() - .5) * .012), hand = band(), wood = band();
    const parts = SKIN.map((m, k) => ({ f: f0 * m * (1 + (rand() - .5) * .01), a: (edge ? [.34, .8, .75, .5, .5, .36, .24] : [1, .5, .3, .16, .13, .08, .05])[k] * (.75 + .5 * rand()), d: (edge ? [.13, .12, .1, .08, .07, .055, .045] : [.24, .15, .1, .08, .065, .05, .04])[k], p: 0 }));
    const n = Math.min(a.length - at, Math.round(R * 1));
    for (let i = 0; i < n; i++) {
      const s = i / R, bend = 1 + .07 * v * Math.exp(-s / .028), up = Math.min(1, s / (edge ? .0015 : .003)), w = rand() * 2 - 1; let y = 0;
      for (const q of parts) { q.p += TAU * q.f * bend / R; y += Math.sin(q.p) * q.a * Math.exp(-s / q.d); }
      y += hand(w, edge ? 1500 : 800, .8, R) * (edge ? 1.1 : .8) * Math.exp(-s / .009) + wood(w, 390, 7, R) * 2 * Math.exp(-s / .05);
      a[at + i] += y * up * v * .17;
    }
  }
  return a;
}

// A wooden flute. The breath comes first and the note settles into it; loud is
// brighter than soft; nobody holds a note perfectly still.
export function flute(R, rand = Math.random) {
  // semitones above A, length, how hard it is blown, and whether it is tongued
  const notes = [[0, .62, .7, 1], [3, .34, .8, 0], [5, .95, 1, 0], [7, .3, .9, 1], [5, .28, .8, 0], [3, .62, .75, 0], [null, .34], [3, .3, .65, 1], [0, .36, .7, 0], [-2, .3, .6, 0], [0, 1.5, .75, 0]];
  let t = .05; const plan = []; for (const [st, len, v, tongue] of notes) { const l = len * (.95 + .1 * rand()); if (st !== null) plan.push({ t, l, f: 440 * 2 ** ((st + (rand() - .5) * .14) / 12), v, tongue }); t += l; }
  const n = Math.round(R * (t + .5)), a = new Float32Array(n), air = band(), tube = band(), drift = wander(3, R, rand), rough = wander(28, R, rand), sway = wander(1.1, R, rand);
  let ph = 0, vp = 0, f = plan[0].f, amp = 0, puff = 0, k = 0;
  for (let i = 0; i < n; i++) {
    const s = i / R; while (k + 1 < plan.length && s >= plan[k + 1].t) { k++; }
    const q = plan[k], u = s - q.t, last = k + 1 === plan.length || plan[k + 1].t - q.t - q.l > .1, open = u >= 0 && u < q.l - (last ? .12 : 0);
    const want = open && !(q.tongue && u < .022) ? q.v * (.8 + .2 * Math.min(1, u / .25)) * (.86 + .2 * drift()) : 0;
    amp += (want - amp) * (1 - Math.exp(-1 / (R * (open ? (q.tongue && u < .022 ? .007 : q.tongue ? .04 : .028) : .09))));
    puff = q.tongue && u >= 0 && u < .09 ? Math.exp(-u / .03) * q.v : puff * .999;
    f += (q.f - f) * (1 - Math.exp(-1 / (R * .014)));
    vp += TAU * (4.3 + 1.2 * sway()) / R; const deep = Math.min(1, Math.max(0, u - .28) / .5), vib = Math.sin(vp) * deep;
    ph += TAU * f * (1 + .0045 * vib - .012 * (1 - Math.min(1, amp / (q.v * .8))) + .0022 * (rough() - .5)) / R;
    const loud = amp * (1 + .13 * vib), w = rand() * 2 - 1;
    const tone = Math.sin(ph) + .2 * loud * Math.sin(2 * ph + .6) + .13 * loud * loud * Math.sin(3 * ph + 1.1) + .035 * loud * loud * Math.sin(4 * ph) + .015 * loud ** 3 * Math.sin(5 * ph);
    a[i] = .15 * loud * tone + tube(w, f, 9, R) * loud * .075 + air(w, 1900 + 700 * amp, .7, R) * (.016 * amp + .05 * puff);
  }
  return a;
}
