// Seeded randomness. Everything in the simulation draws from here, and the
// simulation avoids Math.sin/exp/pow, whose last digits may differ between
// browsers. The same seed therefore grows the same island everywhere.

export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class Rng {
  constructor(seed) {
    let h = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
    const next = () => {
      h = (h + 0x9e3779b9) | 0;
      let t = h ^ (h >>> 16);
      t = Math.imul(t, 0x21f0aaad);
      t ^= t >>> 15;
      t = Math.imul(t, 0x735a2d97);
      return (t ^ (t >>> 15)) | 0;
    };
    this.a = next();
    this.b = next();
    this.c = next();
    this.d = 1;
    for (let i = 0; i < 12; i++) this.u32();
  }
  // sfc32
  u32() {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }
  float() { return this.u32() / 4294967296; }
  int(n) { return Math.floor((this.u32() / 4294967296) * n); }
  chance(p) { return this.u32() / 4294967296 < p; }
  range(lo, hi) { return lo + (hi - lo) * this.float(); }
  pick(list) { return list[this.int(list.length)]; }
  // Index into a list of non-negative weights; -1 if they are all zero.
  weighted(weights) {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) sum += weights[i];
    if (!(sum > 0)) return -1;
    let r = this.float() * sum;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r < 0) return i;
    }
    for (let i = weights.length - 1; i >= 0; i--) if (weights[i] > 0) return i;
    return -1;
  }
  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const t = list[i];
      list[i] = list[j];
      list[j] = t;
    }
    return list;
  }
}

const SEED_A = 'quiet amber salt winter distant hollow little northern drifting lantern silver early mossy humming patient windward candle evening kindly far'.split(' ');
const SEED_B = 'heron tide ember otter harbour reed whale cairn lark snow driftwood kelp hearth gull fern moon oar thistle seal shore'.split(' ');

export function randomSeedName() {
  const r = new Uint32Array(3);
  globalThis.crypto.getRandomValues(r);
  return `${SEED_A[r[0] % SEED_A.length]}-${SEED_B[r[1] % SEED_B.length]}-${r[2] % 1000}`;
}

export function cleanSeed(s) {
  return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
}
