// The island: relief, rivers, places a village could stand, and how hard it is
// to walk (or later, row) from one to another.

import { Rng } from './rng.js';

export const W = 192, H = 132;

const smooth = (t) => t * t * (3 - 2 * t);

function noise(rng) {
  const P = 64, g = new Float64Array(P * P);
  for (let i = 0; i < g.length; i++) g[i] = rng.float() * 2 - 1;
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi);
    const at = (a, b) => g[(((b % P) + P) % P) * P + (((a % P) + P) % P)];
    const p = at(xi, yi), q = at(xi + 1, yi), r = at(xi, yi + 1), s = at(xi + 1, yi + 1);
    return (p + (q - p) * u) * (1 - v) + (r + (s - r) * u) * v;
  };
}

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(k, v) {
    const K = this.k, Vv = this.v;
    let i = K.length;
    K.push(k); Vv.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (K[p] <= k) break;
      K[i] = K[p]; Vv[i] = Vv[p]; i = p;
    }
    K[i] = k; Vv[i] = v;
  }
  pop() {
    const K = this.k, Vv = this.v, top = Vv[0];
    this.key = K[0];
    const k = K.pop(), v = Vv.pop(), n = K.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && K[c + 1] < K[c]) c++;
        if (K[c] >= k) break;
        K[i] = K[c]; Vv[i] = Vv[c]; i = c;
      }
      K[i] = k; Vv[i] = v;
    }
    return top;
  }
}

const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function makeWorld(seed) {
  const rng = new Rng(seed + '/land');
  const n1 = noise(rng), n2 = noise(rng), n3 = noise(rng);
  const fbm = (n, x, y, o) => { let a = 1, s = 0, t = 0; for (let i = 0; i < o; i++) { s += n(x, y) * a; t += a; a *= .5; x *= 2.03; y *= 2.03; } return s / t; };

  // A few overlapping domes make the main island; one or two more make islets.
  const domes = [];
  const k = 4 + rng.int(3);
  for (let i = 0; i < k; i++) domes.push([W * rng.range(.27, .7), H * rng.range(.32, .68), rng.range(26, 44), 1]);
  const isles = 1 + rng.int(3);
  for (let tries = 0; tries < 60 && domes.length < k + isles; tries++) {
    const x = W * rng.range(.07, .93), y = H * rng.range(.1, .9), r = rng.range(8, 14);
    if (domes.every(([a, b, q]) => { const d = Math.sqrt((a - x) * (a - x) + (b - y) * (b - y)); return d > q * .8 + r + 6 && d < 110; })) domes.push([x, y, r, .8]);
  }
  // One spine of mountains.
  const sx = W * rng.range(.34, .46), sy = H * rng.range(.3, .7), ex = W * rng.range(.54, .68), ey = H * rng.range(.3, .7);

  const h = new Float64Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const wx = x + 9 * fbm(n2, x / 21, y / 21, 3), wy = y + 9 * fbm(n2, x / 21 + 31, y / 21 + 17, 3);
    let land = -1;
    for (const [dx, dy, r, a] of domes) {
      const d2 = ((wx - dx) * (wx - dx) + (wy - dy) * (wy - dy)) / (r * r);
      const v = a * (1 - d2);
      if (v > land) land = v; else if (v > land - .3) land += (v - land + .3) * .22;
    }
    const lx = ex - sx, ly = ey - sy;
    let t = ((wx - sx) * lx + (wy - sy) * ly) / (lx * lx + ly * ly);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ox = wx - sx - t * lx, oy = wy - sy - t * ly;
    const ridge = 1 / (1 + (ox * ox + oy * oy) / 95);
    let r1 = fbm(n3, x / 15, y / 15, 4); r1 = 1 - (r1 < 0 ? -r1 : r1) * 2.1;
    const base = land * .55 + .26 * fbm(n1, x / 17, y / 17, 5) + .03;
    let e = base;
    if (base > 0) e = base * .5 + smooth(Math.min(1, base * 3)) * (ridge * (.42 + .5 * r1) + .07 * r1);
    const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
    if (edge < 7) e -= (7 - edge) * .12;
    h[y * W + x] = e;
  }

  // Fill hollows so that every drop of rain finds the sea, then follow it down.
  const fill = Float64Array.from(h), down = new Int32Array(W * H).fill(-1), seen = new Uint8Array(W * H), order = [];
  const heap = new Heap();
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = (i / W) | 0;
    if (h[i] <= 0) { seen[i] = 1; if (N8.some(([a, b]) => { const u = x + a, v = y + b; return u >= 0 && v >= 0 && u < W && v < H && h[v * W + u] > 0; })) heap.push(h[i], i); }
  }
  while (heap.size) {
    const i = heap.pop(), x = i % W, y = (i / W) | 0;
    order.push(i);
    for (const [a, b] of N8) {
      const u = x + a, v = y + b;
      if (u < 0 || v < 0 || u >= W || v >= H) continue;
      const j = v * W + u;
      if (seen[j]) continue;
      seen[j] = 1; down[j] = i;
      if (fill[j] < fill[i] + 1e-5) fill[j] = fill[i] + 1e-5;
      heap.push(fill[j], j);
    }
  }
  const flow = new Float64Array(W * H);
  for (let i = order.length - 1; i >= 0; i--) {
    const c = order[i];
    if (h[c] <= 0) continue;
    flow[c] += 1 + Math.max(0, h[c]) * 2;
    if (down[c] >= 0) flow[down[c]] += flow[c];
  }
  const RIVER = 95;
  const river = (i) => h[i] > 0 && flow[i] > RIVER;

  // distance to salt and to fresh water, in cells
  const spread = (test) => {
    const d = new Float64Array(W * H).fill(1e9), q = [];
    for (let i = 0; i < W * H; i++) if (test(i)) { d[i] = 0; q.push(i); }
    for (let z = 0; z < q.length; z++) {
      const i = q[z], x = i % W, y = (i / W) | 0;
      for (let m = 0; m < 4; m++) {
        const u = x + N8[m][0], v = y + N8[m][1];
        if (u < 0 || v < 0 || u >= W || v >= H) continue;
        const j = v * W + u;
        if (d[j] > d[i] + 1) { d[j] = d[i] + 1; q.push(j); }
      }
    }
    return d;
  };
  const toSea = spread((i) => h[i] <= 0), toRiver = spread(river);
  const wet = (x, y) => fbm(n2, x / 24 + 9, y / 24 + 5, 3);

  const slope = (i) => {
    const x = i % W, y = (i / W) | 0;
    if (x < 1 || y < 1 || x > W - 2 || y > H - 2) return 1;
    const a = h[i + 1] - h[i - 1], b = h[i + W] - h[i - W];
    return Math.sqrt(a * a + b * b);
  };

  // Which mainland is each cell part of?
  const mass = new Int32Array(W * H).fill(-1);
  const sizes = [];
  for (let i = 0; i < W * H; i++) {
    if (h[i] <= 0 || mass[i] >= 0) continue;
    const id = sizes.length, q = [i];
    mass[i] = id;
    for (let z = 0; z < q.length; z++) {
      const x = q[z] % W, y = (q[z] / W) | 0;
      for (const [a, b] of N8) {
        const j = (y + b) * W + x + a;
        if (x + a >= 0 && y + b >= 0 && x + a < W && y + b < H && h[j] > 0 && mass[j] < 0) { mass[j] = id; q.push(j); }
      }
    }
    sizes.push(q.length);
  }

  // Village sites: gentle ground near water, well apart from one another.
  const cand = [];
  for (let y = 8; y < H - 8; y++) for (let x = 8; x < W - 8; x++) {
    const i = y * W + x;
    if (h[i] < .02 || h[i] > .62 || sizes[mass[i]] < 90) continue;
    const s = slope(i);
    if (s > .16) continue;
    let score = 1 - s * 5 + rng.float() * .45;
    if (toSea[i] >= 2 && toSea[i] < 5) score += .5;
    if (toRiver[i] < 3) score += .55; else if (toRiver[i] < 6) score += .2;
    if (h[i] > .3) score += .3;
    if (toSea[i] < 2) score -= .5;
    cand.push([score, i]);
  }
  cand.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const sites = [];
  const takeSite = (i, gap) => {
    const x = i % W, y = (i / W) | 0;
    if (sites.some((s) => (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) < gap * gap)) return false;
    const near = (d, r) => { const v = 1 - d / r; return v < 0 ? 0 : v; };
    let forest = 0, marsh = 0;
    const w = wet(x, y);
    forest = Math.max(0, Math.min(1, .5 + w * 1.6 - Math.max(0, h[i] - .35) * 2));
    marsh = h[i] < .16 && toRiver[i] < 7 ? near(toRiver[i], 9) : Math.max(0, .3 - h[i] * 2) * near(toRiver[i], 16);
    const env = { sea: Math.max(near(toSea[i], 11), .06), river: near(toRiver[i], 9), mountain: Math.max(.05, Math.min(1, (h[i] - .12) * 2.6)), forest: Math.max(.08, forest), marsh: Math.max(.04, marsh) };
    env.water = Math.max(env.sea, env.river, .15);
    sites.push({ id: sites.length, x, y, h: h[i], mass: mass[i], env, cap: Math.round(24 + 17 * Math.max(env.sea, env.river) + rng.range(-6, 8) - 9 * env.mountain) });
    return true;
  };
  // islets first, so that they are never crowded out
  const main = sizes.indexOf(Math.max(...sizes));
  for (let m = 0; m < sizes.length; m++) if (m !== main && sizes[m] >= 90) for (const [, i] of cand) if (mass[i] === m) { takeSite(i, 12); break; }
  for (const gap of [21, 16]) for (const [, i] of cand) { if (sites.length >= 15) break; takeSite(i, gap); }

  const world = { seed, h, fill, flow, down, river, toSea, toRiver, wet, mass, main, sites, RIVER };
  world.costs = (opts) => travelCosts(world, opts);
  return world;
}

// How long a journey is between every pair of sites, and which way it goes.
export function travelCosts(world, { boats = false, blocked = null } = {}) {
  const { h, sites } = world, n = sites.length;
  const cost = Array.from({ length: n }, () => new Float64Array(n).fill(1e9));
  const step = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) {
    step[i] = h[i] <= 0 ? (boats ? .55 : 14) : 1 + Math.max(0, h[i] - .22) * 7 + (world.river(i) ? .4 : 0);
    if (blocked && blocked.has(i)) step[i] += 25;
  }
  const back = [], fields = [];
  for (const s of sites) {
    const d = new Float64Array(W * H).fill(1e9), prev = new Int32Array(W * H).fill(-1), heap = new Heap();
    const s0 = s.y * W + s.x;
    d[s0] = 0; heap.push(0, s0);
    while (heap.size) {
      const i = heap.pop();
      if (heap.key > d[i]) continue;
      const x = i % W, y = (i / W) | 0;
      for (let m = 0; m < 8; m++) {
        const u = x + N8[m][0], v = y + N8[m][1];
        if (u < 0 || v < 0 || u >= W || v >= H) continue;
        const j = v * W + u;
        const climb = h[i] > 0 && h[j] > 0 ? Math.abs(h[j] - h[i]) * 42 : 0;
        const shore = (h[i] > 0) !== (h[j] > 0) ? 2 : 0;
        const c = d[i] + ((step[i] + step[j]) * .5 + climb) * (m < 4 ? 1 : 1.41421356) + shore;
        if (c < d[j]) { d[j] = c; prev[j] = i; heap.push(c, j); }
      }
    }
    back.push(prev);
    fields.push(d);
    for (const t of sites) cost[s.id][t.id] = d[t.y * W + t.x];
  }
  const route = (a, b) => {
    const out = [];
    let i = sites[b].y * W + sites[b].x;
    while (i >= 0) { out.push(i); i = back[a][i]; }
    return out.reverse();
  };
  return { cost, route, fields };
}
