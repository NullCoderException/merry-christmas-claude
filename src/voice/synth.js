// A voice, built from nothing: a buzzing glottis, a hiss, and five resonances
// of a throat that keeps moving. It is a small formant synthesiser in the
// tradition of Dennis Klatt's, driven straight from phonemes, so every word on
// the island can be heard, including ones no one has said for six hundred years.

import { SEG, stressIndex } from '../sim/phonology.js';
import { Tract, SHAPE, TUBE_RATE } from './tract.js';
import { mouthFor, utter } from './mouth.js';

export const RATE = TUBE_RATE;
const FRAME = 220;               // samples between updates, about 5 ms

// F1 F2 F3 of an adult vocal tract, in Hz
export const VOWEL = {
  i: [285, 2250, 2980], y: [285, 1900, 2350], u: [310, 780, 2250], e: [400, 2060, 2650], ø: [400, 1580, 2250],
  o: [470, 840, 2400], ə: [500, 1430, 2450], ɛ: [570, 1800, 2550], ɔ: [600, 920, 2450], a: [760, 1280, 2500],
};
// Where a consonant drags the resonances: F1 F2 F3, and how far it yields to the vowel beside it
const LOCUS = {
  lab: [220, 850, 2150, .45], dent: [240, 1400, 2600, .4], alv: [240, 1750, 2700, .35], post: [250, 1950, 2600, .3],
  pal: [240, 2250, 3000, .15], vel: [240, 1500, 2150, .85], uvu: [380, 1050, 2350, .5], glot: [0, 0, 0, 1],
};
// Hiss: [centre, width, level], up to two bands
const HISS = {
  f: [[1500, 1800, .05], [7600, 4200, .16]], v: [[1500, 1800, .03], [7000, 4200, .07]], ɸ: [[1100, 1100, .12], [4500, 4500, .05]], β: [[1000, 900, .02]],
  θ: [[5600, 4200, .14], [8200, 2500, .12]], ð: [[5600, 4200, .035]], s: [[6200, 1600, .55], [8600, 2200, .5]], z: [[6200, 1600, .3], [8600, 2200, .26]],
  ʃ: [[2700, 700, .5], [4600, 1700, .4]], ʒ: [[2700, 700, .26], [4600, 1700, .2]], x: [[1500, 420, .46], [3400, 1500, .05]], ɣ: [[1400, 500, .07]],
  ɬ: [[3300, 1100, .36], [5600, 2200, .2]], ts: [[6200, 1600, .55], [8600, 2200, .5]], dz: [[6200, 1600, .28], [8600, 2200, .24]],
  tʃ: [[2700, 700, .52], [4600, 1700, .4]], dʒ: [[2700, 700, .3], [4600, 1700, .22]],
};
const BURST = { lab: [[900, 1600, .4]], alv: [[4300, 2400, .8]], vel: [[1700, 380, 1.9]], uvu: [[1150, 350, 1.7]] };
const NASAL = { m: [270, 1050, 2150], n: [270, 1450, 2550], ɲ: [270, 2050, 2800], ŋ: [270, 1250, 2300] };
const SONOR = { l: [350, 1250, 2750], r: [400, 1350, 2250], w: [300, 680, 2250], j: [270, 2250, 3000] };

const HISS_GAIN = 1.1;

// The buzz: what the vocal folds do in one cycle, after Liljencrants and Fant.
// r is how relaxed they are, from pressed (.5) to sighing (2.7). Each table holds
// one cycle of the flow's slope, which drives the throat, and of how open the folds are.
const CYCLE = 1024, RELAX = Array.from({ length: 12 }, (_, i) => .5 + i * .2);
let pulses = null;
function makePulse(rd) {
  const ra = (-1 + 4.8 * rd) / 100, rk = (22.4 + 11.8 * rd) / 100, rg = rk / (4 * (.11 * rd / (.5 + 1.2 * rk) - ra));
  const tp = 1 / (2 * rg), te = tp * (1 + rk), ta = Math.max(.004, Math.min(ra, (1 - te) * .9)), w = Math.PI / tp;
  let e = 1 / ta; for (let i = 0; i < 40; i++) e = (1 - Math.exp(-e * (1 - te))) / ta;
  const wave = (a) => {
    const y = new Float32Array(CYCLE + 1), k = -1 / (Math.exp(a * te) * Math.sin(w * te)); let sum = 0;
    for (let i = 0; i < CYCLE; i++) { const t = i / CYCLE; y[i] = t < te ? k * Math.exp(a * t) * Math.sin(w * t) : -(Math.exp(-e * (t - te)) - Math.exp(-e * (1 - te))) / (e * ta); sum += y[i]; }
    y[CYCLE] = y[0]; return [y, sum];
  };
  let lo = -20, hi = 60; // the air that comes out has to stop again: find the growth that makes the slope sum to nothing
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (wave(m)[1] > 0) lo = m; else hi = m; }
  const [slope] = wave((lo + hi) / 2), open = new Float32Array(CYCLE + 1); let f = 0, top = 0;
  for (let i = 0; i <= CYCLE; i++) { f += slope[i]; open[i] = Math.max(0, f); top = Math.max(top, f); }
  for (let i = 0; i <= CYCLE; i++) open[i] /= top || 1;
  return { slope, open };
}
// Drawn twice as fine than it is heard, then thinned out, so pulses can fall between samples.
const FINE = 2, SIEVE = (() => { const n = 24, h = Array.from({ length: n }, (_, i) => { const x = (i - (n - 1) / 2) / FINE * .9; return Math.sin(Math.PI * x) / (Math.PI * x) * (.5 - .5 * Math.cos(2 * Math.PI * (i + .5) / n)); }), t = h.reduce((a, b) => a + b); return h.map((x) => x / t); })();

export function makeVoice(person) {
  // Everyone on the island has a throat of their own, fixed by who they are.
  const id = person ? person.id : 7, h = (n) => { let x = Math.imul(id + 11, 2654435761 + n * 7919) >>> 0; x ^= x >>> 13; x = Math.imul(x, 1274126177) >>> 0; return (x >>> 8) / 16777216; };
  const age = person && person.age !== undefined ? person.age : 35;
  const low = h(1) < .5;
  let f0 = low ? 105 + 35 * h(2) : 180 + 50 * h(2), tract = low ? 1 + .05 * h(3) : 1.13 + .07 * h(3);
  if (age < 15) { const k = (15 - Math.max(3, age)) / 12; f0 += (285 - f0) * k; tract += (1.34 - tract) * k; }
  const old = Math.max(0, Math.min(1, (age - 55) / 25));
  return { f0, tract, rough: .004 + .012 * old + .004 * h(4), breath: .02 + .05 * old + .03 * h(5), pace: 1 + .22 * old + .1 * (h(6) - .5), shake: old * .025,
    relax: (low ? .5 : .62) + .3 * h(8) + .25 * old, upper: [1 + .05 * (h(9) - .5), 1 + .1 * (h(10) - .5), 1 + .1 * (h(11) - .5)], seed: (h(7) * 1e9) | 0 };
}

// phonemes -> a list of phones with durations in ms
export function plan(segs, stress, pace) {
  const st = stressIndex(segs, stress), out = [];
  const n = segs.length;
  for (let i = 0; i < n; i++) {
    const g = SEG[segs[i]], prev = i ? SEG[segs[i - 1]] : null, next = i + 1 < n ? SEG[segs[i + 1]] : null;
    let d;
    if (g.v) {
      d = g.long ? 225 : g.q === 'ə' ? 62 : 112;
      if (i === st) d *= 1.42; else d *= .84;
      if (i >= n - 2 && (!next || !next.v)) d *= 1.35;         // words slow down as they end
      if (prev && prev.v) d *= .8;
      if (next && !next.v && next.voiced) d *= 1.08;
      if (g.h === 0 && !g.long) d *= .9;
    } else {
      d = { stop: 88, affr: 125, fric: 105, nas: 78, lat: 72, rho: 34, glide: 68 }[g.manner];
      if (g.voiced && g.manner !== 'nas') d *= .82;
      if (g.voiced && g.manner === 'fric') d *= .95;
      if (prev && !prev.v) d *= .85;
      if (g.ipa === 'ʔ') d = 70;
      if (g.ipa === 'r' && (i === 0 || (prev && prev.id === g.id))) d = 85;
      if (!next) d *= 1.15;
    }
    out.push({ g, d: d * pace, i, stressed: i === st });
  }
  return out;
}

const ms = (f) => f * FRAME * 1000 / RATE;

// How the mouth moves. The tongue travels from vowel to vowel in one slow sweep, and
// consonants are pinches made on top of it: where along the pipe (0 is the throat, 1
// the lips), how wide a stretch, how many milliseconds to get there.
const PINCH = { lab: [.975, .045, 28], dent: [.93, .04, 34], alv: [.89, .045, 34], post: [.84, .06, 42], pal: [.74, .09, 55], vel: [.62, .09, 48], uvu: [.5, .09, 50] };
// The body of the tongue comes along when its tip or back is busy, which is most of how
// an ear tells d from b: which vowel it leans toward, and how far.
const LEAN = { dent: ['ɛ', .4], alv: ['ɛ', .65], post: ['e', .6], pal: ['i', .75], uvu: ['ɔ', .5] };
const GAP = { stop: 0, affr: 0, nas: 0, fric: .3, lat: .62, rho: .5 }; // how wide the pinch is left, in cm
const REST = SHAPE.ə;
function mouth(phones, frames, n) {
  const vowels = phones.filter((p) => p.g.v), glide = { j: 'i', w: 'u' };
  const hold = phones.filter((p) => p.g.v || glide[p.g.ipa]).map((p) => {
    const lax = !p.g.v ? 0 : p.stressed || p.g.long ? 0 : .1, c = SHAPE[p.g.v ? p.g.q : glide[p.g.ipa]];
    const near = vowels.filter((q) => q !== p && Math.abs(q.i - p.i) < 4);
    return { p, c: c.map((x, k) => { let y = x * (1 - lax) + REST[k] * lax; for (const q of near) y += (SHAPE[q.g.q][k] - x) * .05; return y; }) };
  });
  const aim = [], pinches = phones.filter((p) => !p.g.v && PINCH[p.g.place] && !glide[p.g.ipa]).map((p) => ({ p, at: p.g.manner === 'rho' ? [.89, .04, 14] : PINCH[p.g.place], gap: GAP[p.g.manner] ?? .4 }));
  for (let f = 0; f < frames; f++) { // through a consonant the tongue is already leaving for the next vowel
    const m = ms(f); let a = null, b = null;
    for (const h of hold) { if (h.p.t0 <= m) a = h; else if (!b) b = h; }
    if (!a || (b && m > a.p.t1 + (b.p.t0 - a.p.t1) * .4)) a = b || a;
    let c = a ? a.c : REST;
    const on = phones.find((p) => !p.g.v && m >= p.t0 - 22 && m < p.t1 + 22), lean = on && !glide[on.g.ipa] && LEAN[on.g.place];
    if (lean) c = c.map((x, k) => x + (SHAPE[lean[0]][k] - x) * lean[1]);
    aim.push(c);
  }
  const smooth = aim.map((_, f) => { const c = [0, 0, 0, 0, 0, 0]; let sum = 0; for (let i = -14; i <= 14; i++) { const g = Math.exp(-.5 * (i / 3.6) ** 2), q = aim[Math.max(0, Math.min(frames - 1, f + i))]; sum += g; for (let k = 0; k < 6; k++) c[k] += g * q[k]; } return c.map((x) => x / sum); });
  const cos = Array.from({ length: n }, (_, i) => [0, 1, 2, 3, 4, 5].map((k) => Math.cos(Math.PI * k * (i + .5) / n)));
  return (f, area) => {
    const m = ms(f), c = smooth[f];
    for (let i = 0; i < n; i++) { let y = 0; for (let k = 0; k < 6; k++) y += c[k] * cos[i][k]; area[i] = Math.exp(y); }
    for (const { p, at: [x, wide, ramp], gap } of pinches) {
      const k = Math.min(S((m - p.t0 + ramp) / ramp), S((p.t1 + ramp - m) / ramp)); if (k <= 0) continue;
      for (let i = 0; i < n; i++) {
        const z = ((i + .5) / n - x) / wide, g = k * (Math.abs(z) < .35 ? 1 : Math.exp(-.5 * (Math.abs(z) - .35) ** 2 * 1.6)); if (g < .003) continue;
        const d = Math.sqrt(area[i]), e = d * (1 - g) + Math.min(d, gap) * g; area[i] = Math.max(1e-4, e * e);
      }
    }
  };
}
const S = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// How a line of n words is said. Early words climb and pass it on, the one before the
// pause hangs in the air, and only the last comes down to rest. gap is the silence after.
export function phrasing(n) {
  const half = n > 3 ? (n >> 1) - 1 : -1;
  return Array.from({ length: n }, (_, i) => ({ end: i === n - 1 ? 'rest' : i === half ? 'hang' : 'on', level: 1.06 - .16 * i / n, slow: i === n - 1 ? 1.14 : i === half ? 1.12 : 1, gap: i === half ? .24 : i === n - 1 ? 0 : -.02 }));
}

export function settle(out) {
  const N = out.length;
  // Level by how loud it sounds, not by its sharpest hiss, so that voices match.
  const W = 882, loud = [];
  for (let i = 0; i + W <= N; i += W) { let e = 0; for (let j = i; j < i + W; j++) e += out[j] * out[j]; loud.push(Math.sqrt(e / W)); }
  loud.sort((a, b) => a - b);
  const top = loud[Math.floor(loud.length * .85)] || 0;
  // ...and round off whatever still sticks out, as a k or a t will.
  if (top > 0) for (let i = 0; i < N; i++) { const y = out[i] * .27 / top, a = Math.abs(y); out[i] = a < .5 ? y : Math.sign(y) * (.5 + .3 * Math.tanh((a - .5) / .3)); }
  return out;
}

// The melody of a word: pitch against time, as a multiple of the speaker's own.
function tune(phones, segs, voice, tone, lead, t) {
  const { end = 'rest', level = 1 } = tone || {};
  const sp = phones.find((p) => p.stressed) || phones[0], peak = (sp.t0 + sp.t1) / 2;
  // A few places the voice passes through, joined smoothly. No two words do it quite alike.
  const odd = segs.reduce((x, y) => Math.imul(x ^ y, 16777619) >>> 0, voice.seed >>> 0), o1 = (odd >>> 8 & 255) / 255 - .5, o2 = (odd >>> 16 & 255) / 255 - .5;
  const by = { rest: [.98 + .06 * o2, 1.25 + .14 * o1, .72], on: [.88 + .06 * o2, 1.12 + .16 * o1, 1.03 + .12 * o2], hang: [.9, .95 + .08 * o1, 1.27 + .1 * o2] }[end];
  const crest = peak + (end === 'on' ? 45 : 5) + 40 * o2, knots = [[lead - 10, by[0]], [Math.max(lead + 40, Math.min(t - 60, crest)), by[1]], [t - (end === 'hang' ? 40 : 15), by[2]]];
  return (m) => {
    let y = knots[2][1];
    if (m < knots[0][0]) y = knots[0][1]; else for (let i = 0; i < 2; i++) if (m >= knots[i][0] && m < knots[i + 1][0]) y = knots[i][1] + (knots[i + 1][1] - knots[i][1]) * S((m - knots[i][0]) / (knots[i + 1][0] - knots[i][0]));
    for (const p of phones) if (!p.g.v && p.g.manner !== 'glide' && p.g.manner !== 'nas' && p.g.manner !== 'lat') { const d = (m - (p.t0 + p.t1) / 2) / 45; y += (p.g.voiced ? -.045 : .025) * Math.exp(-d * d); }
    return y * level;
  };
}

export function synth(segs, { stress = 'penult', voice = makeVoice(null), tone = null } = {}) {
  const { slow = 1 } = tone || {};
  const phones = plan(segs, stress, voice.pace * slow), T = voice.tract;
  const lead = 25, tail = 90;
  const pieces = mouthFor(voice);
  if (pieces) return settle(utter(pieces, phones, voice, (end) => tune(phones, segs, voice, tone, lead, end), RATE, segs));
  let t = lead;
  for (const p of phones) { p.t0 = t; t += p.d; p.t1 = t; }
  const total = t + tail, frames = Math.ceil(total * RATE / 1000 / FRAME);

  // resonance targets
  const near = (i, dir) => { for (let j = i + dir; j >= 0 && j < phones.length; j += dir) if (phones[j].g.v) return VOWEL[phones[j].g.q]; return null; };
  for (let i = 0; i < phones.length; i++) {
    const p = phones[i], g = p.g;
    if (g.v) { p.F = VOWEL[g.q].slice(); continue; }
    const v = near(i, 1) && (i + 1 < phones.length && phones[i + 1].g.v || !near(i, -1)) ? near(i, 1) : near(i, -1) || VOWEL.ə;
    if (NASAL[g.ipa]) p.F = NASAL[g.ipa].map((x, k) => (k === 1 ? x * .75 + v[1] * .25 : x));
    else if (SONOR[g.ipa]) p.F = SONOR[g.ipa].map((x, k) => (k === 1 && g.ipa !== 'j' && g.ipa !== 'w' ? x * .75 + v[1] * .25 : x));
    else if (g.place === 'glot') p.F = v.slice();
    else {
      const [a, b, c, y] = LOCUS[g.place];
      p.F = [a, b * (1 - y) + v[1] * y, c * (1 - y * .5) + v[2] * y * .5];
      if (g.manner === 'fric' && g.voiced) p.F[0] = 300;
    }
  }

  const av = new Float32Array(frames), ah = new Float32Array(frames), nz = new Float32Array(frames), fz = new Float32Array(frames);
  const hiss = [0, 1].map(() => ({ f: new Float32Array(frames), b: new Float32Array(frames), a: new Float32Array(frames) }));

  for (let f = 0, k = 0; f < frames; f++) {
    const m = ms(f);
    while (k < phones.length - 1 && m >= phones[k].t1) k++;
    const p = phones[k], q = phones[k - 1], r = phones[k + 1];
    const into = m - p.t0, left = p.t1 - m, g = p.g;
    if (m < lead || m > t) { av[f] = 0; continue; }
    const edge = (rise_, fall) => Math.min(1, Math.max(0, (into + 3) / rise_), k === phones.length - 1 ? Math.max(0, left / fall) : 1);
    if (g.v) {
      const u = Math.max(0, Math.min(1, into / p.d)), final = k >= phones.length - 2 && !(r && r.g.v);
      // a syllable swells quickly and then lets go
      av[f] = edge(24, 95) * (p.stressed ? 1 : .8) * (1 - (final ? .5 : .2) * u * u) * (g.h === 0 ? 1.7 : g.h < 2 ? 1.25 : 1);
      if (q && !q.g.v && !q.g.voiced && q.g.manner === 'stop' && q.g.place !== 'glot') { // the puff after p, t, k
        const vot = q.g.place === 'vel' ? 34 : 18;
        if (into < vot) { ah[f] = .3; av[f] *= .12; }
      }
      if (q && q.g.ipa === 'h' && into < 25) ah[f] = .2 * (1 - into / 25);
      nz[f] = g.nasal ? Math.min(1, .3 + into / (p.d * .45)) : 0;
      if (r && r.g.manner === 'nas') nz[f] = Math.max(nz[f], S(1 - left / 40) * .55);
      if (q && q.g.manner === 'nas') nz[f] = Math.max(nz[f], S(1 - into / 30) * .5);
      if (r && r.g.ipa === 'ʔ' && left < 25) fz[f] = 1 - left / 25;
      if (q && q.g.ipa === 'ʔ' && into < 25) fz[f] = 1 - into / 25;
    } else if (g.manner === 'nas') { av[f] = .3 * edge(12, 50); nz[f] = 1; }
    else if (g.manner === 'lat' && g.ipa !== 'ɬ') av[f] = .5 * edge(14, 50);
    else if (g.manner === 'glide') av[f] = .62 * edge(18, 40);
    else if (g.manner === 'rho') {
      // one flap of the tongue, or a few of them
      const beats = p.d > 60 ? 3 : 1, phase = (into / p.d) * beats % 1;
      av[f] = .5 * edge(8, 30) * (1 - .8 * Math.sin(Math.PI * phase) ** 2);
    } else if (g.ipa === 'h') { ah[f] = .34 * Math.min(1, into / 20, left / 15 + .3); }
    else if (g.ipa === 'ʔ') { av[f] = into < 8 ? .2 : 0; }
    else {
      const stop = g.manner === 'stop', affr = g.manner === 'affr';
      const closed = stop ? p.d - 11 : affr ? p.d * .42 : 0;
      if (g.voiced) av[f] = (stop || affr) && into < closed ? .13 : stop ? .2 : ['ð', 'β', 'ɣ', 'v'].includes(g.ipa) ? .42 : .3;
      if (g.voiced && !r) av[f] *= Math.max(0, left / p.d);
      const same = r && r.g.id === g.id; // the first half of a doubled stop is not released
      if ((stop && into >= closed && !same) || affr && into >= closed || g.manner === 'fric') {
        const bands = stop ? BURST[g.place] || BURST.alv : HISS[g.ipa];
        const shape = stop ? .6 * (g.voiced ? .55 : 1) * (r ? 1 : .6) : Math.min(1, (into - closed) / (affr ? 8 : 28), left / 22 + .15);
        bands.forEach(([c, b, a], j) => {
          hiss[j].f[f] = g.place === 'vel' ? Math.max(1100, p.F[1] * (stop ? 1.05 : .82)) * T : c * (1 + (T - 1) * .5);
          hiss[j].b[f] = b; hiss[j].a[f] = a * Math.max(0, shape);
        });
      }
    }
  }
  // Voicing dies away and swells more slowly than frames flick by.
  for (let f = 1; f < frames; f++) av[f] = av[f] > av[f - 1] ? Math.min(av[f], av[f - 1] + .26) : Math.max(av[f], av[f - 1] - .2);

  const pitch = tune(phones, segs, voice, tone, lead, t);

  // --- the instrument itself ---
  const N = frames * FRAME, out = new Float32Array(N);
  let rs = (voice.seed ^ segs.reduce((a, s) => Math.imul(a, 31) + s | 0, 7)) | 0 || 1;
  const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 2147483648 - 1; };
  // A band of noise: unit gain at the centre, nothing at the bottom.
  const band = () => ({ g: 0, b: 0, c: 0, y1: 0, y2: 0, x1: 0, x2: 0 });
  const tuneBand = (r, f, bw) => { const q = Math.exp(-Math.PI * bw / RATE); r.c = -q * q; r.b = 2 * q * Math.cos(2 * Math.PI * Math.min(f, RATE * .47) / RATE); r.g = (1 - q * q) / 2; };
  const runBand = (r, x) => { const y = r.g * (x - r.x2) + r.b * r.y1 + r.c * r.y2; r.x2 = r.x1; r.x1 = x; r.y2 = r.y1; r.y1 = y; return y; };
  const h1 = band(), h2 = band();
  let phase = 0, shim = 1, wob = 0, pv = 0, pa = 0, ph1 = 0, ph2 = 0, w1 = 0;
  const hp1 = { x: 0, y: 0 }, U = voice.upper || [1, 1, 1], sieve = new Float32Array(SIEVE.length);
  let flutter = 0, drift = 0, at = 0, f0 = voice.f0 * pitch(0), relax = voice.relax || 1.2, gate = 0;
  pulses = pulses || RELAX.map(makePulse);
  const tube = new Tract(T), area = new Float64Array(tube.n), shape = mouth(phones, frames, tube.n);
  shape(0, area); tube.reshape(area, 0); tube.reshape(area, 0);
  let wall = 0, wall2 = 0, soft = 0; const SOFTEN = 1 - Math.exp(-2 * Math.PI * 2600 / RATE);
  for (let f = 0; f < frames; f++) {
    const m = ms(f), n = nz[f];
    shape(f, area); tube.reshape(area, .7 * n ** 3);
    if (hiss[0].a[f]) tuneBand(h1, hiss[0].f[f], hiss[0].b[f]);
    if (hiss[1].a[f]) tuneBand(h2, hiss[1].f[f], hiss[1].b[f]);
    flutter = flutter * .8 + rnd() * .2;
    drift = drift * .985 + rnd() * .0035; // nobody holds a note perfectly still
    const next = voice.f0 * pitch(m) * (1 + drift + voice.shake * Math.sin(m * .034) + flutter * .008) * (1 - .4 * fz[f]);
    const V = av[f] * (1 - .55 * fz[f]), A = ah[f], a1 = hiss[0].a[f], a2 = hiss[1].a[f];
    // Folds are looser when speech is quiet, and as it starts and stops.
    const loose = Math.max(.5, Math.min(2.69, (voice.relax || 1.2) + (V > .01 ? .35 * (1 - Math.min(1, V)) : .8) - .3 * fz[f]));
    const v0 = pv, f00 = f0, r0 = relax;
    for (let i = 0; i < FRAME; i++) {
      const u = i / FRAME, vv = v0 + (V - v0) * u, aa = pa + (A - pa) * u, h1a = ph1 + (a1 - ph1) * Math.min(1, u * 2), h2a = ph2 + (a2 - ph2) * Math.min(1, u * 2);
      f0 = f00 + (next - f00) * u; relax = r0 + (loose - r0) * u;
      const ri = Math.min(RELAX.length - 1.001, Math.max(0, (relax - .5) / .2)), t0 = pulses[ri | 0], t1 = pulses[(ri | 0) + 1], rf = ri % 1;
      for (let k = 0; k < FINE; k++) {
        phase += f0 * (1 + wob) / (RATE * FINE);
        if (phase >= 1) { phase -= 1; wob = wob * .5 + rnd() * voice.rough; shim = 1 + rnd() * voice.rough * 4; }
        const x = phase * CYCLE | 0; sieve[at] = (t0.slope[x] + (t1.slope[x] - t0.slope[x]) * rf) * shim; at = (at + 1) % sieve.length;
        gate = t0.open[x];
      }
      let gl = 0; for (let k = 0; k < sieve.length; k++) gl += sieve[(at + k) % sieve.length] * SIEVE[k];
      const w = rnd(); w1 += (w - w1) * .3; const airy = w1;
      // breath rides on the open part of each cycle, which is what fuses it with the voice
      const push = gl * vv + aa * .3 * w + airy * vv * voice.breath * (.12 + 1.1 * gate) * (.6 + .5 * relax);
      soft += (tube.step(push, vv > .02 ? gate : .8, u) - soft) * SOFTEN; let s = soft * 5.5; // flesh takes the edge off
      // with the mouth shut, a voice is still heard faintly through the cheeks
      wall += (gl * vv - wall) * .035; wall2 += (wall - wall2) * .035; s += wall2 * 5;
      const buzz = vv > 0 && h1a > 0 ? .5 + .7 * gate : 1;
      if (h1a > 1e-4 || h1.y1 > 1e-5 || h1.y1 < -1e-5) s += runBand(h1, w * 3) * h1a * buzz * HISS_GAIN;
      if (h2a > 1e-4 || h2.y1 > 1e-5 || h2.y1 < -1e-5) s += runBand(h2, w * 3) * h2a * buzz * HISS_GAIN;
      // take out the rumble
      const y = s - hp1.x + .9925 * hp1.y; hp1.x = s; hp1.y = y;
      out[f * FRAME + i] = y;
    }
    pv = V; pa = A; ph1 = a1; ph2 = a2;
  }
  return settle(out);
}

export function wav(samples, rate = RATE) {
  const b = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); b.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); str(36, 'data'); b.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Uint8Array(b.buffer);
}
