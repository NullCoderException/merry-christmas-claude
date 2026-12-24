// Painting the island once, seen from the south and a little above, with the
// light coming over the left shoulder. The palette follows the Swiss relief
// painters: warm where the sun lands, violet where it doesn't.

import { W, H } from '../sim/world.js';

export const S = 8;                       // painted pixels per cell
export const TILT = .74, LIFT = 17;       // how far back it leans, how tall it stands
export const PW = W * S, PH = Math.round((H * TILT + 14) * S);
const TOP = 14;                           // room above for the peaks

export const project = (x, y, h) => [x * S, (y * TILT + TOP - Math.max(0, h) * LIFT) * S];

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function sampler(a) {
  // Catmull-Rom, so slopes stay smooth between cells
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const at = (i, j) => a[(j < 0 ? 0 : j >= H ? H - 1 : j) * W + (i < 0 ? 0 : i >= W ? W - 1 : i)];
    const c = (p, q, r, s, t) => q + .5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)));
    const row = (j) => c(at(xi - 1, j), at(xi, j), at(xi + 1, j), at(xi + 2, j), fx);
    return c(row(yi - 1), row(yi), row(yi + 1), row(yi + 2), fy);
  };
}

const lattice = new Float32Array(4096);
{ let s = 1234567; for (let i = 0; i < 4096; i++) { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0; lattice[i] = ((s >>> 8) & 0xffff) / 65535 - .5; } }
const grain = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const g = (a, b) => lattice[((b & 63) << 6) | (a & 63)];
  return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
};

export const SEA = { deep: [28, 62, 72], mid: [42, 88, 96], shoal: [104, 150, 146] };

// Yields to the page now and then, so nothing freezes while it paints.
export async function paintTerrain(world, pause = () => new Promise((ok) => setTimeout(ok))) {
  let clock = performance.now();
  const hAt = sampler(world.h);
  const rough = (x, y, h) => (h <= 0 ? 0 : (grain(x * .8, y * .8) * .05 + grain(x * 2.3 + 7, y * 2.3) * .02 + grain(x * 6 + 3, y * 6) * .009) * sm(0, .5, h) * 1.3);
  const canvas = document.createElement('canvas');
  canvas.width = PW; canvas.height = PH;
  const g = canvas.getContext('2d'), img = g.createImageData(PW, PH), px = img.data;
  const pick = new Int32Array(PW * PH).fill(-1); // which cell each painted pixel belongs to

  // the sea first, flat
  const dist = world.toSea, land = sampler(Float64Array.from(coast(world)));
  for (let y = 0; y < PH; y++) {
    if (performance.now() - clock > 40) { await pause(); clock = performance.now(); }
    for (let x = 0; x < PW; x++) {
    const wx = x / S, wy = (y / S - TOP) / TILT, ix = Math.max(0, Math.min(W - 1.01, wx)), iy = Math.max(0, Math.min(H - 1.01, wy)), d = Math.min(24, land(ix, iy) + Math.abs(ix - wx) + Math.abs(iy - wy));
    let c = d < 4 ? mix(SEA.shoal, SEA.mid, sm(0, 4, d)) : mix(SEA.mid, SEA.deep, sm(4, 20, d));
    // the engraver's water lines, following the shore outward
    const ring = d < 9 ? Math.abs(((d * 1.15 + grain(wx * .5, wy * .5) * .5) % 1) - .5) : 0;
    if (d < 9 && d > .4) { const k = sm(.43, .49, ring) * .16 * (1 - d / 9); c = mix(c, [214, 232, 224], k); }
    const rim = Math.min(x, y, PW - 1 - x, PH - 1 - y);
    if (rim < 150) c = mix(SEA.deep, c, sm(20, 150, rim));
    const n = grain(wx * .35, wy * 1.1) * 7 + (lattice[(x * 7 + y * 131) & 4095]) * 3;
    const o = (y * PW + x) * 4;
    px[o] = c[0] + n; px[o + 1] = c[1] + n; px[o + 2] = c[2] + n; px[o + 3] = 255;
    }
  }

  const wetAt = world.wet;
  const col = new Float32Array(3);
  void dist; void col;
  const step = .5 / S;
  for (let x = 0; x < PW; x++) {
    if (performance.now() - clock > 40) { await pause(); clock = performance.now(); }
    const wx = x / S;
    let lowest = PH;
    for (let wy = H - 1; wy > 0; wy -= step * 1.6) {
      const h0 = hAt(wx, wy);
      if (h0 <= 0) { const sea = Math.round((wy * TILT + TOP) * S); if (sea < lowest) lowest = sea; continue; }
      const h = h0 + rough(wx, wy, h0);
      const sy = Math.round((wy * TILT + TOP - Math.max(0, h) * LIFT) * S);
      if (sy >= lowest) continue;
      const e = .45;
      const dx = (hAt(wx + e, wy) + rough(wx + e, wy, h0) - hAt(wx - e, wy) - rough(wx - e, wy, h0)) / (2 * e);
      const dy = (hAt(wx, wy + e) + rough(wx, wy + e, h0) - hAt(wx, wy - e) - rough(wx, wy - e, h0)) / (2 * e);
      const nx = -dx * 13, ny = -dy * 13, nl = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const light = (nx * -.55 + ny * -.32 + .77) * nl;
      const wet = wetAt(wx, wy), steep = sm(.05, .17, Math.sqrt(dx * dx + dy * dy));
      // ground by height and damp
      let c = mix([152, 170, 120], [184, 182, 128], sm(.05, .32, h0));
      c = mix(c, [112, 141, 104], sm(-.1, .35, wet) * (1 - sm(.3, .55, h0)) * .8);
      c = mix(c, [188, 168, 134], sm(.3, .58, h0));
      c = mix(c, [158, 146, 138], steep * .75);
      c = mix(c, [246, 244, 238], sm(.74, .9, h0 + grain(wx * 1.7, wy * 1.7) * .22 - steep * .13));
      if (h0 < .028) c = mix([226, 211, 172], c, sm(.006, .028, h0));
      // light: ochre in the sun, violet in the shade
      const lit = cl((light - .77) * 2.2), dark = cl((.77 - light) * 1.7);
      c = mix(c, [255, 233, 184], lit * .62);
      c = mix(c, [66, 66, 104], dark * .66);
      const far = cl(1 - wy / H) * .2 * (1 - sm(.5, 1, h0)); // the air thickens to the north
      c = mix(c, [150, 178, 184], far);
      const n = lattice[(x * 13 + sy * 71) & 4095] * 7;
      const cell = Math.min(H - 1, Math.round(wy)) * W + Math.min(W - 1, Math.round(wx));
      const from = Math.max(0, sy);
      for (let y = from; y < lowest; y++) {
        const o = (y * PW + x) * 4;
        px[o] = c[0] + n; px[o + 1] = c[1] + n; px[o + 2] = c[2] + n;
        pick[y * PW + x] = cell;
      }
      lowest = from;
      if (!from) break;
    }
  }
  g.putImageData(img, 0, 0);
  // Is the ground at (x, y) in plain view, or behind a hill?
  const seen = (x, y) => {
    const [sx, sy] = project(x, y, hAt(x, y)), u = Math.round(sx), v = Math.round(sy) + 1;
    if (u < 0 || v < 0 || u >= PW || v >= PH) return false;
    const c = pick[v * PW + u];
    return c < 0 || Math.abs(((c / W) | 0) - y) < 2.6;
  };
  rivers(g, world, hAt, seen);
  trees(g, world, hAt, rough, seen);
  // let the painted sea dissolve into the page
  g.globalCompositeOperation = 'destination-out';
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, 110, 0, 0, 0, 110, PH], [PW, 0, PW - 110, 0, PW - 110, 0, 110, PH], [0, 0, 0, 90, 0, 0, PW, 90], [0, PH, 0, PH - 44, 0, PH - 44, PW, 44]]) {
    const f = g.createLinearGradient(x0, y0, x1, y1); f.addColorStop(0, 'rgba(0,0,0,1)'); f.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = f; g.fillRect(rx, ry, rw, rh);
  }
  g.globalCompositeOperation = 'source-over';
  return { canvas, pick, hAt, seen };
}

// distance out to sea, in cells
function coast(world) {
  const d = new Float64Array(W * H).fill(60), q = [];
  for (let i = 0; i < W * H; i++) if (world.h[i] > 0) { d[i] = 0; q.push(i); }
  for (let z = 0; z < q.length; z++) {
    const i = q[z], x = i % W, y = (i / W) | 0;
    for (const [a, b, c] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [-1, 1, 1.41], [1, -1, 1.41], [-1, -1, 1.41]]) {
      const u = x + a, v = y + b;
      if (u < 0 || v < 0 || u >= W || v >= H) continue;
      if (d[v * W + u] > d[i] + c + 1e-9) { d[v * W + u] = d[i] + c; q.push(v * W + u); }
    }
  }
  return d;
}

function rivers(g, world, hAt, seen) {
  const { down, flow, h, RIVER } = world;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const pt = (i) => { const x = i % W, y = (i / W) | 0, k = Math.sin(i * 12.9) * .22; return project(x + k, y + k, hAt(x + k, y + k)); };
  for (let i = 0; i < W * H; i++) {
    const j = down[i];
    if (h[i] <= 0 || flow[i] < RIVER * .55 || j < 0 || !seen(i % W, (i / W) | 0)) continue;
    const a = pt(i), k = down[j] >= 0 && h[j] > 0 ? down[j] : j, b = pt(j), c = pt(k);
    if (Math.abs(a[1] - b[1]) > S * 4) continue;
    const w = Math.min(5.2, .8 + Math.sqrt(flow[i] / RIVER) * .95);
    g.strokeStyle = 'rgba(66,112,122,.95)'; g.lineWidth = w;
    g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2); g.stroke();
  }
}

function trees(g, world, hAt, rough, seen) {
  // Woods where it is damp and not too high; never on a village's doorstep.
  let s = 99;
  const r = () => { s = Math.imul(s ^ (s >>> 15), 1 | s); s ^= s + Math.imul(s ^ (s >>> 7), 61 | s); return ((s ^ (s >>> 14)) >>> 0) / 4294967296; };
  const list = [];
  for (let k = 0; k < 26000; k++) {
    const x = r() * W, y = r() * H, h = hAt(x, y);
    if (h < .04 || h > .56) continue;
    const i = Math.round(y) * W + Math.round(x);
    if (world.toSea[i] < 2 || world.toRiver[i] < 1) continue;
    if (r() > cl(.2 + world.wet(x, y) * 2.3)) continue;
    if (Math.abs(hAt(x + 1, y) - hAt(x - 1, y)) + Math.abs(hAt(x, y + 1) - hAt(x, y - 1)) > .24) continue;
    if (world.sites.some((q) => (q.x - x) ** 2 + ((q.y - y) * 1.1) ** 2 < 14)) continue;
    if (!seen(x, y)) continue;
    list.push([x, y, h + rough(x, y, h), .75 + r() * .6, r()]);
  }
  list.sort((a, b) => a[1] - b[1]);
  for (const [x, y, h, z, c] of list) {
    const [px, py] = project(x, y, h), t = 6.2 * z, w = 2.4 * z;
    g.fillStyle = 'rgba(48,52,84,.32)';
    g.beginPath(); g.ellipse(px + w * .9, py + .6, w * 1.3, w * .5, .2, 0, 7); g.fill();
    if (h > .27 || c > .72) { // a fir
      g.fillStyle = c > .5 ? '#48684f' : '#3f5f4d';
      g.beginPath(); g.moveTo(px, py - t * 1.35); g.lineTo(px + w, py); g.lineTo(px - w, py); g.fill();
      g.fillStyle = 'rgba(196,206,140,.38)';
      g.beginPath(); g.moveTo(px, py - t * 1.35); g.lineTo(px - w * .15, py); g.lineTo(px - w, py); g.fill();
    } else { // something rounder
      g.fillStyle = c > .4 ? '#64835a' : '#587a58';
      g.beginPath(); g.ellipse(px, py - t * .5, w * 1.12, t * .52, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(214,214,146,.42)';
      g.beginPath(); g.ellipse(px - w * .32, py - t * .66, w * .6, t * .28, -.4, 0, 7); g.fill();
    }
  }
}
