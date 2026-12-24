// Mouths. Each is a few hundred short clips of one mouth going from a consonant into a
// vowel and back again: pa-p, pi-p, and so on for every pair the island's languages can
// need. Words are cut together from halves of these clips. The words, the timing, the
// melody and the size of the throat are all decided here, one turn of the vocal folds
// at a time, so the same mouth can be a grandmother or a boy of six.

const LOW = 22050, STEP = 5, HOP = 110; // the clips' own rate; their edges are counted in frames of 5 ms
const S = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const mouths = {};

// 'p|a$' is the last syllable of a word, from its consonant to where the breath gives out: an ending can't be faked with a fade.
// units: { 'p|a': [start, length, c0, c1, d0, d1, [pitch marks]] }: consonant from c0 to c1, vowel to d0, consonant again to d1
export function addMouth(name, { sound, units, tract }) { mouths[name] = { sound, units, tract }; }

// Fetch both mouths. Until they are here, or if they never come, the simulated throat speaks instead.
let coming = null;
export const loadMouths = (from = new URL('../../mouths/', import.meta.url)) => coming || (coming = Promise.all([['low', 1], ['high', 1.15]].map(async ([name, tract]) => {
  const get = async (file) => { const r = await fetch(new URL(file, from)); if (!r.ok) throw new Error(file + ' ' + r.status); return r; };
  const [index, bytes] = await Promise.all([get(name + '.json').then((r) => r.json()), get(name + '.mp3').then((r) => r.arrayBuffer())]);
  const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext, buffer = await new AC(1, 1, index.rate).decodeAudioData(bytes), all = buffer.getChannelData(0);
  // decoders disagree about how much silence to leave at the front, so find the tick
  let tick = 0; for (let i = 0; i < index.lead * .75; i++) if (Math.abs(all[i]) > Math.abs(all[tick])) tick = i;
  const start = tick - index.tick + index.lead;
  return [name, { sound: all.subarray(start, start + index.length), units: unpack(index.units), tract }];
})).then((all) => { for (const [name, m] of all) addMouth(name, m); return true; }).catch((e) => { console.warn('The mouths did not load, so the simulated throat will speak:', e.message); return false; }));
export const unpack = (units) => Object.fromEntries(Object.entries(units).map(([k, u]) => { let at = 0; return [k, [...u.slice(0, 6), u[6].map((d) => (at += d))]]; }));

export const mouthFor = (voice) => mouths[voice.tract < 1.1 ? 'low' : 'high'] || null;

const ALIAS = { q: 'k' }; // sounds this mouth was never taught

export function utter(M, plan, voice, melody, RATE, segs) {
  const { units, sound } = M, lead = 25, unit = (g, v, end = '') => units[(ALIAS[g.ipa] || g.ipa) + '|' + v + end] || null;
  // a doubled consonant is one long one
  const ph = []; for (const p of plan) { const q = ph[ph.length - 1]; if (q && !p.g.v && q.g.id === p.g.id) q.d += p.d; else ph.push(p); }
  const puffOf = (u) => { const m = u[6].find((x) => x >= u[3] * HOP); return m === undefined ? 0 : (m / HOP - u[3]) * STEP; }; // how long before the voice comes in
  let t = lead;
  ph.forEach((p, i) => {
    const q = ph[i - 1], r = ph[i + 1];
    if (!p.g.v) {
      p.L = q && q.g.v ? unit(p.g, q.g.q) : null; p.R = r && r.g.v ? unit(p.g, r.g.q) : null;
      if (!p.L && !p.R) p.R = unit(p.g, 'ə');
      if (!r && !p.R) p.R = unit(p.g, q && q.g.v ? q.g.q : 'ə');
    }
    p.puff = 0;
    if (p.g.v) {
      p.A = q && !q.g.v ? unit(q.g, p.g.q) : null; p.B = r && !r.g.v ? unit(r.g, p.g.q) : null; if (!p.A && !p.B) p.A = unit({ ipa: 'm' }, p.g.q);
      if (p.A && q && q.g.manner === 'stop' && !q.g.voiced) { p.puff = Math.min(60, puffOf(p.A)); p.d += p.puff * .75; }
      p.E = !r && q && !q.g.v && p.A ? unit(q.g, p.g.q, '$') : null; // the last sound of a word
      if (p.E) { q.R = p.E; p.d = Math.max(p.d + 90, (p.E[4] - p.E[3]) * STEP * .8); } else if (!r) p.d += 90;
    }
    if (!q && p.g.manner === 'stop') p.d = Math.min(p.d, p.g.voiced ? 45 : 15);
    p.t0 = t; t += p.d; p.t1 = t;
  });
  const last = ph[ph.length - 1], release = last.g.manner === 'stop' && last.g.ipa !== 'ʔ' ? 55 : 0, total = t + release + 90, pitch = melody(t);

  // Which clips to be in at a given moment, how far along each, and how loud.
  const hurry = (p, u) => Math.max(1, (u[4] - u[3]) * STEP / (p.t1 - p.t0)); // a short vowel hurries through rather than stop halfway
  const still = (x, far) => { const back = Math.min(10, far * .4), y = (x - far) / back; return x < far ? x : far - back * (1 - Math.abs(y * .7 % 2 - 1)); }; // a long one wanders about the middle
  const after = (p, m) => p.A[3] + still((m - p.t0) / STEP * hurry(p, p.A), Math.max(p.puff / STEP + 5, (p.A[4] - p.A[3]) * .6));
  const before = (p, m) => p.B[4] - still(Math.max(0, p.t1 - m) / STEP * hurry(p, p.B), (p.B[4] - p.B[3]) * .5);
  const vowel = (p, m, w, out) => {
    if (p.E) { out.push([p.E, p.E[3] + (m - p.t0) / (p.t1 - p.t0) * (p.E[4] - p.E[3]), w]); return; }
    const u = (m - p.t0) / (p.t1 - p.t0), k = p.A && p.B ? S((u - .38 - p.puff / (p.t1 - p.t0) * .5) / .3) : p.A ? 0 : 1;
    if (k < 1) out.push([p.A, after(p, m), w * (1 - k)]); if (k > 0) out.push([p.B, before(p, m), w * k]);
  };
  const look = (m) => {
    let i = 0; while (i < ph.length - 1 && m >= ph[i].t1) i++;
    const p = ph[i], q = ph[i - 1], r = ph[i + 1], out = []; let g = 1;
    if (p.g.v) {
      const c = Math.max(p.t0, Math.min(p.t1, m)); let own = 1;
      for (const [n, d] of [[q, m - p.t0], [r, p.t1 - m]]) if (n && n.g.v && d < 45) { const w = .5 * (1 - S(d / 45)); own -= w; vowel(n, n === q ? n.t1 : n.t0, w, out); }
      vowel(p, c, own, out);
      const u = Math.max(0, Math.min(1, (m - p.t0) / p.d)), final = i >= ph.length - 2 && !(r && r.g.v);
      g = (p.stressed ? 1 : .78) * (p.E ? 1 : 1 - (final ? .7 : .15) * u ** (final ? 1.3 : 2));
      return { p, out, g, nose: p.g.nasal ? Math.min(1, .3 + u * 2) : 0 };
    }
    if (p.g.ipa === 'ʔ' || !p.L && !p.R) return { p, out, g: 0, nose: 0 };
    const u = (m - p.t0) / p.d; let x = Math.min(1, u); if (!q && p.g.manner !== 'stop') x = .3 + .7 * x; else if (!r && !release) x *= .7;
    const k = p.L && p.R && (r || release) ? S((x - .35) / .3) : p.R && !p.L ? 1 : 0;
    if (k < 1) out.push([p.L, u > 1 ? p.L[5] : p.L[4] + x * (p.L[5] - p.L[4]), 1 - k]);
    if (k > 0) out.push([p.R, u > 1 ? p.R[3] + (m - p.t1) / STEP : p.R[2] + x * (p.R[3] - p.R[2]), k]);
    if (u > 1) g = Math.exp(-(m - p.t1) / 22);
    return { p, out, g, nose: 0 };
  };
  const gate = (m) => Math.max(0, Math.min(1, (m - lead + 5) / 18)) * (last.E ? S((t + 15 - m) / 40) : last.g.v || !release ? S((t + 15 - m) / (last.g.v ? 230 : 60)) : S((t + release - m) / 40));

  // --- the sound: overlapping slices, one for every turn of the folds, or one every few ms where there is only air ---
  const rate = LOW * voice.tract / M.tract, N = Math.ceil(total / 1000 * rate), out = new Float32Array(N + 2000), nose = new Float32Array(Math.ceil(N / 256) + 9);
  let rs = (voice.seed ^ segs.reduce((a, s) => Math.imul(a, 31) + s | 0, 7)) | 0 || 1;
  const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 2147483648 - 1; };
  const slice = (u, mid, left, right, to, g) => { // a hump-shaped piece around mid, laid down around to
    const a = u[0], n = u[1]; to = Math.round(to); mid = Math.round(mid); left = Math.max(2, Math.round(left)); right = Math.max(2, Math.round(right));
    for (let i = -left; i < right; i++) { const x = mid + i, o = to + i; if (x < 0 || x >= n || o < 0 || o >= out.length) continue; out[o] += sound[a + x] * g * (.5 + .5 * Math.cos(Math.PI * (i < 0 ? i / left : i / right))); }
  };
  const mark = (u, x) => { // the pitch mark nearest a place, if the folds are moving there
    const E = u[6]; let lo = 0, hi = E.length - 1; if (hi < 2) return null; while (lo < hi) { const k = (lo + hi) >> 1; if (E[k] < x) lo = k + 1; else hi = k; }
    const j = lo > 0 && x - E[lo - 1] < E[lo] - x ? lo - 1 : lo; const l = j > 0 ? E[j] - E[j - 1] : 1e9, r = j < E.length - 1 ? E[j + 1] - E[j] : 1e9, near = Math.min(l, r);
    return Math.abs(E[j] - x) > near * .75 || near > 400 ? null : { at: E[j], l: l > near * 1.6 ? near : l, r: r > near * 1.6 ? near : r };
  };
  const creaks = ph.filter((x) => x.g.ipa === 'ʔ').map((x) => (x.t0 + x.t1) / 2);
  let s = 0, drift = 0, flutter = 0, wob = 0;
  while (s < N) {
    const m = s / rate * 1000, { out: from, g, nose: nz } = look(m), loud = g * gate(m); nose[Math.floor(s / 256)] = nz;
    let main = null; for (const f of from) if (!main || f[2] > main[2]) main = f;
    const voiced = main && mark(main[0], main[1] * HOP);
    if (!voiced) {
      const h = 60; if (main && loud > 0) slice(main[0], main[1] * HOP + rnd() * 6, h, h, s, loud); s += h; continue;
    }
    drift = drift * .975 + rnd() * .005; flutter = flutter * .5 + rnd() * .5; wob = wob * .4 + rnd() * voice.rough;
    const fry = Math.max(0, ...creaks.map((c) => 1 - Math.abs(m - c) / 60)), f0 = voice.f0 * pitch(m) * (1 + drift + voice.shake * Math.sin(m * .034) + flutter * .004 + wob) * (1 - .4 * fry), T = rate / f0;
    for (const [u, x, w] of from) {
      const k = mark(u, x * HOP); if (!k) { if (w > .5) slice(u, x * HOP, T, T, s, loud * w); continue; }
      slice(u, k.at, Math.min(k.l, T * 1.6), Math.min(k.r, T * 1.6), s, loud * w * (1 + rnd() * voice.rough * 3) * Math.min(1.25, Math.sqrt(T * 2 / (k.l + k.r))));
    }
    s += T;
  }
  // An open nose: a hollow in the middle and a hum below.
  if (nose.some((x) => x)) { let a = 0, b = 0, c = 0, d = 0, w = 0; const z = .955, f = 2 * Math.PI * 750 / rate, q = .985, e = 2 * Math.PI * 270 / rate; let h1 = 0, h2 = 0;
    for (let i = 0; i < N; i++) { w += ((nose[Math.floor(i / 256)] || 0) - w) * .004; const x = out[i], y = x - 2 * Math.cos(f) * a + b + 2 * z * Math.cos(f) * c - z * z * d; b = a; a = x; d = c; c = y; const h = x * .03 + 2 * q * Math.cos(e) * h1 - q * q * h2; h2 = h1; h1 = h; out[i] = x * (1 - w) + (y * .8 + h * .13) * w; } }
  // up or down to the page's rate, with a clean filter so nothing ghosts above
  const L = Math.floor(N / rate * RATE), big = new Float32Array(L), W = 12, FINE = 64;
  const sinc = (utter.sinc = utter.sinc || Array.from({ length: FINE + 1 }, (_, i) => Array.from({ length: W * 2 }, (_, j) => { const x = i / FINE + W - 1 - j, z = Math.PI * x * .96; return (Math.abs(z) < 1e-6 ? .96 : Math.sin(z) / (Math.PI * x)) * (.5 + .5 * Math.cos(Math.PI * Math.max(-1, Math.min(1, x / W)))); })));
  for (let i = 0; i < L; i++) { const x = i * rate / RATE, b = Math.floor(x), h = sinc[Math.round((x - b) * FINE)]; let v = 0; for (let j = 0; j < W * 2; j++) v += h[j] * (out[b - W + 1 + j] || 0); big[i] = v; }
  return big;
}
