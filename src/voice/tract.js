// A throat as a physical thing: a row of short pipes from the vocal folds to the
// lips, with a nose off the side. Pressure waves run up and down it, and at every
// change of width part of each wave turns back (Kelly and Lochbaum, 1962). Nothing
// here knows what a vowel is. The resonances are whatever the shape makes them.

export const TUBE_RATE = 44100;       // the waves take two steps per sample, 4 mm each
const MODES = 6;

// The shape of the open mouth for each vowel: how the logarithm of the pipe's area
// bends along its length, as a few cosines. Found by tools/tract-fit.js, which
// bends the tube until it rings at that vowel's three lowest resonances.
export const SHAPE = {
  i: [1.1, 0.26, -1.23, -0.65, -0.01, -0.15],
  y: [1.1, 0.22, -0.14, -1.07, 0.31, 0.57],
  u: [1.1, -0.18, -0.58, 0.91, -0.51, -0.85],
  e: [1.1, -0.15, 0.98, -0.49, 0.02, 0.03],
  ø: [1.1, -0.21, 0.87, 0.09, 0.14, 0.28],
  o: [1.1, -0.36, -0.11, 0.85, 0.2, 0.32],
  ə: [1.1, -0.09, 0.06, -0.08, -0.33, 0.15],
  ɛ: [1.1, -0.81, 0.86, -0.11, -0.15, 0.04],
  ɔ: [1.1, -1.7, 0.09, 0.3, 0.72, -1.18],
  a: [1.1, -1.06, 0.1, 0.28, -0.24, 0.09],
};

export const areaAt = (c, x) => { let y = 0; for (let k = 0; k < MODES; k++) y += c[k] * Math.cos(Math.PI * k * x); return Math.exp(y); };

export class Tract {
  constructor(size = 1) {
    const n = this.n = Math.round(44 / size);
    this.right = new Float64Array(n); this.left = new Float64Array(n); this.r2 = new Float64Array(n + 1); this.l2 = new Float64Array(n + 1);
    this.area = new Float64Array(n).fill(3); this.k = new Float64Array(n + 1); this.k0 = new Float64Array(n + 1); this.k1 = new Float64Array(n + 1);
    // the nose: fixed for life, joined at the soft palate
    this.fork = Math.round(n * .4); const m = this.m = Math.round(n * .62);
    this.nr = new Float64Array(m); this.nl = new Float64Array(m); this.nr2 = new Float64Array(m + 1); this.nl2 = new Float64Array(m + 1);
    this.noseArea = Float64Array.from({ length: m }, (_, i) => { const x = i / (m - 1); return .35 + 3.4 * Math.sin(Math.PI * Math.min(1, .12 + x * .9)) ** 1.4 * (1 - .45 * x); });
    this.nk = new Float64Array(m + 1); for (let i = 1; i < m; i++) this.nk[i] = (this.noseArea[i - 1] - this.noseArea[i]) / (this.noseArea[i - 1] + this.noseArea[i]);
    this.port = 0; this.port0 = 0; this.port1 = 0; this.lip = 0; this.nostril = 0;
  }
  // Move toward a new shape; step() travels there as u goes from 0 to 1.
  reshape(area, port) {
    this.k0.set(this.k1); this.port0 = this.port1; this.port1 = port;
    for (let i = 1; i < this.n; i++) this.k1[i] = (area[i - 1] - area[i]) / (area[i - 1] + area[i] + 1e-9);
    this.area.set(area);
  }
  // One audio sample. gate: how open the folds are, which lets sound leak away downward.
  step(push, gate, u) {
    let out = 0;
    const { n, m, right, left, r2, l2, nr, nl, nr2, nl2, nk, k0, k1, fork } = this;
    const port = this.port0 + (this.port1 - this.port0) * u, folds = .82 - .3 * gate;
    const AF = this.area[fork] || 1e-3, sum = 2 * AF + port;
    for (let half = 0; half < 2; half++) {
      r2[0] = left[0] * folds + push * .5;
      // open air: low sounds bounce back from the lips, high ones escape
      this.lip += (right[n - 1] - this.lip) * .62; l2[n] = -.9 * this.lip;
      for (let i = 1; i < n; i++) { const k = k0[i] + (k1[i] - k0[i]) * u, w = k * (right[i - 1] + left[i]); r2[i] = right[i - 1] - w; l2[i] = left[i] + w; }
      if (port > 1e-4) {
        const i = fork, p = 2 * (AF * right[i - 1] + AF * left[i] + port * nl[0]) / sum;
        l2[i] = p - right[i - 1]; r2[i] = p - left[i]; nr2[0] = p - nl[0];
      } else nr2[0] = nl[0] * .9;
      this.nostril += (nr[m - 1] - this.nostril) * .6; nl2[m] = -.9 * this.nostril;
      for (let i = 1; i < m; i++) { const w = nk[i] * (nr[i - 1] + nl[i]); nr2[i] = nr[i - 1] - w; nl2[i] = nl[i] + w; }
      out += right[n - 1] + nr[m - 1] * .8;
      for (let i = 0; i < n; i++) { right[i] = r2[i] * .9988; left[i] = l2[i + 1] * .9988; }
      for (let i = 0; i < m; i++) { nr[i] = nr2[i] * .9965; nl[i] = nl2[i + 1] * .9965; }
    }
    return out * .5;
  }
}
