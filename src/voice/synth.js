// A voice, built from nothing: a buzzing glottis, a hiss, and five resonances
// of a throat that keeps moving. It is a small formant synthesiser in the
// tradition of Dennis Klatt's, driven straight from phonemes, so every word on
// the island can be heard, including ones no one has said for six hundred years.

import { SEG, stressIndex } from '../sim/phonology.js';

export const RATE = 22050;
const FRAME = 110;               // samples between updates, about 5 ms

// F1 F2 F3 of an adult vocal tract, in Hz
const VOWEL = {
  i: [285, 2250, 2980], y: [285, 1900, 2350], u: [310, 780, 2250], e: [400, 2060, 2650], ø: [400, 1580, 2250],
  o: [430, 800, 2400], ə: [500, 1430, 2450], ɛ: [570, 1800, 2550], ɔ: [600, 920, 2450], a: [760, 1280, 2500],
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
  ʃ: [[2700, 700, .5], [4600, 1700, .4]], ʒ: [[2700, 700, .26], [4600, 1700, .2]], x: [[1500, 500, .42], [3400, 1500, .1]], ɣ: [[1400, 500, .07]],
  ɬ: [[3300, 1100, .36], [5600, 2200, .2]], ts: [[6200, 1600, .55], [8600, 2200, .5]], dz: [[6200, 1600, .28], [8600, 2200, .24]],
  tʃ: [[2700, 700, .52], [4600, 1700, .4]], dʒ: [[2700, 700, .3], [4600, 1700, .22]],
};
const BURST = { lab: [[900, 1600, .4]], alv: [[4300, 2400, .8]], vel: [[1700, 380, 1.9]], uvu: [[1150, 350, 1.7]] };
const NASAL = { m: [270, 1050, 2150], n: [270, 1450, 2550], ɲ: [270, 2050, 2800], ŋ: [270, 1250, 2300] };
const SONOR = { l: [350, 1250, 2750], r: [400, 1350, 2250], w: [300, 680, 2250], j: [270, 2250, 3000] };

const HISS_GAIN = .8;

export function makeVoice(person) {
  // Everyone on the island has a throat of their own, fixed by who they are.
  const id = person ? person.id : 7, h = (n) => { let x = Math.imul(id + 11, 2654435761 + n * 7919) >>> 0; x ^= x >>> 13; x = Math.imul(x, 1274126177) >>> 0; return (x >>> 8) / 16777216; };
  const age = person && person.age !== undefined ? person.age : 35;
  const low = h(1) < .5;
  let f0 = low ? 105 + 35 * h(2) : 180 + 50 * h(2), tract = low ? 1 + .05 * h(3) : 1.13 + .07 * h(3);
  if (age < 15) { const k = (15 - Math.max(3, age)) / 12; f0 += (285 - f0) * k; tract += (1.34 - tract) * k; }
  const old = Math.max(0, Math.min(1, (age - 55) / 25));
  return { f0, tract, rough: .008 + .03 * old + .008 * h(4), breath: .02 + .05 * old + .03 * h(5), pace: 1 + .22 * old + .1 * (h(6) - .5), shake: old * .025,
    soft: .44 + .16 * h(8) - .06 * old, seed: (h(7) * 1e9) | 0 };
}

// phonemes -> a list of phones with durations in ms
function plan(segs, stress, pace) {
  const st = stressIndex(segs, stress), out = [];
  const n = segs.length;
  for (let i = 0; i < n; i++) {
    const g = SEG[segs[i]], prev = i ? SEG[segs[i - 1]] : null, next = i + 1 < n ? SEG[segs[i + 1]] : null;
    let d;
    if (g.v) {
      d = g.long ? 215 : g.q === 'ə' ? 70 : 118;
      if (i === st) d *= 1.22; else d *= .9;
      if (i >= n - 2 && (!next || !next.v)) d *= 1.22;         // words slow down as they end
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

// tone places a word inside a longer breath: where the voice starts and ends up,
// how far it falls at the close, and how much the word is drawn out.
export function synth(segs, { stress = 'penult', voice = makeVoice(null), rise = false, tone = null } = {}) {
  const { from = 1, to = 1, fall = 1, slow = 1 } = tone || {};
  const phones = plan(segs, stress, voice.pace * slow), T = voice.tract;
  const lead = 25, tail = 90;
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
  const width = (p) => (p.g.v ? 0 : p.g.manner === 'glide' ? 62 : p.g.manner === 'stop' || p.g.manner === 'affr' ? 42 : p.g.manner === 'rho' ? 22 : 45);

  const trackF = [new Float32Array(frames), new Float32Array(frames), new Float32Array(frames)];
  const av = new Float32Array(frames), ah = new Float32Array(frames), nz = new Float32Array(frames), fz = new Float32Array(frames);
  const hiss = [0, 1].map(() => ({ f: new Float32Array(frames), b: new Float32Array(frames), a: new Float32Array(frames) }));
  const ms = (f) => f * FRAME * 1000 / RATE;
  const S = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

  for (let f = 0, k = 0; f < frames; f++) {
    const m = ms(f);
    while (k < phones.length - 1 && m >= phones[k].t1) k++;
    const p = phones[k], q = phones[k - 1], r = phones[k + 1];
    for (let j = 0; j < 3; j++) {
      let x = p.F[j];
      // Glide in from the last sound and out toward the next, meeting at the border.
      if (q) { const w = q.g.v && p.g.v ? 70 : Math.max(width(q), width(p)); const mid = q.g.v === p.g.v ? (q.F[j] + p.F[j]) / 2 : p.g.v ? q.F[j] : p.F[j]; if (p.g.v || q.g.v === p.g.v) { const u = (m - p.t0) / w; if (u < 1) x = mid + (x - mid) * S(u * .5 + (q.g.v === p.g.v ? .5 : .5 * u)); } }
      if (r) { const w = r.g.v && p.g.v ? 70 : Math.max(width(r), width(p)); const mid = r.g.v === p.g.v ? (r.F[j] + p.F[j]) / 2 : p.g.v ? r.F[j] : p.F[j]; if (p.g.v || r.g.v === p.g.v) { const u = (p.t1 - m) / w; if (u < 1) x = mid + (x - mid) * S(u * .5 + (r.g.v === p.g.v ? .5 : .5 * u)); } }
      trackF[j][f] = x * (j === 0 ? 1 + (T - 1) * .85 : T);
    }
    const into = m - p.t0, left = p.t1 - m, g = p.g;
    if (m < lead || m > t) { av[f] = 0; continue; }
    const edge = (rise_, fall) => Math.min(1, Math.max(0, (into + 3) / rise_), k === phones.length - 1 ? Math.max(0, left / fall) : 1);
    if (g.v) {
      av[f] = edge(16, 70) * (p.stressed ? 1 : .8) * (g.h === 0 ? 1.7 : g.h < 2 ? 1.25 : 1);
      if (q && !q.g.v && !q.g.voiced && q.g.manner === 'stop' && q.g.place !== 'glot') { // the puff after p, t, k
        const vot = q.g.place === 'vel' ? 34 : 18;
        if (into < vot) { ah[f] = .3; av[f] *= .12; }
      }
      if (q && q.g.ipa === 'h' && into < 25) ah[f] = .2 * (1 - into / 25);
      nz[f] = g.nasal ? Math.min(1, .3 + into / (p.d * .45)) : 0;
      if (r && r.g.manner === 'nas') nz[f] = Math.max(nz[f], S(1 - left / 45) * .8);
      if (q && q.g.manner === 'nas') nz[f] = Math.max(nz[f], S(1 - into / 35) * .8);
      if (r && r.g.ipa === 'ʔ' && left < 25) fz[f] = 1 - left / 25;
      if (q && q.g.ipa === 'ʔ' && into < 25) fz[f] = 1 - into / 25;
    } else if (g.manner === 'nas') { av[f] = .42 * edge(12, 50); nz[f] = 1; }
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
        const shape = stop ? (g.voiced ? .55 : 1) * (r ? 1 : .6) : Math.min(1, (into - closed) / (affr ? 8 : 28), left / 22 + .15);
        bands.forEach(([c, b, a], j) => {
          hiss[j].f[f] = g.place === 'vel' ? Math.max(1100, p.F[1] * (stop ? 1.05 : 1)) * T : c * (1 + (T - 1) * .5);
          hiss[j].b[f] = b; hiss[j].a[f] = a * Math.max(0, shape);
        });
      }
    }
  }
  // Voicing dies away and swells more slowly than frames flick by.
  for (let f = 1; f < frames; f++) av[f] = av[f] > av[f - 1] ? Math.min(av[f], av[f - 1] + .4) : Math.max(av[f], av[f - 1] - .28);

  // the tune
  const sp = phones.find((p) => p.stressed) || phones[0], peak = (sp.t0 + sp.t1) / 2;
  const pitch = (m) => {
    const x = (m - lead) / (t - lead), d = (m - peak) / 110;
    let y = 1.06 - (tone ? .06 : .16) * x + .2 * Math.exp(-d * d);
    y += rise ? .3 * S((x - .55) / .45) : -.13 * fall * S((x - .7) / .3);
    return y * (from + (to - from) * Math.max(0, Math.min(1, x)));
  };

  // --- the instrument itself ---
  const N = frames * FRAME, out = new Float32Array(N);
  let rs = (voice.seed ^ segs.reduce((a, s) => Math.imul(a, 31) + s | 0, 7)) | 0 || 1;
  const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 2147483648 - 1; };
  const res = () => ({ a: 1, b: 0, c: 0, y1: 0, y2: 0 });
  const tune = (r, f, bw) => { const q = Math.exp(-Math.PI * bw / RATE); r.c = -q * q; r.b = 2 * q * Math.cos(2 * Math.PI * Math.min(f, RATE * .47) / RATE); r.a = 1 - r.b - r.c; };
  const run = (r, x) => { const y = r.a * x + r.b * r.y1 + r.c * r.y2; r.y2 = r.y1; r.y1 = y; return y; };
  // A band of noise: unit gain at the centre, nothing at the bottom.
  const band = () => ({ g: 0, b: 0, c: 0, y1: 0, y2: 0, x1: 0, x2: 0 });
  const tuneBand = (r, f, bw) => { const q = Math.exp(-Math.PI * bw / RATE); r.c = -q * q; r.b = 2 * q * Math.cos(2 * Math.PI * Math.min(f, RATE * .47) / RATE); r.g = (1 - q * q) / 2; };
  const runBand = (r, x) => { const y = r.g * (x - r.x2) + r.b * r.y1 + r.c * r.y2; r.x2 = r.x1; r.x1 = x; r.y2 = r.y1; r.y1 = y; return y; };
  const cas = [res(), res(), res(), res(), res()], np = res(), h1 = band(), h2 = band();
  let nzA = 1, nzB = 0, nzC = 0, x1 = 0, x2 = 0, phase = 0, period = RATE / voice.f0, tilt = 0, shim = 1, pv = 0, pa = 0, ph1 = 0, ph2 = 0;
  tune(cas[3], 3500 * T, 220); tune(cas[4], 4500 * T, 300);
  tune(np, 270, 100);
  const hp1 = { x: 0, y: 0 };
  let flutter = 0, drift = 0;
  for (let f = 0; f < frames; f++) {
    const m = ms(f), n = nz[f];
    tune(cas[0], trackF[0][f], 62 + 90 * n + (ah[f] > 0 ? 130 : 0));
    tune(cas[1], trackF[1][f], 85 + 50 * n);
    tune(cas[2], trackF[2][f], 130 + 60 * n);
    { // the nose: a pole that stays and a zero that moves off it
      const zf = 270 + 230 * n, q = Math.exp(-Math.PI * 100 / RATE), c = -q * q, b = 2 * q * Math.cos(2 * Math.PI * zf / RATE), a = 1 - b - c;
      nzA = 1 / a; nzB = -b / a; nzC = -c / a;
    }
    if (hiss[0].a[f]) tuneBand(h1, hiss[0].f[f], hiss[0].b[f]);
    if (hiss[1].a[f]) tuneBand(h2, hiss[1].f[f], hiss[1].b[f]);
    flutter = flutter * .9 + rnd() * .1;
    drift = drift * .985 + rnd() * .0035; // nobody holds a note perfectly still
    const f0 = voice.f0 * pitch(m) * (1 + drift + voice.shake * Math.sin(m * .034) + flutter * .02) * (1 - .4 * fz[f]);
    const dark = Math.min(.9, voice.soft * (.8 + .3 * Math.min(1, av[f])));  // a gentle voice is a duller one
    const V = av[f] * (1 - .55 * fz[f]), A = ah[f], a1 = hiss[0].a[f], a2 = hiss[1].a[f];
    for (let i = 0; i < FRAME; i++) {
      const u = i / FRAME, vv = pv + (V - pv) * u, aa = pa + (A - pa) * u, h1a = ph1 + (a1 - ph1) * Math.min(1, u * 2), h2a = ph2 + (a2 - ph2) * Math.min(1, u * 2);
      phase += 1 / period;
      if (phase >= 1) { phase -= 1; period = RATE / f0 * (1 + rnd() * voice.rough); shim = 1 + rnd() * voice.rough * 3; }
      // glottal flow derivative: a slow opening and a sudden close
      const oq = .62;
      let gl = 0;
      if (phase < oq) { const x = phase / oq; gl = (2 * x - 3 * x * x) * shim; }
      tilt += (gl - tilt) * dark;
      const w = rnd();
      let s = tilt * vv + w * (aa * .32 + vv * voice.breath * (phase < oq ? 1 : .3));
      // nose
      s = run(np, s);
      const z = nzA * s + nzB * x1 + nzC * x2; x2 = x1; x1 = s; s = z;
      for (let j = 4; j >= 0; j--) s = run(cas[j], s);
      const buzz = vv > 0 && h1a > 0 ? .55 + .45 * (phase < oq ? 1 : 0) : 1;
      if (h1a > 1e-4 || h1.y1 > 1e-5 || h1.y1 < -1e-5) s += runBand(h1, w * 3) * h1a * buzz * HISS_GAIN;
      if (h2a > 1e-4 || h2.y1 > 1e-5 || h2.y1 < -1e-5) s += runBand(h2, w * 3) * h2a * buzz * HISS_GAIN;
      // take out the rumble
      const y = s - hp1.x + .985 * hp1.y; hp1.x = s; hp1.y = y;
      out[f * FRAME + i] = y;
    }
    pv = V; pa = A; ph1 = a1; ph2 = a2;
  }
  // Level by how loud it sounds, not by its sharpest hiss, so that voices match.
  const W = 441, loud = [];
  let max = 0;
  for (let i = 0; i + W <= N; i += W) { let e = 0; for (let j = i; j < i + W; j++) { e += out[j] * out[j]; const a = Math.abs(out[j]); if (a > max) max = a; } loud.push(Math.sqrt(e / W)); }
  loud.sort((a, b) => a - b);
  const top = loud[Math.floor(loud.length * .85)] || 0;
  if (max > 0) { const k = Math.min(.8 / max, top > 0 ? .32 / top : Infinity); for (let i = 0; i < N; i++) out[i] = Math.max(-.8, Math.min(.8, out[i] * k)); }
  return out;
}

export function wav(samples, rate = RATE) {
  const b = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); b.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); str(36, 'data'); b.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Uint8Array(b.buffer);
}
