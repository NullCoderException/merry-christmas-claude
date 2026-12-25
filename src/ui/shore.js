// The same island, seen from a beach at the height of a person.
//
// The hills behind are the real ones: the view is marched out over the same
// ground the map is painted from, from the village's own stretch of shore. The
// light, the people and the things to point at are drawn over it every frame.

import { W, H } from '../sim/world.js';
import { CI } from '../sim/concepts.js';
import { caught } from './sorts.js';

const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const FONT = '"Isogloss Serif", "Gentium Book Plus", Georgia, serif';
const TAU = Math.PI * 2;
function dice(s) { return () => { s = Math.imul(s ^ (s >>> 15), 1 | s); s ^= s + Math.imul(s ^ (s >>> 7), 61 | s); return ((s ^ (s >>> 14)) >>> 0) / 4294967296; }; }
const lattice = new Float32Array(4096); { const r = dice(77); for (let i = 0; i < 4096; i++) lattice[i] = r() - .5; }
const grain = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), g = (a, b) => lattice[((b & 63) << 6) | (a & 63)];
  return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
};

// The light through one day and into the night: top of the sky, foot of the
// sky, what it does to everything under it, the sea near and far.
const LIGHT = [
  [0, [104, 126, 150], [240, 196, 164], [214, 186, 190], [92, 122, 134], [196, 168, 156]],
  [.16, [112, 156, 176], [240, 220, 186], [246, 228, 208], [70, 122, 132], [178, 190, 178]],
  [.45, [96, 152, 180], [206, 222, 212], [255, 252, 244], [52, 112, 124], [130, 172, 172]],
  [.68, [108, 138, 164], [246, 208, 152], [255, 230, 196], [62, 104, 116], [204, 176, 138]],
  [.82, [74, 82, 120], [238, 140, 98], [214, 158, 152], [54, 74, 96], [206, 126, 98]],
  [.92, [32, 44, 78], [112, 84, 112], [118, 108, 148], [28, 46, 70], [92, 76, 104]],
  [1, [13, 24, 46], [38, 58, 84], [76, 88, 136], [14, 32, 50], [40, 62, 84]],
];
function light(day) {
  let k = 0; while (k < LIGHT.length - 2 && day > LIGHT[k + 1][0]) k++;
  const a = LIGHT[k], b = LIGHT[k + 1], t = cl((day - a[0]) / (b[0] - a[0]));
  return { top: mix(a[1], b[1], t), foot: mix(a[2], b[2], t), all: mix(a[3], b[3], t), near: mix(a[4], b[4], t), far: mix(a[5], b[5], t) };
}

// Where things are, as shares of the picture: tall screens, then wide ones.
const PLACE = {
  mountain: [[.27, .3], [.3, .3]], tree: [[.075, .53], [.12, .6]], house: [[.3, .5], [.27, .56]], sea: [[.8, .5], [.74, .52]], cloud: [[.66, .1], [.58, .13]],
  gull: [[.45, .22], [.45, .22]], boat: [[.83, .69], [.8, .73]], stone: [[.12, .955], [.17, .9]], fire: [[.17, .83], [.3, .86]], shell: [[.6, .978], [.6, .97]],
  dog: [[.86, .9], [.72, .9]], flower: [[.07, .74], [.06, .8]], star: [[.76, .13], [.7, .13]], moon: [[.6, .12], [.6, .14]], reed: [[.95, .8], [.93, .84]], heron: [[.92, .665], [.955, .735]], fish: [[.45, .965], [.44, .955]],
  loose0: [[.29, .96], [.67, .8]], loose1: [[.76, .975], [.87, .93]], goat: [[.17, .7], [.19, .73]], eagle: [[.2, .13], [.3, .13]], owl: [[.1, .5], [.12, .6]],
  who0: [[.5, .87], [.5, .92]], who1: [[.69, .88], [.6, .92]], who2: [[.33, .87], [.41, .9]],
};
export const THINGS = ['sun', 'moon', 'star', 'cloud', 'mountain', 'sea', 'tree', 'house', 'fire', 'stone', 'shell', 'flower', 'gull', 'fish', 'dog', 'boat', 'reed', 'heron', 'flute', 'lamp', 'drum', 'pot', 'rope', 'goat', 'eagle', 'owl'];
const SPAN = { sun: .1, moon: .09, star: .07, cloud: .16, mountain: .2, sea: .17, tree: .15, house: .17, fire: .13, stone: .12, shell: .08, flower: .09, gull: .1, fish: .1, dog: .13, boat: .2, reed: .13, heron: .12, flute: .11, lamp: .1, drum: .11, pot: .11, rope: .1, goat: .12, eagle: .13, owl: .09 }; // reach of each, in heights of the picture

const MIDDLE = { tree: .1, house: .045, fire: .03, dog: .01 }; // the middle of a thing, above where it stands

export class Shore {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.day = 0; this.t = 0; this.marks = []; this.labels = new Map(); this.people = []; this.held = null; this.veil = 0; this.tints = {}; }

  // stand: { world, hAt, site, env, tech(c) }
  async set(stand) {
    this.stand = stand; this.look = null; this.labels.clear(); this.marks = []; this.held = null; this.mine = null; this.thoughts = [];
    await this.resize();
  }

  async resize(foot = this.foot || 170) {
    this.foot = foot;
    const r = this.c.getBoundingClientRect(), d = this.d = Math.min(2, window.devicePixelRatio || 1);
    if (!r.width || !this.stand) return;
    const same = this.land && this.w === r.width && this.h === r.height;
    this.w = r.width; this.h = r.height; this.sh = this.h - foot; this.tall = this.w / this.sh < 1.05;
    this.u = Math.min(this.sh * (this.tall ? .27 : .36), this.w * .5); // a grown person
    this.horizon = this.sh * (this.tall ? .43 : .46);
    this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d);
    if (!same || this.was !== foot) { this.was = foot; await this.paint(); }
  }

  at(k) {
    if (k === 'sun') { const s = cl(this.day / .84); return [this.w * (this.tall ? .97 - .4 * s : .9 - .3 * s) * (.55 + .45 * 1), this.horizon * (1.02 - Math.sin(Math.min(1, s * .93 + .09) * Math.PI) * .84)]; }
    if (this.loose && this.loose.includes(k)) return this.at('loose' + this.loose.indexOf(k));
    if (k.startsWith('kind')) { const m = this.mat(), n = this.laid; return [m.x + m.w * (+k[4] + .5) / n, m.y + m.h * .4]; }
    const p = PLACE[k][this.tall ? 0 : 1], q = [p[0] * this.w, p[1] * this.sh];
    if (this.room && (k.startsWith('who') || k === 'dog')) q[1] -= this.room * this.sh * (this.tall ? k === 'dog' ? .085 : .035 : .055); // they step back to make room
    if (k === 'mountain' && this.peak) return [this.peak[0], this.peak[1] + this.sh * .05];
    if (k === 'house' || k === 'tree') q[1] = this.top(q[0]) + this.sh * (k === 'tree' ? .012 : .05);
    if (k === 'owl') { const [x, y] = this.at('tree'); return [x + this.sh * .035, y - this.sh * (this.tall ? .085 : .11)]; }
    if (k === 'eagle') { q[0] += Math.sin(this.t * .13) * this.w * .1; q[1] += Math.cos(this.t * .13) * this.sh * .02; }
    if (k === 'gull') { q[0] += Math.sin(this.t * .21) * this.w * .16; q[1] += Math.sin(this.t * .37) * this.sh * .035; }
    if (k === 'cloud') q[0] += Math.sin(this.t * .012) * this.w * .1;
    return q;
  }

  // Supper, side by side on a mat at everybody's feet.
  mat() { const { w, sh, tall } = this, W = tall ? w * .8 : Math.min(w * .5, sh * .95); return { x: tall ? w * .185 : (w - W) / 2, y: sh * (tall ? .872 : .885), w: W, h: sh * (tall ? .122 : .112) }; }
  lay(sorts) { if (sorts) { this.tray = { sorts, t: 0, going: false }; this.laid = sorts.length; } else if (this.tray) this.tray.going = true; for (const k of [...this.labels.keys()]) if (k.startsWith('kind')) this.labels.delete(k); }
  // While it is there, there is nothing else to look at.
  things() { return this.tray && !this.tray.going ? this.tray.sorts.map((_, k) => 'kind' + k) : this.about(); }

  // What is here to be pointed at, at this hour.
  about() {
    const { day, stand } = this, { env } = stand, here = (k) => !!this.loose && this.loose.includes(k), rare = (k) => !!this.rare && this.rare.includes(k);
    return THINGS.filter((k) => ({
      sun: day < .84, moon: day > .86, star: day > .9, cloud: day < .9, gull: day < .84, flower: day < .9, dog: true, reed: env.marsh > .3, heron: env.marsh > .3 && day < .86, house: true,
      fish: day > .2 && day < .86, shell: day < .92, stone: true, tree: true, mountain: !!this.peak,
      flute: here(k), lamp: here(k), drum: here(k), pot: here(k), rope: here(k), goat: rare('goat'), eagle: rare('eagle') && day < .86, owl: rare('owl') && day > .9,
    })[k] ?? true);
  }

  // --- the painting that doesn't change ------------------------------------------

  async paint() {
    const { world, hAt, site } = this.stand, { w, sh, d, horizon } = this, job = this.job = (this.job || 0) + 1;
    const cw = Math.round(w * d), chh = Math.round(this.h * d), layer = () => { const c = document.createElement('canvas'); c.width = cw; c.height = chh; const g = c.getContext('2d'); return [c, g]; };
    // Walk down to the water, then find the way to face with land to the left and sea to the right.
    if (!this.look) {
      let x = site.x, y = site.y;
      for (let k = 0; k < 14; k++) { const i = Math.round(y) * W + Math.round(x); if (world.toSea[i] <= 1.5) break; let bx = x, by = y, b = world.toSea[i]; for (let a = 0; a < 8; a++) { const u = x + Math.cos(a * TAU / 8) * 1.4, v = y + Math.sin(a * TAU / 8) * 1.4, q = world.toSea[Math.max(0, Math.min(H - 1, Math.round(v))) * W + Math.max(0, Math.min(W - 1, Math.round(u)))]; if (q < b) { b = q; bx = u; by = v; } } if (bx === x && by === y) break; x = bx; y = by; }
      let best = -1e9;
      for (let a = 0; a < 48; a++) {
        const th = a / 48 * TAU; let s = 0;
        for (let c = 0; c < 13; c++) {
          const f = th + (c - 6) / 6 * .62; let top = 0;
          for (let r = 3; r < 90; r *= 1.12) { const h = hAt(x + Math.cos(f) * r, y + Math.sin(f) * r); if (h > 0) top = Math.max(top, (h - .03) / r * 26); }
          s += c < 7 ? Math.min(.8, top) * (c > 1 ? 1.2 : 1) : -Math.min(.8, top) * (c - 5) * .35;
          if (c < 5 && top < .02) s -= .35;
        }
        if (s > best) { best = s; this.look = { x, y, th }; }
      }
    }
    const { x: ex, y: ey, th } = this.look, fov = this.tall ? .56 : .8, K = sh * 5.6, eye = .034;
    const [land, lg] = layer(), top = Math.round(horizon * d), rows = Math.round((horizon + sh * .28) * d), img = lg.createImageData(cw, rows), px = img.data;
    const rough = (x, y, h) => (grain(x * .8, y * .8) * .05 + grain(x * 2.3 + 7, y * 2.3) * .022 + grain(x * 6 + 3, y * 6) * .01) * sm(0, .4, h) * 1.5;
    let clock = performance.now(), peak = null;
    for (let sx = 0; sx < cw; sx++) {
      if (performance.now() - clock > 30) { await new Promise((ok) => setTimeout(ok)); clock = performance.now(); if (job !== this.job) return; }
      const f = th + Math.atan((sx / cw - .5) * 2 * Math.tan(fov)), cx = Math.cos(f), cy = Math.sin(f);
      let low = rows, met = false;
      for (let r = 4.5; r < 130; r *= 1 + .0045 + r * .00006) {
        const wx = ex + cx * r, wy = ey + cy * r;
        if (wx < 1 || wy < 1 || wx > W - 2 || wy > H - 2) break;
        const h0 = hAt(wx, wy); if (h0 <= .002) continue;
        const h = (h0 + rough(wx, wy, h0)) * sm(4.2, 10, r), y = Math.round(top - (h - eye) * K / r * d);
        if (!met) { met = true; low = Math.min(rows, Math.round(top + eye * K / r * d)); } // where it meets the water
        if (y >= low) continue;
        const e = .3 + r * .004, dx = (hAt(wx + e, wy) + rough(wx + e, wy, h0) - hAt(wx - e, wy) - rough(wx - e, wy, h0)) / (2 * e), dy = (hAt(wx, wy + e) + rough(wx, wy + e, h0) - hAt(wx, wy - e) - rough(wx, wy - e, h0)) / (2 * e);
        // the sun is on the right, over the sea
        const rx = -Math.sin(f), ry = Math.cos(f), nl = 1 / Math.sqrt((dx * dx + dy * dy) * 196 + 1), lit = ((-dx * 14 * rx - dy * 14 * ry) * .62 + (dx * 14 * cx + dy * 14 * cy) * .3 + .6) * nl, steep = sm(.05, .17, Math.sqrt(dx * dx + dy * dy)), wet = world.wet(wx, wy);
        let c = mix([148, 164, 112], [178, 174, 120], sm(.05, .32, h0));
        c = mix(c, [92, 122, 92], sm(-.15, .3, wet) * (1 - sm(.3, .55, h0)) * .85);
        c = mix(c, [182, 162, 132], sm(.3, .58, h0)); c = mix(c, [146, 134, 130], steep * .7);
        c = mix(c, [246, 244, 238], sm(.7, .88, h0 + grain(wx * 1.7, wy * 1.7) * .22 - steep * .1));
        if (h0 < .02) c = mix([222, 206, 168], c, sm(.004, .02, h0));
        c = mix(c, [255, 232, 184], cl((lit - .6) * 1.5) * .6); c = mix(c, [62, 64, 104], cl((.6 - lit) * 1.5) * .66);
        const haze = 1 - Math.exp(-r / 62); c = mix(c, [172, 194, 200], haze * .8);
        const n = lattice[(sx * 13 + y * 71) & 4095] * 9, from = Math.max(0, y);
        for (let q = from; q < low; q++) { const o = (q * cw + sx) * 4; px[o] = c[0] + n; px[o + 1] = c[1] + n; px[o + 2] = c[2] + n; px[o + 3] = 255; }
        if ((!peak || y < peak[1]) && r > 9 && sx > cw * .06 && sx < cw * .8) peak = [sx, y];
        low = from; if (!from) break;
      }
    }
    lg.putImageData(img, 0, 0);
    this.peak = peak && peak[1] < top - sh * .045 * d ? [peak[0] / d, peak[1] / d] : null;
    // woods on the slopes, from the same damp ground the map's woods stand on
    const r = dice(site.id * 97 + 5), woods = [];
    for (let k = 0; k < 5200; k++) {
      const f = th + (r() - .5) * 2 * fov, q = 4 + r() * r() * 60, x = ex + Math.cos(f) * q, y = ey + Math.sin(f) * q;
      if (x < 2 || y < 2 || x > W - 3 || y > H - 3) continue;
      const h = hAt(x, y); if (h < .035 || h > .52 || r() > .1 + world.wet(x, y) * 2) continue;
      woods.push([q, (.5 + Math.tan(f - th) / Math.tan(fov) / 2) * w, horizon - ((h + rough(x, y, h)) * sm(4.2, 10, q) - eye) * K / q, r()]);
    }
    woods.sort((a, b) => b[0] - a[0]);
    lg.setTransform(d, 0, 0, d, 0, 0);
    for (const [q, x, y, c] of woods) {
      const i = (Math.round(y * d + 2) * cw + Math.round(x * d)) * 4; if (y < 0 || !px[i + 3]) continue;
      const s = Math.min(sh * .05, sh * .34 / q) * (.7 + c * .6), k = 1 - Math.exp(-q / 62), col = mix(c > .5 ? [68, 98, 78] : [88, 116, 80], [172, 194, 200], k * .8);
      lg.fillStyle = css(col); lg.beginPath(); if (c > .4) { lg.moveTo(x, y - s * 1.3); lg.lineTo(x + s * .32, y + 1); lg.lineTo(x - s * .32, y + 1); } else lg.ellipse(x, y - s * .4, s * .42, s * .48, 0, 0, TAU); lg.fill();
      if (s > 5) { lg.fillStyle = css(mix(col, [250, 226, 160], .35), .6); lg.beginPath(); if (c > .4) { lg.moveTo(x, y - s * 1.3); lg.lineTo(x + s * .32, y + 1); lg.lineTo(x + s * .06, y + 1); } else lg.ellipse(x + s * .14, y - s * .5, s * .2, s * .28, .3, 0, TAU); lg.fill(); }
    }
    // the beach underfoot
    const [beach, bg] = layer(); bg.setTransform(d, 0, 0, d, 0, 0); this.sand(bg, r);
    const [paper, pg] = [document.createElement('canvas'), null]; void pg; paper.width = paper.height = 256; const qg = paper.getContext('2d'), qi = qg.createImageData(256, 256);
    for (let i = 0; i < 65536; i++) { const v = 128 + (r() - .5) * 60 + grain((i % 256) / 8, (i >> 8) / 8) * 30; qi.data[i * 4] = qi.data[i * 4 + 1] = qi.data[i * 4 + 2] = v; qi.data[i * 4 + 3] = 255; } qg.putImageData(qi, 0, 0);
    if (job !== this.job) return;
    Object.assign(this, { land, beach, paper });
  }

  // The edge of the sand against the sea, left to right.
  edge(x) { const u = x / this.w, a = this.tall ? .53 : .57, b = this.tall ? .755 : .8; return this.sh * (a + (b - a) * (sm(.1, 1.05, u) * .75 + u * .25) + .006 * Math.sin(u * 9) + .004 * Math.sin(u * 23)); }
  bank(x) { const u = x / this.w; return this.sh * ((this.tall ? .5 : .55) + .012 * Math.sin(u * 8 + 1) + .3 * sm(.12, .62, u) ** 1.5); }

  sand(g, r) {
    const { w, h, sh } = this;
    const shape = (f, extra = 0) => { g.beginPath(); g.moveTo(-5, h + 5); g.lineTo(-5, f(0) + extra); for (let x = 0; x <= w + 6; x += 6) g.lineTo(x, f(x) + extra); g.lineTo(w + 5, h + 5); g.closePath(); };
    let f = g.createLinearGradient(0, sh * .5, 0, h); f.addColorStop(0, '#dcc9a0'); f.addColorStop(.5, '#d8bf92'); f.addColorStop(1, '#a98a6c');
    shape((x) => this.edge(x)); g.fillStyle = f; g.fill(); g.save(); g.clip();
    // wet sand along the water
    for (let k = 0; k < 9; k++) { g.beginPath(); for (let x = -5; x <= w + 6; x += 6) g.lineTo(x, this.edge(x) + k * sh * .0055); g.strokeStyle = `rgba(112,104,98,${.2 - k * .02})`; g.lineWidth = sh * .012; g.stroke(); }
    for (let i = 0; i < 3400; i++) {
      const y = sh * .52 + (h - sh * .5) * r() ** .8, x = r() * w, k = (y - sh * .5) / (h - sh * .5), l = (4 + 26 * k) * (.5 + r()), c = r();
      if (y < this.edge(x) + 4) continue;
      g.fillStyle = c < .34 ? `rgba(255,238,198,${.05 + .09 * r()})` : c < .72 ? `rgba(148,112,92,${.04 + .08 * r()})` : `rgba(98,88,120,${.03 + .06 * r()})`;
      g.beginPath(); g.ellipse(x, y, l, l * (.1 + .1 * r()), -.06 + r() * .12, 0, TAU); g.fill();
    }
    // the wind's ripples, and small stones
    for (let i = 0; i < 46; i++) { const k = r() ** .7, y = sh * .7 + (h - sh * .7) * k, x = r() * w, l = w * (.06 + .12 * r()); if (y < this.edge(x + l) + 12) continue; g.strokeStyle = `rgba(120,92,88,${.08 + .1 * r()})`; g.lineWidth = .7 + 1.4 * k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * .5, y - 3 - 5 * k, x + l, y + 2 * k); g.stroke(); }
    for (let i = 0; i < 70; i++) { const y = sh * .66 + (h - sh * .66) * r(), x = r() * w, s = (.6 + 2 * r()) * (.5 + y / h); if (y < this.edge(x) + 14) continue; g.fillStyle = 'rgba(80,66,84,.3)'; g.beginPath(); g.ellipse(x - s * .6, y + s * .4, s * 1.5, s * .5, 0, 0, TAU); g.fill(); g.fillStyle = r() < .5 ? '#8d8078' : '#b7a48d'; g.beginPath(); g.ellipse(x, y, s, s * .7, 0, 0, TAU); g.fill(); }
    g.restore();
    // the grassy bank the village stands on
    f = g.createLinearGradient(0, sh * .48, w * .3, sh * .85); f.addColorStop(0, '#93a26d'); f.addColorStop(.6, '#8a925f'); f.addColorStop(1, '#b09a6c');
    const lip = (x) => this.bank(x);
    g.save(); g.beginPath(); g.moveTo(-5, lip(0)); const out = this.tall ? .5 : .42;
    for (let x = 0; x <= w * out; x += 5) g.lineTo(x, this.top(x)); for (let x = w * out; x >= -5; x -= 5) g.lineTo(x, this.hem(x)); g.closePath(); g.fillStyle = f; g.fill(); g.clip();
    for (let i = 0; i < 2600; i++) { const x = r() * w * out, a = this.top(x), b = this.hem(x), y = a + (b - a) * r(), l = 3 + 9 * (y - sh * .48) / (sh * .3), c = r(); g.strokeStyle = c < .4 ? `rgba(222,214,142,${.1 + .2 * r()})` : c < .75 ? `rgba(70,92,70,${.1 + .2 * r()})` : `rgba(88,80,110,${.08 + .12 * r()})`; g.lineWidth = .8 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .4) * l * .6, y - l); g.stroke(); }
    g.restore();
    for (let i = 0; i < 260; i++) { const x = r() * w * out * .98, y = this.hem(x) + (r() - .7) * 5, l = 5 + 9 * r(); g.strokeStyle = r() < .5 ? '#75814f' : '#a3a468'; g.lineWidth = 1 + r() * .8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * .1, y - l * .6, x + (r() - .3) * l, y - l); g.stroke(); }
  }
  top(x) { return this.edge(x) - this.sh * .012 - this.sh * .035 * (1 - x / this.w) + Math.sin(x * .021) * 2; }
  hem(x) { const u = x / this.w / (this.tall ? .5 : .42); return this.top(x) + this.sh * (this.tall ? .235 : .25) * (1 - u ** 1.6) * (1 + .05 * Math.sin(u * 14)); }

  // --- every frame ------------------------------------------------------------------

  draw(dt) {
    if (!this.land || !this.w) return;
    const { g, d, w, h, sh, horizon } = this, t = this.t += dt, L = light(this.day), night = sm(.84, .97, this.day);
    this.night = night;
    g.setTransform(d, 0, 0, d, 0, 0);
    let f = g.createLinearGradient(0, 0, 0, horizon * 1.02); f.addColorStop(0, css(L.top)); f.addColorStop(.55, css(mix(L.top, L.foot, .45))); f.addColorStop(1, css(L.foot));
    g.fillStyle = f; g.fillRect(0, 0, w, horizon + 1);
    if (night > 0) this.stars(g, night);
    const [sx, sy] = this.at('sun');
    if (this.day < .9) {
      const low = 1 - cl((horizon - sy) / (horizon * .5)), R = sh * (.03 + .008 * low);
      f = g.createRadialGradient(sx, sy, 0, sx, sy, sh * .5); f.addColorStop(0, css([255, 238, 200], .75)); f.addColorStop(.12, css([255, 220, 168], .34)); f.addColorStop(1, css([255, 200, 150], 0)); g.fillStyle = f; g.fillRect(0, 0, w, horizon + 1);
      g.save(); g.beginPath(); g.rect(0, 0, w, horizon); g.clip(); g.fillStyle = css(mix([255, 250, 232], [255, 206, 150], low)); g.beginPath(); g.arc(sx, sy, R, 0, TAU); g.fill(); g.restore();
    }
    if (night > .05) this.moon(g, night);
    this.clouds(g, L, night);
    this.sea(g, L, t, night);
    // land and beach take the colour of the light
    this.tinted(g, L, 'land', this.land);
    this.surf(g, t, L);
    this.tinted(g, L, 'beach', this.beach);
    // things that stand about, far to near
    const c = this.about(), has = (k) => c.includes(k);
    if (this.tray) { const m = this.tray; m.t += dt; this.room = m.going ? Math.max(0, this.room - dt * 1.4) : Math.min(1, (this.room || 0) + dt * 1.1); if (m.going && !this.room) this.tray = null; }
    const under = this.room && (this.tall || this.w < 900) ? 1 - sm(0, .5, this.room) : 1; // on a small beach the mat covers what the sea left
    this.lit = L.all;
    if (has('gull')) this.gulls(g, t); if (has('eagle')) this.eagle(g, t);
    g.save();
    this.houses(g, t, night); this.oak(g, t); if (has('owl')) this.owl(g, t); if (has('goat')) this.goat(g, t);
    if (has('heron')) this.heron(g, t); if (has('reed')) this.reeds(g, t); if (has('flower')) this.flowers(g, t);
    this.wreck(g);
    this.stone(g); g.globalAlpha = this.room ? 1 - sm(0, .5, this.room) : 1; if (has('shell')) this.shell(g); if (has('fish')) this.fish(g); g.globalAlpha = under;
    for (const k of this.loose || []) if (!this.held || this.held.c !== CI[k]) this.flotsam(g, k, t);
    g.globalAlpha = 1; if (this.tray) this.supper(g);
    this.dog(g, t); this.fire(g, t, night);
    for (const b of this.thoughts) if (b.k && !b.pic) this.sketch(b); // before anybody is standing in the way
    for (const p of this.people.slice().sort((a, b) => this.at('who' + a.k)[1] - this.at('who' + b.k)[1])) this.figure(g, p, dt, t, night);
    g.restore();
    if (this.mine) this.pointing(g, dt);
    if (this.held) this.holding(g, t);
    // a warm pool round the fire at night
    if (night > 0) {
      const [fx, fy] = this.at('fire'), fl = .9 + .1 * Math.sin(t * 9) * Math.sin(t * 5.3);
      g.globalCompositeOperation = 'soft-light'; f = g.createRadialGradient(fx, fy, 0, fx, fy, this.u * 2.6); f.addColorStop(0, `rgba(255,190,100,${.95 * night * fl})`); f.addColorStop(.5, `rgba(255,150,80,${.5 * night * fl})`); f.addColorStop(1, 'rgba(255,130,70,0)'); g.fillStyle = f; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter'; f = g.createRadialGradient(fx, fy - this.u * .1, 0, fx, fy, this.u * 1.5); f.addColorStop(0, `rgba(255,150,70,${.17 * night * fl})`); f.addColorStop(1, 'rgba(255,120,60,0)'); g.fillStyle = f; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    }
    if (!this.weave) this.weave = g.createPattern(this.paper, 'repeat');
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = .3; g.fillStyle = this.weave; g.fillRect(0, 0, w, h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    this.writing(g, dt);
    if (this.veil > 0) { g.fillStyle = `rgba(10,26,34,${this.veil})`; g.fillRect(0, 0, w, h); }
  }

  tinted(g, L, name, of) {
    const key = L.all.map((x) => Math.round(x / 3)).join(), was = this.tints[name] || (this.tints[name] = { c: document.createElement('canvas') });
    if (was.key !== key || was.of !== of) {
      const { c } = was, q = (Object.assign(was, { key, of }), c.width = of.width, c.height = of.height, c.getContext('2d'));
      q.drawImage(of, 0, 0);
      if (name === 'land') { q.globalCompositeOperation = 'source-atop'; q.fillStyle = css(L.foot, .16); q.fillRect(0, 0, c.width, c.height); }
      q.globalCompositeOperation = 'multiply'; q.fillStyle = css(L.all); q.fillRect(0, 0, c.width, c.height);
      q.globalCompositeOperation = 'destination-in'; q.drawImage(of, 0, 0);
    }
    g.drawImage(was.c, 0, 0, this.w, this.h);
  }

  stars(g, a) {
    if (!this.sky) { const r = dice(41); this.sky = Array.from({ length: 170 }, () => [r(), r() ** 1.3, r() ** 3, r() * 9]); }
    for (const [x, y, s, k] of this.sky) { g.fillStyle = `rgba(236,240,250,${a * (.25 + .6 * s) * (.8 + .2 * Math.sin(this.t * 1.7 + k))})`; g.beginPath(); g.arc(x * this.w, y * this.horizon * .97, .6 + s * .9, 0, TAU); g.fill(); }
    const [x, y] = this.at('star'), s = sm(.88, 1, this.day) * (.9 + .1 * Math.sin(this.t * 2.1)); if (s <= 0) return;
    const f = g.createRadialGradient(x, y, 0, x, y, 17); f.addColorStop(0, `rgba(226,236,255,${.75 * s})`); f.addColorStop(1, 'rgba(200,220,255,0)'); g.fillStyle = f; g.fillRect(x - 18, y - 18, 36, 36);
    g.fillStyle = `rgba(255,255,255,${s})`; g.beginPath(); for (let k = 0; k < 8; k++) { const q = k % 2 ? 1.5 : k % 4 ? 5 : 7; g.lineTo(x + Math.cos(k * TAU / 8) * q, y + Math.sin(k * TAU / 8) * q); } g.fill();
  }
  moon(g, a) {
    let [x, y] = this.at('moon'); x -= this.w * .3; y += this.horizon * (1 - a) * .4; this.moonAt = [x, y];
    const R = this.sh * .032, f = g.createRadialGradient(x, y, R * .6, x, y, R * 6); f.addColorStop(0, `rgba(220,230,246,${.4 * a})`); f.addColorStop(1, 'rgba(190,210,240,0)'); g.fillStyle = f; g.fillRect(x - R * 6, y - R * 6, R * 12, R * 12);
    g.fillStyle = `rgba(242,240,226,${a})`; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
    g.fillStyle = `rgba(178,186,196,${.4 * a})`; for (const [u, v, r] of [[-.3, -.2, .3], [.25, .1, .22], [-.1, .45, .2], [.35, -.4, .13]]) { g.beginPath(); g.arc(x + u * R, y + v * R, r * R, 0, TAU); g.fill(); }
  }
  clouds(g, L, night) {
    if (!this.puff) {
      const r = dice(19); this.puff = [0, 1, 2].map((n) => { const c = document.createElement('canvas'); c.width = 520; c.height = 200; const q = c.getContext('2d'); for (let i = 0; i < 90; i++) { const u = r() * 2 - 1, x = 260 + u * 200, y = 120 - (1 - u * u) * 62 * r() * (n ? .7 : 1), s = (12 + 34 * r()) * (1.15 - Math.abs(u) * .8), f = q.createRadialGradient(x + s * .2, y - s * .25, 0, x, y, s); f.addColorStop(0, 'rgba(255,250,240,.34)'); f.addColorStop(.6, 'rgba(236,232,234,.16)'); f.addColorStop(1, 'rgba(214,216,230,0)'); q.fillStyle = f; q.fillRect(x - s, y - s, s * 2, s * 2); } return c; });
    }
    const [x, y] = this.at('cloud'), k = this.sh * .00095;
    const put = (n, cx, cy, s, a) => { g.globalAlpha = a * (1 - night * .82); g.drawImage(this.puff[n], cx - 260 * s, cy - 105 * s, 520 * s, 200 * s); };
    put(0, x, y, k, 1); put(1, this.w * .12 + this.t * .6 % (this.w * .3), this.horizon * .52, k * .7, .7); put(2, this.w * .93, this.horizon * .66, k * .62, .75); g.globalAlpha = 1;
  }
  sea(g, L, t, night) {
    const { w, sh, horizon } = this, foot = this.edge(w) + sh * .03, f = g.createLinearGradient(0, horizon, 0, foot); f.addColorStop(0, css(L.far)); f.addColorStop(.18, css(mix(L.far, L.near, .6))); f.addColorStop(.75, css(L.near)); f.addColorStop(1, css(mix(L.near, [150, 186, 172], .35 * (1 - night)))); g.fillStyle = f; g.fillRect(0, horizon, w, foot - horizon);
    const [sx] = night > .5 && this.moonAt ? this.moonAt : this.at('sun'), glow = night > .5 ? [214, 226, 240] : [255, 232, 190];
    for (let i = 0; i < 150; i++) {
      const k = (i / 150) ** 1.9, y = horizon + 1 + (foot - horizon) * k, z = .3 + 5 * k, q = lattice[(i * 37) & 4095] + .5, o = lattice[(i * 91 + 7) & 4095], x = ((q * w * 1.3 + t * (3 + 12 * k) * (i % 2 ? 1 : .6)) % (w * 1.3)) - w * .15, l = w * (.015 + .07 * k) * (1.2 + o), a = .5 + .5 * Math.sin(t * 1.1 + i * 2.4);
      const near = Math.exp(-(((x + l / 2 - sx) / (w * (.05 + .16 * k))) ** 2));
      g.fillStyle = near > .1 ? css(glow, a * near * .75) : i % 3 ? css(mix(L.near, [0, 20, 40], .4), .2 * a) : css(mix(L.far, [255, 255, 255], .3), .22 * a);
      g.beginPath(); g.ellipse(x + l / 2, y, l, .35 + z * .22, 0, 0, TAU); g.fill();
    }
  }
  surf(g, t, L) {
    const { w, sh } = this;
    for (let k = 0; k < 3; k++) {
      const u = (t * .075 + k / 3) % 1, off = -sh * (.055 * (1 - sm(0, .75, u)) - .012 * sm(.6, 1, u)), a = Math.sin(Math.min(1, u * 1.15) * Math.PI) ** .8;
      g.beginPath(); for (let x = -5; x <= w + 6; x += 7) { const y = this.edge(x) + off * (.4 + .8 * x / w) + Math.sin(x * .035 + k * 2 + t * .4) * 1.6 + Math.sin(x * .011 + k) * 3; if (x < 0) g.moveTo(x, y); else g.lineTo(x, y); }
      g.strokeStyle = css(mix([255, 255, 250], L.all, .45), .75 * a); g.lineWidth = 1 + 2.2 * u; g.stroke(); g.strokeStyle = css(mix([255, 255, 250], L.all, .5), .2 * a); g.lineWidth = 7 + 5 * u; g.stroke();
    }
  }

  // a colour, under the present light
  k(c, a = 1) { const L = this.lit; return css([c[0] * L[0] / 255, c[1] * L[1] / 255, c[2] * L[2] / 255], a); }
  shadow(g, x, y, r, s = .3) { const side = this.day < .84 ? -1 : 1; g.fillStyle = `rgba(44,38,72,${s * (1 - .4 * this.night)})`; g.beginPath(); g.ellipse(x + side * r * .55, y + r * .05, r * 1.35, r * .24, 0, 0, TAU); g.fill(); }

  gulls(g, t) {
    const [x, y] = this.at('gull'), one = (x, y, s, p) => { const f = Math.sin(t * 5 + p) * (Math.sin(t * .6 + p) > 0 ? .5 : .06); g.strokeStyle = this.k([250, 250, 246]); g.lineWidth = s * .16; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - s * 1.25, y - s * (.15 + f)); g.quadraticCurveTo(x - s * .55, y - s * (.55 + f * .4), x, y); g.quadraticCurveTo(x + s * .55, y - s * (.55 + f * .4), x + s * 1.25, y - s * (.15 + f)); g.stroke(); g.fillStyle = this.k([246, 246, 242]); g.beginPath(); g.ellipse(x, y + s * .04, s * .42, s * .13, .08, 0, TAU); g.fill(); g.fillStyle = this.k([80, 84, 96]); for (const e of [-1, 1]) { g.beginPath(); g.arc(x + e * s * 1.22, y - s * (.15 + f), s * .09, 0, TAU); g.fill(); } g.fillStyle = this.k([240, 180, 80]); g.beginPath(); g.arc(x + s * .44, y + s * .04, s * .06, 0, TAU); g.fill(); };
    this.lit = this.lit || [255, 255, 255]; one(x, y, this.sh * .033, 0); one(x + this.w * .3, y + this.sh * .07, this.sh * .012, 2); one(x + this.w * .36, y + this.sh * .05, this.sh * .01, 4);
  }
  houses(g, t, night) {
    const [x, y] = this.at('house'), s = this.sh * (this.tall ? .062 : .078), one = (x, y, s, roof) => {
      this.shadow(g, x, y, s * .9, .22);
      g.fillStyle = this.k([226, 208, 174]); g.beginPath(); g.moveTo(x - s * .72, y); g.lineTo(x - s * .7, y - s * .72); g.lineTo(x + s * .74, y - s * .72); g.lineTo(x + s * .76, y); g.fill();
      g.fillStyle = this.k([150, 128, 128], .6); g.fillRect(x - s * .72, y - s * .72, s * .5, s * .72);
      g.fillStyle = night > .3 ? css(mix([74, 56, 50], [255, 176, 88], night * .9)) : this.k([74, 56, 50]); g.beginPath(); g.moveTo(x + s * .12, y); g.lineTo(x + s * .12, y - s * .44); g.quadraticCurveTo(x + s * .3, y - s * .62, x + s * .46, y - s * .44); g.lineTo(x + s * .46, y); g.fill();
      g.fillStyle = this.k(roof); g.beginPath(); g.moveTo(x - s * 1.02, y - s * .56); g.quadraticCurveTo(x - s * .5, y - s * 1.1, x - s * .12, y - s * 1.62); g.lineTo(x + s * .2, y - s * 1.6); g.quadraticCurveTo(x + s * .56, y - s * 1.05, x + s * 1.02, y - s * .56); g.quadraticCurveTo(x, y - s * .68, x - s * 1.02, y - s * .56); g.fill();
      g.fillStyle = this.k([62, 50, 74], .38); g.beginPath(); g.moveTo(x - s * 1.02, y - s * .56); g.quadraticCurveTo(x - s * .5, y - s * 1.1, x - s * .12, y - s * 1.62); g.lineTo(x + s * .02, y - s * 1.61); g.quadraticCurveTo(x - s * .2, y - s, x - s * .22, y - s * .63); g.fill();
      g.strokeStyle = this.k([86, 62, 48], .4); g.lineWidth = Math.max(.6, s * .025); for (let k = -5; k <= 5; k++) { g.beginPath(); g.moveTo(x + k * s * .04 + s * .04, y - s * 1.56); g.quadraticCurveTo(x + k * s * .12, y - s * 1.1, x + k * s * .185, y - s * .63); g.stroke(); }
    };
    one(x - s * 2.1, y - s * .34, s * .7, [150, 116, 78]); one(x + s * 1.75, y - s * .02, s * .62, [138, 112, 84]); one(x, y, s, [176, 132, 82]);
    for (let i = 0; i < 6; i++) { const u = (t * .05 + i / 6) % 1; g.fillStyle = css(mix([232, 236, 234], this.lit, .5), .2 * (1 - u) * Math.min(1, u * 5)); g.beginPath(); g.arc(x + Math.sin(u * 5) * s * .15 + u * s * .8, y - s * 1.6 - u * s * 2.2, s * (.09 + u * .35), 0, TAU); g.fill(); }
  }
  oak(g, t) {
    const [x, y] = this.at('tree'), s = this.sh * (this.tall ? .15 : .2), sway = Math.sin(t * .7) * s * .012, by = y + s * .28;
    this.shadow(g, x, by, s * .34, .3); g.fillStyle = this.k([98, 74, 62]); g.beginPath(); g.moveTo(x - s * .07, by); g.quadraticCurveTo(x - s * .02, y - s * .2, x - s * .06 + sway, y - s * .5); g.lineTo(x + s * .06 + sway, y - s * .5); g.quadraticCurveTo(x + s * .04, y - s * .2, x + s * .1, by); g.fill();
    if (!this.leaves) { const r = dice(8); this.leaves = Array.from({ length: 260 }, () => { const a = r() * TAU, q = Math.sqrt(r()); return [Math.cos(a) * q * .43, Math.sin(a) * q * .36, .035 + r() * .05, r()]; }).sort((a, b) => b[1] - a[1] || 0); }
    for (const [u, v, q, c] of this.leaves) { const l = cl(.5 + u * .8 - v * 1.1 + (c - .5) * .5), col = mix([54, 78, 74], mix([104, 136, 84], [206, 204, 118], cl(l * 2 - 1)), cl(l * 1.7)); g.fillStyle = this.k(col, .92); g.beginPath(); g.ellipse(x + u * s * 1.25 + sway * (1.4 - v), y - s * .62 + v * s, q * s * 1.3, q * s, u, 0, TAU); g.fill(); }
  }
  wreck(g) {
    const [x, y] = this.at('boat'), s = this.sh * (this.tall ? .095 : .12); this.shadow(g, x, y + s * .34, s * .9, .3); g.save(); g.translate(x, y); g.rotate(-.13);
    g.fillStyle = this.k([70, 52, 50]); g.beginPath(); g.moveTo(-s * 1.12, -s * .2); g.quadraticCurveTo(-s * .2, s * .1, s * 1.18, -s * .42); g.quadraticCurveTo(s * .8, s * .36, s * .1, s * .4); g.quadraticCurveTo(-s * .9, s * .4, -s * 1.12, -s * .2); g.fill();
    g.fillStyle = this.k([150, 104, 74]); g.beginPath(); g.moveTo(-s * 1.12, -s * .2); g.quadraticCurveTo(-s * .2, s * .24, s * 1.18, -s * .42); g.quadraticCurveTo(s * .84, s * .3, s * .1, s * .38); g.quadraticCurveTo(-s * .86, s * .38, -s * 1.12, -s * .2); g.fill();
    g.strokeStyle = this.k([92, 62, 52], .8); g.lineWidth = s * .025; for (const q of [.1, .2]) { g.beginPath(); g.moveTo(-s * (1 - q), -s * (.1 - q * .9)); g.quadraticCurveTo(-s * .1, s * (.22 + q * .8), s * (1.06 - q * .5), -s * (.26 - q)); g.stroke(); }
    g.fillStyle = this.k([48, 36, 42]); g.beginPath(); g.moveTo(s * .02, s * .16); g.lineTo(s * .2, s * .06); g.lineTo(s * .3, s * .17); g.lineTo(s * .44, s * .1); g.lineTo(s * .4, s * .27); g.lineTo(s * .16, s * .31); g.fill();
    g.strokeStyle = this.k([196, 150, 104]); g.lineWidth = s * .05; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * 1.1, -s * .2); g.quadraticCurveTo(-s * .2, s * .16, s * 1.16, -s * .42); g.stroke();
    g.strokeStyle = this.k([122, 88, 66]); g.lineWidth = s * .06; g.beginPath(); g.moveTo(-s * .16, s * .04); g.lineTo(-s * .4, -s * .92); g.stroke(); g.fillStyle = this.k([226, 214, 188], .95); g.beginPath(); g.moveTo(-s * .39, -s * .88); g.quadraticCurveTo(s * .02, -s * .5, -s * .06, -s * .3); g.lineTo(-s * .17, -s * .4); g.lineTo(-s * .2, -s * .14); g.fill(); g.restore();
  }
  stone(g) {
    const [x, y] = this.at('stone'), s = this.sh * .05; this.shadow(g, x, y + s * .55, s, .34); g.fillStyle = this.k([140, 132, 134]); g.beginPath(); g.moveTo(x - s * 1.1, y + s * .55); g.quadraticCurveTo(x - s * 1.15, y - s * .3, x - s * .5, y - s * .62); g.quadraticCurveTo(x + s * .2, y - s * .95, x + s * .8, y - s * .3); g.quadraticCurveTo(x + s * 1.2, y + s * .2, x + s * 1.05, y + s * .55); g.fill();
    g.fillStyle = this.k([196, 186, 168]); g.beginPath(); g.moveTo(x - s * .3, y - s * .7); g.quadraticCurveTo(x + s * .3, y - s * .88, x + s * .8, y - s * .3); g.quadraticCurveTo(x + s * 1.16, y + s * .2, x + s * 1.04, y + s * .5); g.quadraticCurveTo(x + s * .5, y + s * .1, x - s * .3, y - s * .7); g.fill();
    g.fillStyle = this.k([92, 88, 112], .5); g.beginPath(); g.moveTo(x - s * 1.1, y + s * .55); g.quadraticCurveTo(x - s * 1.1, y - s * .1, x - s * .7, y - s * .48); g.quadraticCurveTo(x - s * .6, y + s * .2, x - s * .1, y + s * .55); g.fill();
    g.fillStyle = this.k([198, 176, 96], .6); for (const [u, v, r] of [[.2, -.3, .13], [.38, -.16, .08], [-.05, -.5, .07], [.62, .1, .1]]) { g.beginPath(); g.ellipse(x + u * s, y + v * s, r * s, r * s * .7, .4, 0, TAU); g.fill(); }
  }
  shell(g) {
    const [x, y] = this.at('shell'), s = this.sh * .021; this.shadow(g, x, y + s * .7, s, .3); g.fillStyle = this.k([244, 214, 196]); g.beginPath(); g.moveTo(x, y + s * .9); for (let k = 0; k <= 8; k++) { const a = Math.PI * (1.06 + .88 * k / 8), r = s * (k % 2 ? 1.22 : 1.36); g.lineTo(x + Math.cos(a) * r * 1.05, y + s * .3 + Math.sin(a) * r); } g.closePath(); g.fill();
    g.strokeStyle = this.k([196, 132, 118]); g.lineWidth = s * .11; for (let k = 1; k < 8; k += 1) { const a = Math.PI * (1.06 + .88 * k / 8); g.beginPath(); g.moveTo(x, y + s * .8); g.lineTo(x + Math.cos(a) * s * 1.15, y + s * .3 + Math.sin(a) * s * 1.12); g.stroke(); }
  }
  fish(g) {
    const [x, y] = this.at('fish'), s = this.sh * .03; this.shadow(g, x, y + s * .4, s * 1.1, .28);
    const one = (x, y, r) => { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = this.k([112, 138, 150]); g.beginPath(); g.moveTo(-s * 1.2, 0); g.quadraticCurveTo(-s * .3, -s * .62, s * .8, -s * .04); g.lineTo(s * 1.35, -s * .4); g.lineTo(s * 1.24, s * .06); g.lineTo(s * 1.35, s * .42); g.lineTo(s * .8, s * .06); g.quadraticCurveTo(-s * .3, s * .58, -s * 1.2, 0); g.fill(); g.fillStyle = this.k([222, 226, 216]); g.beginPath(); g.moveTo(-s * 1.16, s * .02); g.quadraticCurveTo(-s * .3, s * .06, s * .8, s * .03); g.quadraticCurveTo(-s * .3, s * .56, -s * 1.16, s * .02); g.fill(); g.fillStyle = this.k([24, 26, 40]); g.beginPath(); g.arc(-s * .84, -s * .1, s * .08, 0, TAU); g.fill(); g.strokeStyle = this.k([70, 92, 110], .7); g.lineWidth = s * .06; g.beginPath(); g.arc(-s * .85, 0, s * .32, -.9, .9); g.stroke(); g.restore(); };
    one(x + s * .5, y - s * .3, -.16); one(x, y + s * .16, .06);
  }
  flowers(g, t) {
    const [x, y] = this.at('flower'), s = this.sh * .032; for (const [u, v, q, c] of [[-.9, .1, .8, 0], [.1, -.4, 1, 1], [.9, .15, .85, 0], [-.3, .5, .7, 1], [.55, .7, .75, 1]]) { const px = x + u * s, by = y + s * (1.5 + v * .5), py = y + v * s, sw = Math.sin(t * 1.1 + u * 3) * s * .1; g.strokeStyle = this.k([84, 106, 66]); g.lineWidth = s * .08; g.beginPath(); g.moveTo(px, by); g.quadraticCurveTo(px, (by + py) / 2, px + sw, py); g.stroke(); g.fillStyle = this.k(c ? [226, 92, 78] : [240, 150, 92]); for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + u; g.beginPath(); g.ellipse(px + sw + Math.cos(a) * s * .27 * q, py + Math.sin(a) * s * .23 * q, s * .22 * q, s * .15 * q, a, 0, TAU); g.fill(); } g.fillStyle = this.k([250, 216, 120]); g.beginPath(); g.arc(px + sw, py, s * .14 * q, 0, TAU); g.fill(); }
  }
  reeds(g, t) { const [x, y] = this.at('reed'), s = this.sh * .12; for (let k = 0; k < 13; k++) { const u = (k * .618 % 1 - .5) * s * .8, l = s * (.7 + (k * .37 % 1) * .5), sw = Math.sin(t * .9 + k) * s * .03 + u * .2; g.strokeStyle = this.k(k % 3 ? [142, 150, 92] : [104, 122, 84]); g.lineWidth = s * .022; g.beginPath(); g.moveTo(x + u, y + s * .4); g.quadraticCurveTo(x + u, y, x + u + sw, y + s * .4 - l); g.stroke(); if (k % 2) { g.fillStyle = this.k([116, 78, 58]); g.beginPath(); g.ellipse(x + u + sw, y + s * .4 - l, s * .024, s * .085, .05, 0, TAU); g.fill(); } } }
  heron(g, t) {
    const [x, y] = this.at('heron'), s = this.sh * .09, n = Math.sin(t * .4) > .7 ? .05 : 0; g.strokeStyle = this.k([92, 84, 84]); g.lineWidth = s * .03; g.beginPath(); g.moveTo(x, y); g.lineTo(x - s * .02, y + s * .5); g.moveTo(x + s * .08, y); g.lineTo(x + s * .1, y + s * .5); g.stroke();
    g.fillStyle = this.k([138, 152, 168]); g.beginPath(); g.moveTo(x - s * .2, y - s * .14); g.quadraticCurveTo(x + s * .1, y - s * .3, x + s * .5, y + s * .12); g.quadraticCurveTo(x + s * .05, y + s * .16, x - s * .2, y - s * .14); g.fill(); g.strokeStyle = this.k([222, 226, 226]); g.lineWidth = s * .075; g.beginPath(); g.moveTo(x - s * .12, y - s * .08); g.bezierCurveTo(x - s * .42, y - s * .3, x - s * .02, y - s * .42, x - s * .2, y - s * (.62 - n)); g.stroke();
    g.fillStyle = this.k([228, 230, 228]); g.beginPath(); g.ellipse(x - s * .24, y - s * (.64 - n), s * .09, s * .055, 0, 0, TAU); g.fill(); g.fillStyle = this.k([226, 172, 84]); g.beginPath(); g.moveTo(x - s * .31, y - s * (.67 - n)); g.lineTo(x - s * .62, y - s * (.6 - n)); g.lineTo(x - s * .3, y - s * (.61 - n)); g.fill(); g.strokeStyle = this.k([44, 48, 66]); g.lineWidth = s * .025; g.beginPath(); g.moveTo(x - s * .28, y - s * (.67 - n)); g.lineTo(x - s * .02, y - s * (.64 - n)); g.stroke();
  }
  dog(g, t) {
    const [x, y] = this.at('dog'), s = this.sh * .06, w = Math.sin(t * 7) * (Math.sin(t * .35) > .2 ? .3 : 0), br = Math.sin(t * 2) * .012; this.shadow(g, x, y + s * .6, s * .8, .3);
    const A = [150, 112, 78], B = [108, 78, 62]; g.strokeStyle = this.k(A); g.lineCap = 'round'; g.lineWidth = s * .13; g.beginPath(); g.moveTo(x + s * .5, y + s * .44); g.quadraticCurveTo(x + s * .86, y + s * .34, x + s * (.92 + w * .3), y + s * (.02 - w * .2)); g.stroke();
    g.fillStyle = this.k(B); g.beginPath(); g.ellipse(x + s * .32, y + s * .36, s * .38, s * .27, 0, 0, TAU); g.fill(); g.fillStyle = this.k(A); g.beginPath(); g.moveTo(x - s * .32, y + s * .6); g.quadraticCurveTo(x - s * .4, y - s * .3, x - s * .06, y - s * .42); g.quadraticCurveTo(x + s * .3, y - s * .2, x + s * (.52 + br), y + s * .6); g.fill(); g.fillStyle = this.k([232, 214, 186]); g.beginPath(); g.ellipse(x - s * .2, y + s * .12, s * .12, s * .3, .1, 0, TAU); g.fill();
    g.strokeStyle = this.k(B); g.lineWidth = s * .11; g.beginPath(); g.moveTo(x - s * .02, y + s * .2); g.lineTo(x - s * .02, y + s * .57); g.stroke(); g.fillStyle = this.k(A); g.beginPath(); g.ellipse(x - s * .14, y - s * .56, s * .28, s * .24, 0, 0, TAU); g.fill(); g.fillStyle = this.k([224, 200, 168]); g.beginPath(); g.ellipse(x - s * .37, y - s * .48, s * .2, s * .12, .12, 0, TAU); g.fill(); g.fillStyle = this.k([34, 26, 34]); g.beginPath(); g.arc(x - s * .55, y - s * .52, s * .055, 0, TAU); g.arc(x - s * .25, y - s * .62, s * .038, 0, TAU); g.fill();
    g.fillStyle = this.k(B); g.beginPath(); g.moveTo(x - s * .08, y - s * .78); g.quadraticCurveTo(x + s * .22, y - s * .86, x + s * .16, y - s * .42); g.quadraticCurveTo(x + s * .02, y - s * .46, x - s * .08, y - s * .78); g.fill();
  }
  eagle(g, t) {
    const [x, y] = this.at('eagle'), s = this.sh * .05, f = Math.sin(t * .8) * .05; g.save(); g.translate(x, y); g.rotate(Math.sin(t * .13) * .18);
    g.fillStyle = this.k([84, 62, 54]); g.beginPath(); g.moveTo(0, -s * .1); g.quadraticCurveTo(-s * .6, -s * (.34 + f), -s * 1.3, -s * (.2 + f)); for (let k = 0; k < 5; k++) g.lineTo(-s * (1.42 - k * .1), -s * (.1 - k * .07 + f)), g.lineTo(-s * (1.22 - k * .1), -s * (.04 - k * .05 + f)); g.quadraticCurveTo(-s * .4, s * .14, 0, s * .16); g.quadraticCurveTo(s * .4, s * .14, s * .82, s * (.16 - f)); for (let k = 4; k >= 0; k--) g.lineTo(s * (1.22 - k * .1), -s * (.04 - k * .05 + f)), g.lineTo(s * (1.42 - k * .1), -s * (.1 - k * .07 + f)); g.lineTo(s * 1.3, -s * (.2 + f)); g.quadraticCurveTo(s * .6, -s * (.34 + f), 0, -s * .1); g.fill();
    g.beginPath(); g.ellipse(0, s * .06, s * .15, s * .34, 0, 0, TAU); g.fill(); g.fillStyle = this.k([236, 230, 214]); g.beginPath(); g.moveTo(-s * .07, s * .3); g.lineTo(-s * .2, s * .62); g.lineTo(s * .2, s * .62); g.lineTo(s * .07, s * .3); g.fill(); g.beginPath(); g.ellipse(0, -s * .27, s * .1, s * .14, 0, 0, TAU); g.fill(); g.fillStyle = this.k([236, 178, 74]); g.beginPath(); g.moveTo(-s * .05, -s * .38); g.lineTo(s * .02, -s * .5); g.lineTo(s * .06, -s * .37); g.fill(); g.restore();
  }
  owl(g, t) {
    const [x, y] = this.at('owl'), s = this.sh * .032, turn = Math.sin(t * .5) * s * .12, blink = (t * .2) % 1 < .04 ? .15 : 1; g.fillStyle = this.k([170, 134, 104]); g.beginPath(); g.ellipse(x, y + s * .3, s * .56, s * .82, 0, 0, TAU); g.fill(); g.fillStyle = this.k([232, 212, 180]); g.beginPath(); g.ellipse(x, y + s * .5, s * .34, s * .52, 0, 0, TAU); g.fill(); g.strokeStyle = this.k([130, 96, 80]); g.lineWidth = s * .07; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x, y + s * (.2 + k * .24), s * .16, .3, Math.PI - .3); g.stroke(); }
    g.fillStyle = this.k([190, 154, 120]); g.beginPath(); g.moveTo(x - s * .56, y - s * .95); g.quadraticCurveTo(x, y - s * .6, x + s * .56, y - s * .95); g.quadraticCurveTo(x + s * .72, y - s * .02, x, y + s * .06); g.quadraticCurveTo(x - s * .72, y - s * .02, x - s * .56, y - s * .95); g.fill(); for (const e of [-1, 1]) { g.fillStyle = 'rgba(255,214,110,.95)'; g.beginPath(); g.ellipse(x + e * s * .25 + turn, y - s * .42, s * .2, s * .2 * blink, 0, 0, TAU); g.fill(); g.fillStyle = '#1c1620'; g.beginPath(); g.ellipse(x + e * s * .25 + turn * 1.4, y - s * .42, s * .1, s * .1 * blink, 0, 0, TAU); g.fill(); } g.fillStyle = this.k([110, 80, 70]); g.beginPath(); g.moveTo(x + turn - s * .07, y - s * .3); g.lineTo(x + turn + s * .07, y - s * .3); g.lineTo(x + turn, y - s * .12); g.fill();
  }
  goat(g, t) {
    const [x, y] = this.at('goat'), s = this.sh * .055, chew = Math.sin(t * 5) * (Math.sin(t * .6) > -.2 ? .02 : 0), C = [232, 224, 208], D = [168, 150, 144]; this.shadow(g, x, y + s * .62, s * .75, .26);
    g.lineCap = 'round'; g.lineWidth = s * .11; for (const [u, c] of [[-.34, D], [.42, D], [-.22, C], [.54, C]]) { g.strokeStyle = this.k(c); g.beginPath(); g.moveTo(x + u * s, y + s * .1); g.lineTo(x + u * s, y + s * .56); g.stroke(); }
    g.fillStyle = this.k(C); g.beginPath(); g.moveTo(x - s * .5, y - s * .2); g.quadraticCurveTo(x + s * .1, y - s * .44, x + s * .66, y - s * .2); g.quadraticCurveTo(x + s * .78, y + s * .2, x + s * .5, y + s * .24); g.quadraticCurveTo(x, y + s * .36, x - s * .42, y + s * .2); g.fill(); g.beginPath(); g.moveTo(x + s * .66, y - s * .2); g.lineTo(x + s * .86, y - s * .38); g.lineTo(x + s * .72, y - s * .04); g.fill();
    g.beginPath(); g.moveTo(x - s * .5, y + s * .12); g.lineTo(x - s * .78, y - s * .5); g.lineTo(x - s * .5, y - s * .62); g.lineTo(x - s * .2, y - s * .2); g.fill(); g.beginPath(); g.ellipse(x - s * .82, y - s * (.52 - chew), s * .27, s * .15, .5 - .9, 0, TAU); g.fill(); g.fillStyle = this.k(D); g.beginPath(); g.moveTo(x - s * .9, y - s * .38); g.lineTo(x - s * .92, y - s * .12); g.lineTo(x - s * .76, y - s * .38); g.fill(); g.beginPath(); g.ellipse(x - s * .5, y - s * .6, s * .15, s * .055, .3, 0, TAU); g.fill(); g.strokeStyle = this.k([112, 92, 84]); g.lineWidth = s * .075; for (const u of [0, .09]) { g.beginPath(); g.moveTo(x - s * (.68 - u), y - s * .66); g.quadraticCurveTo(x - s * (.6 - u), y - s * 1.02, x - s * (.32 - u), y - s * .98); g.stroke(); } g.fillStyle = this.k([32, 26, 34]); g.beginPath(); g.arc(x - s * .82, y - s * .57, s * .035, 0, TAU); g.fill();
  }
  supper(g) {
    const { x, y, w, h } = this.mat(), { sorts, t } = this.tray, a = sm(.3, 1, this.room), in_ = h * .16; if (a <= 0) return;
    g.save(); g.globalAlpha = a;
    const edge = (o = 0) => { g.beginPath(); g.moveTo(x + in_ - o, y - o * .5); g.lineTo(x + w - in_ + o, y - o * .5); g.lineTo(x + w + o, y + h + o * .5); g.lineTo(x - o, y + h + o * .5); g.closePath(); };
    g.save(); g.translate(-3, 4); edge(1); g.fillStyle = 'rgba(52,40,66,.3)'; g.fill(); g.restore();
    const f = g.createLinearGradient(x, y, x + w, y + h); f.addColorStop(0, this.k([176, 146, 96])); f.addColorStop(1, this.k([214, 186, 130])); edge(); g.fillStyle = f; g.fill();
    g.save(); g.clip(); const rows = 9, cols = Math.round(w / (h / rows * 2.2));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const c = lattice[(j * 57 + i * 13) & 4095]; g.fillStyle = (i + j) % 2 ? this.k([120, 90, 62], .13 + c * .1) : this.k([246, 224, 172], .18 + c * .14); g.fillRect(x + i * w / cols, y + j * h / rows, w / cols - 1, h / rows - 1); }
    g.strokeStyle = this.k([136, 70, 56], .75); g.lineWidth = h * .03; for (const u of [.018, .982]) { g.beginPath(); g.moveTo(x + in_ + (w - 2 * in_) * u, y); g.lineTo(x + w * u, y + h); g.stroke(); } g.restore();
    g.strokeStyle = this.k([190, 160, 108]); g.lineWidth = 1.1; g.beginPath(); for (let k = 0; k <= 12; k++) { const u = k / 12, l = 4 + lattice[k * 7] * 3; for (const s of [0, 1]) { const ex = s ? x + w - in_ * (1 - u) : x + in_ * (1 - u); g.moveTo(ex, y + h * u); g.lineTo(ex + (s ? l : -l), y + h * u + lattice[k * 11 + s] * 3); } } g.stroke();
    // put down one after another
    sorts.forEach((s, k) => { const u = sm(0, .45, t - 1.1 - k * .4); if (!u) return; const [cx, cy] = this.at('kind' + k); g.globalAlpha = a * u; caught(g, s, cx, cy - (1 - u) * h * .7, Math.min(w / sorts.length * .86, h * 1.32), (c, q) => this.k(c, q)); });
    g.restore();
  }
  // things out of the wreck, lying where the water left them
  flotsam(g, k, t) { const [x, y] = this.at(k), s = this.sh * .032; this.shadow(g, x, y + s * .5, s * 1.1, .32); g.save(); g.translate(x, y); g.rotate(k === 'flute' ? .32 : k === 'pot' ? .5 : k === 'drum' ? -.16 : 0); GIFT[CI[k]](g, s, (c, a) => this.k(c, a), t); g.restore(); }

  fire(g, t, night) {
    const [x, y] = this.at('fire'), s = this.sh * (.045 + .014 * night); g.fillStyle = 'rgba(50,40,52,.45)'; g.beginPath(); g.ellipse(x, y + s * .35, s * 1.15, s * .3, 0, 0, TAU); g.fill();
    for (let k = 0; k < 9; k++) { const a = k * TAU / 9; if (Math.sin(a) > .2) continue; g.fillStyle = this.k([128, 118, 122]); g.beginPath(); g.ellipse(x + Math.cos(a) * s * 1.02, y + s * .36 + Math.sin(a) * s * .26, s * .2, s * .14, 0, 0, TAU); g.fill(); }
    g.strokeStyle = this.k([84, 58, 48]); g.lineWidth = s * .2; g.lineCap = 'round'; for (const [a, b] of [[-.7, .5], [.7, -.45], [-.2, .15]]) { g.beginPath(); g.moveTo(x + a * s, y + s * .4); g.lineTo(x + b * s, y - s * .02); g.stroke(); }
    const f = g.createRadialGradient(x, y - s * .4, 0, x, y - s * .4, s * 3.2); f.addColorStop(0, `rgba(255,176,86,${.3 + .24 * night})`); f.addColorStop(1, 'rgba(255,150,70,0)'); g.fillStyle = f; g.fillRect(x - s * 3.3, y - s * 3.7, s * 6.6, s * 6.6);
    for (const [q, c, l] of [[1, 'rgba(238,96,48,.9)', 1.9], [.7, 'rgba(255,158,66,.95)', 1.5], [.4, 'rgba(255,232,160,.95)', 1]]) for (let k = -1; k <= 1; k++) { const fl = 1 + .22 * Math.sin(t * 8 + k * 2.1 + q * 5) + .12 * Math.sin(t * 13.7 + k), hh = s * l * fl * (k ? .66 : 1), bx = x + k * s * .34 * q, sw = Math.sin(t * 5 + k) * s * .14; g.fillStyle = c; g.beginPath(); g.moveTo(bx - s * .36 * q, y + s * .3); g.bezierCurveTo(bx - s * .5 * q, y - hh * .3, bx - s * .05 + sw, y - hh * .5, bx + sw, y + s * .2 - hh); g.bezierCurveTo(bx + s * .12 + sw, y - hh * .4, bx + s * .52 * q, y - hh * .2, bx + s * .36 * q, y + s * .3); g.fill(); }
    for (let k = 0; k < 7; k++) { const u = (t * .3 + k * .37) % 1; g.fillStyle = `rgba(255,${190 - u * 90 | 0},90,${(1 - u) * (.35 + .5 * night)})`; g.beginPath(); g.arc(x + Math.sin(u * 7 + k * 2) * s * .5 * (.4 + u), y - s - u * s * 3.4, 1.2 * (1 - u * .5), 0, TAU); g.fill(); }
    for (let k = 0; k < 7; k++) { const u = (t * .08 + k / 7) % 1; g.fillStyle = css(mix([226, 228, 230], this.lit, .5), .12 * (1 - u) * Math.min(1, u * 5)); g.beginPath(); g.arc(x + Math.sin(u * 4 + k) * s * .3 + u * s * 1.6, y - s * 1.6 - u * s * 5, s * (.2 + u * .8), 0, TAU); g.fill(); }
  }

  // --- people ---------------------------------------------------------------------

  // p: { k: place, id, age, look: [x,y] or null, arm: [x,y] or null, nod, shake, talk, puzzled, glad, come: 0..1 }
  figure(g, p, dt, t, night) {
    const [px, py] = this.at('who' + p.k), r = p.dna || (p.dna = (() => { const q = dice(p.id * 7919 + 13); q(); q(); return Array.from({ length: 12 }, q); })());
    p.come = Math.min(1, (p.come ?? 0) + dt * .8);
    const ease = sm(0, 1, p.come), child = p.age < 15, old = p.age > 54, grown = child ? .52 + .3 * cl((p.age - 4) / 10) : old ? .93 : .97 + .06 * r[0];
    const s = this.u * grown, x = px + (1 - ease) * this.w * (p.k === 2 ? -.3 : .3) * (p.k ? 1 : -1.6), y = py + (p.come < 1 ? Math.abs(Math.sin(p.come * 16)) * -s * .012 : 0), breathe = Math.sin(t * 1.5 + p.id) * .004;
    for (const k of ['nod', 'shake', 'glad', 'puzzled']) p[k] = Math.max(0, (p[k] || 0) - dt * (k === 'nod' || k === 'shake' ? .75 : .32));
    p.talk = Math.max(0, (p.talk || 0) - dt);
    const aim = (p.look ? [(p.look[0] - x) / (this.w * .4), (p.look[1] - (y - s * .85)) / (this.sh * .4)] : [0, .16]).map((q) => Math.max(-1, Math.min(1, q)));
    p.eye = p.eye || [0, 0]; for (const k of [0, 1]) p.eye[k] += (aim[k] - p.eye[k]) * (1 - Math.exp(-dt * 6));
    p.reach = p.reach || 0; p.reach += ((p.arm ? 1 : 0) - p.reach) * (1 - Math.exp(-dt * 6)); if (p.arm) p.to = p.arm;
    const R = child ? .135 / grown * .78 : .083, hw = s * R, cloth = [[132, 66, 58], [62, 92, 104], [170, 124, 66], [92, 70, 108], [116, 98, 70], [70, 100, 84], [150, 88, 74]][Math.floor(r[1] * 7)], trim = [[226, 202, 150], [214, 120, 84], [232, 224, 204], [120, 156, 160]][Math.floor(r[2] * 4)], skin = mix([224, 178, 140], [136, 90, 66], r[3]), hair = old ? mix([232, 228, 220], [178, 172, 170], r[4]) : [[40, 30, 36], [66, 42, 34], [104, 64, 40], [48, 38, 46]][Math.floor(r[4] * 4)];
    const bend = old ? s * .05 : 0, sh0 = y - s * (.72 + breathe) + bend, hy0 = y - s * (.72 + breathe) - hw * 1.12 + bend * 1.2, look = p.eye[0];
    this.shadow(g, x, y, s * .2, .38);
    if (old) { g.strokeStyle = this.k([112, 82, 62]); g.lineWidth = s * .018; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - s * .235, y); g.quadraticCurveTo(x - s * .225, y - s * .4, x - s * .24, y - s * .74); g.stroke(); }
    // feet
    g.fillStyle = this.k(mix(skin, [60, 40, 50], .25)); for (const e of [-1, 1]) { g.beginPath(); g.ellipse(x + e * s * .055 + s * .01, y - s * .004, s * .042, s * .018, 0, 0, TAU); g.fill(); }
    // long hair falls behind
    const long = r[5] > .45; if (long) { g.fillStyle = this.k(mix(hair, [30, 24, 44], .25)); g.beginPath(); g.moveTo(x - hw * 1.02, hy0); g.quadraticCurveTo(x - hw * 1.35, hy0 + hw * 1.6, x - hw * .8, hy0 + hw * 2.3); g.lineTo(x + hw * .8, hy0 + hw * 2.3); g.quadraticCurveTo(x + hw * 1.35, hy0 + hw * 1.6, x + hw * 1.02, hy0); g.fill(); }
    // the cloak
    const top = s * (child ? .1 : .115), hem = s * (child ? .175 : .2), cape = () => { g.beginPath(); g.moveTo(x - top * .5, sh0 - s * .018); g.bezierCurveTo(x - top * 1.5, sh0 + s * .02, x - hem * .86, y - s * .3, x - hem, y - s * .055); g.quadraticCurveTo(x, y + s * .012, x + hem, y - s * .055); g.bezierCurveTo(x + hem * .86, y - s * .3, x + top * 1.5, sh0 + s * .02, x + top * .5, sh0 - s * .018); g.quadraticCurveTo(x, sh0 + s * .02, x - top * .5, sh0 - s * .018); g.closePath(); };
    const f = g.createLinearGradient(x - hem, 0, x + hem, 0); f.addColorStop(0, this.k(mix(cloth, [44, 38, 80], .5))); f.addColorStop(.55, this.k(cloth)); f.addColorStop(1, this.k(mix(cloth, [255, 226, 172], .38)));
    const arm = () => {
      if (p.reach < .02 || !p.to) return; const side = p.to[0] < x ? -1 : 1, ax = x + side * top * .62, ay = sh0 + s * .062, a = Math.atan2(p.to[1] - ay, p.to[0] - ax), rest = side > 0 ? 1.25 : Math.PI - 1.25, da = ((a - rest + Math.PI * 3) % TAU) - Math.PI, th = rest + da * p.reach, l = s * .3 * (.6 + .4 * p.reach), hx = ax + Math.cos(th) * l, hy = ay + Math.sin(th) * l, nx = -Math.sin(th), ny = Math.cos(th);
      g.fillStyle = this.k(mix(cloth, [44, 38, 80], side < 0 ? .3 : .08)); g.beginPath(); g.moveTo(ax - nx * s * .045, ay - ny * s * .045); g.lineTo(hx - nx * s * .034, hy - ny * s * .034); g.lineTo(hx + nx * s * .046, hy + ny * s * .046); g.lineTo(ax + nx * s * .06, ay + ny * s * .06); g.fill(); g.beginPath(); g.arc(ax + nx * s * .0075, ay + ny * s * .0075, s * .0525, 0, TAU); g.fill();
      g.strokeStyle = this.k(trim); g.lineWidth = s * .014; g.beginPath(); g.moveTo(hx - nx * s * .034, hy - ny * s * .034); g.lineTo(hx + nx * s * .046, hy + ny * s * .046); g.stroke();
      g.strokeStyle = this.k(skin); g.lineCap = 'round'; g.lineWidth = s * .032; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + Math.cos(th) * s * .035, hy + Math.sin(th) * s * .035); g.stroke(); g.lineWidth = s * .014; g.beginPath(); g.moveTo(hx + Math.cos(th) * s * .03, hy + Math.sin(th) * s * .03); g.lineTo(hx + Math.cos(th) * s * .078, hy + Math.sin(th) * s * .078); g.stroke();
    };
    const behind = p.to && p.to[0] < x; if (behind) arm();
    cape(); g.fillStyle = f; g.fill(); g.save(); g.clip();
    g.lineCap = 'round'; for (let k = 0; k < 7; k++) { const u = (k + .5) / 7 * 2 - 1 + (r[6] - .5) * .1; g.strokeStyle = k % 2 ? this.k([255, 232, 190], .13) : this.k([40, 30, 70], .22); g.lineWidth = s * (.008 + .008 * r[7 + k % 4]); g.beginPath(); g.moveTo(x + u * top * .8, sh0 + s * .06); g.quadraticCurveTo(x + u * hem * .7, y - s * .35, x + u * hem * 1.02, y); g.stroke(); }
    // a woven border
    const hemY = (u) => y - s * .055 + (1 - u * u) * s * .034; g.strokeStyle = this.k(trim, .9); g.lineWidth = s * .011; for (const o of [.03, .085]) { g.beginPath(); for (let u = -1; u <= 1.01; u += .1) g.lineTo(x + u * hem, hemY(u) - s * o); g.stroke(); } g.lineWidth = s * .009; g.beginPath(); for (let k = 0; k <= 22; k++) { const u = k / 11 - 1; g.lineTo(x + u * hem, hemY(u) - s * (k % 2 ? .042 : .073)); } g.stroke(); g.restore();
    if (r[8] > .4) { g.strokeStyle = this.k(trim); g.lineWidth = s * .012; g.beginPath(); g.arc(x, sh0 - s * .03, top * .82, .5, Math.PI - .5); g.stroke(); g.fillStyle = this.k([246, 236, 214]); g.beginPath(); g.arc(x, sh0 - s * .03 + top * .82, s * .013, 0, TAU); g.fill(); }
    if (!behind) arm();
    // the head
    const nod = Math.sin(p.nod * 13) * hw * .13 * Math.min(1, p.nod * 2), turn = Math.sin(p.shake * 15) * .75 * Math.min(1, p.shake * 2), lean = p.puzzled > 0 ? .16 * Math.min(1, p.puzzled * 2) : 0, fx = Math.max(-1, Math.min(1, look + turn)), fy = p.eye[1];
    g.fillStyle = this.k(mix(skin, [70, 44, 60], .35)); g.fillRect(x - hw * .3, hy0 + hw * .5, hw * .6, hw * .85);
    g.save(); g.translate(x, hy0 + hw + nod); g.rotate(lean + look * .05); g.translate(0, -hw);
    const q = g.createLinearGradient(-hw, 0, hw, 0); q.addColorStop(0, this.k(mix(skin, [80, 50, 84], .36))); q.addColorStop(.6, this.k(skin)); q.addColorStop(1, this.k(mix(skin, [255, 232, 190], .35)));
    g.fillStyle = q; g.beginPath(); g.moveTo(-hw * .92, -hw * .2); g.bezierCurveTo(-hw * .95, hw * .62, -hw * .42, hw * 1.12, fx * hw * .1, hw * 1.12); g.bezierCurveTo(hw * .42, hw * 1.12, hw * .95, hw * .62, hw * .92, -hw * .2); g.bezierCurveTo(hw * .9, -hw * 1.2, -hw * .9, -hw * 1.2, -hw * .92, -hw * .2); g.fill();
    const mx = fx * hw * .38, my = fy * hw * .2, blink = (t * .27 + r[9] * 5) % 1 < .022 ? .12 : 1, wide = 1 - Math.abs(fx) * .28;
    g.fillStyle = 'rgba(30,20,32,.92)'; for (const e of [-1, 1]) { const ex = mx + e * hw * .36 * wide; g.beginPath(); g.ellipse(ex, my + hw * .06, hw * .078, hw * .105 * blink * (p.glad > .1 ? .6 : 1), 0, 0, TAU); g.fill(); }
    if (blink === 1) { g.fillStyle = 'rgba(255,250,240,.8)'; for (const e of [-1, 1]) { g.beginPath(); g.arc(mx + e * hw * .36 * wide + hw * .026, my + hw * .02, hw * .024, 0, TAU); g.fill(); } }
    g.strokeStyle = this.k(mix(hair, [60, 40, 50], .3)); g.lineWidth = hw * .075; g.lineCap = 'round'; for (const e of [-1, 1]) { const up = p.puzzled > 0 ? (e > 0 ? .13 : -.02) : p.glad > .1 ? .07 : 0; g.beginPath(); g.moveTo(mx + e * hw * .23 * wide, my - hw * (.19 + up)); g.quadraticCurveTo(mx + e * hw * .37 * wide, my - hw * (.29 + up), mx + e * hw * .53 * wide, my - hw * (.2 + up)); g.stroke(); }
    g.strokeStyle = this.k(mix(skin, [70, 36, 50], .5), .8); g.lineWidth = hw * .055; g.beginPath(); g.moveTo(mx * 1.18 + hw * .02, my + hw * .14); g.quadraticCurveTo(mx * 1.18 + hw * (.12 * (fx < 0 ? -1 : 1)), my + hw * .37, mx * 1.18 - hw * .02, my + hw * .39); g.stroke();
    const open = p.talk > 0 ? .5 + .5 * Math.sin(t * 19) * Math.sin(t * 11.3) : 0, my2 = my + hw * .66, smile = Math.min(1, p.glad * 2) * .12; g.fillStyle = 'rgba(96,34,40,.95)'; g.strokeStyle = 'rgba(110,48,48,.9)'; g.lineWidth = hw * .06;
    if (open > .05) { g.beginPath(); g.ellipse(mx, my2, hw * (.15 - .03 * open), hw * (.03 + .11 * open), 0, 0, TAU); g.fill(); } else { g.beginPath(); g.moveTo(mx - hw * .18, my2 - hw * smile * .6); g.quadraticCurveTo(mx, my2 + hw * (.03 + smile), mx + hw * .18, my2 - hw * smile * .6); g.stroke(); }
    if (old && r[5] <= .45) { g.fillStyle = this.k(hair); g.beginPath(); g.moveTo(-hw * .84, hw * .2); g.quadraticCurveTo(-hw * .7, hw * 1.7, mx * .6, hw * 1.75); g.quadraticCurveTo(hw * .7, hw * 1.7, hw * .84, hw * .2); g.quadraticCurveTo(hw * .62, hw * .62, mx + hw * .3, my2 - hw * .15); g.quadraticCurveTo(mx, my2 - hw * .24, mx - hw * .3, my2 - hw * .15); g.quadraticCurveTo(-hw * .62, hw * .62, -hw * .84, hw * .2); g.fill(); g.strokeStyle = 'rgba(110,48,48,.9)'; g.beginPath(); g.moveTo(mx - hw * .13, my2 + hw * .04); g.lineTo(mx + hw * .13, my2 + hw * .04); g.stroke(); }
    if (old) { g.strokeStyle = this.k(mix(skin, [70, 40, 60], .5), .45); g.lineWidth = hw * .035; for (const e of [-1, 1]) { g.beginPath(); g.moveTo(mx + e * hw * .56, my + hw * .16); g.lineTo(mx + e * hw * .68, my + hw * .24); g.moveTo(mx + e * hw * .26, my + hw * .42); g.quadraticCurveTo(mx + e * hw * .36, my + hw * .52, mx + e * hw * .33, my + hw * .64); g.stroke(); } }
    // hair
    const hg = g.createLinearGradient(-hw, 0, hw, 0); hg.addColorStop(0, this.k(mix(hair, [30, 26, 60], .3))); hg.addColorStop(1, this.k(mix(hair, [255, 220, 170], .28))); g.fillStyle = hg; g.beginPath(); g.moveTo(-hw * 1.02, hw * (long ? .55 : .1)); g.bezierCurveTo(-hw * 1.22, -hw * 1.35, hw * 1.22, -hw * 1.35, hw * 1.02, hw * (long ? .55 : .1)); g.quadraticCurveTo(hw * .92, -hw * .2, hw * .62 + mx * .5, -hw * .42 + my * .4); g.quadraticCurveTo(mx + (r[10] - .5) * hw * .6, -hw * (.66 - r[11] * .22) + my * .4, -hw * .62 + mx * .5, -hw * .42 + my * .4); g.quadraticCurveTo(-hw * .92, -hw * .2, -hw * 1.02, hw * (long ? .55 : .1)); g.fill();
    if (!long && r[10] > .55 && !child) { g.beginPath(); g.arc(-look * hw * .2, -hw * 1.08, hw * .34, 0, TAU); g.fill(); }
    if (r[8] <= .4 || child) { g.strokeStyle = this.k(trim); g.lineWidth = hw * .11; g.beginPath(); g.moveTo(-hw * .98, -hw * .24); g.quadraticCurveTo(mx * .4, -hw * (.62 - my / hw * .4), hw * .98, -hw * .24); g.stroke(); }
    g.restore();
    p.head = [x, hy0 - hw * 1.3]; p.box = [x - hem, hy0 - hw * 1.2, hem * 2, y - hy0 + hw * 1.2]; void night;
  }

  // Your own arm, held out towards whatever you have chosen.
  pointing(g, dt) {
    const m = this.mine; m.t = Math.min(1, (m.t || 0) + dt * 2.6); const [tx, ty] = this.spot(m.k), x0 = this.w * .5 + this.u * .45, y0 = this.h + 30, a = Math.atan2(ty - y0, tx - x0), far = Math.hypot(tx - x0, ty - y0), l = Math.min(far - this.size(m.k) * .8 - this.u * .22, this.foot + this.u * .52) * sm(0, 1, m.t) + Math.sin(this.t * 1.4) * 2, s = this.u * .1, hx = x0 + Math.cos(a) * l, hy = y0 + Math.sin(a) * l; if (l < 20) return;
    g.save(); g.translate(hx, hy); g.rotate(a); g.lineCap = 'round'; const f = g.createLinearGradient(0, -s, 0, s); f.addColorStop(0, this.k([116, 132, 138])); f.addColorStop(1, this.k([52, 64, 80])); g.fillStyle = f; g.beginPath(); g.moveTo(0, -s * .5); g.lineTo(-l - 60, -s * 1.5); g.lineTo(-l - 60, s * 1.7); g.lineTo(0, s * .62); g.fill(); g.strokeStyle = this.k([210, 196, 164]); g.lineWidth = s * .16; g.beginPath(); g.moveTo(0, -s * .5); g.lineTo(0, s * .62); g.stroke();
    g.fillStyle = this.k([214, 164, 126]); g.beginPath(); g.ellipse(s * .55, s * .06, s * .62, s * .46, 0, 0, TAU); g.fill(); g.strokeStyle = this.k([214, 164, 126]); g.lineWidth = s * .3; g.beginPath(); g.moveTo(s * .8, -s * .2); g.lineTo(s * 1.85, -s * .22); g.stroke(); g.strokeStyle = this.k([176, 122, 98]); g.lineWidth = s * .24; for (const q of [.08, .3]) { g.beginPath(); g.moveTo(s * 1.02, s * q); g.quadraticCurveTo(s * 1.24, s * (q + .04), s * .9, s * (q + .1)); g.stroke(); } g.restore();
  }

  // The thing you still have with you, in your own two hands at the foot of the picture.
  holding(g, t) {
    const { c, up } = this.held, x = this.w * (this.tall ? .5 : .5), y = this.sh * (this.tall ? .985 : .97) - Math.sin(t * 1.2) * 2 + (1 - (up ?? 1)) * 80, s = this.sh * .075; if (this.held.up === undefined) this.held.up = 0; this.held.up = Math.min(1, this.held.up + .03);
    const f = g.createRadialGradient(x, y - s * .4, 0, x, y - s * .4, s * 2.6); f.addColorStop(0, 'rgba(255,206,140,.5)'); f.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = f; g.fillRect(x - s * 3, y - s * 3.4, s * 6, s * 6);
    this.lit = mix(this.lit, [255, 236, 206], .75); g.save(); g.translate(x, y); GIFT[c] && GIFT[c](g, s, (q, a) => this.k(q, a), t);
    const skin = [198, 148, 112]; for (const e of [-1, 1]) { g.save(); g.scale(e, 1); const sl = g.createLinearGradient(s, 0, s * 2.6, s * 1.6); sl.addColorStop(0, this.k([92, 108, 118])); sl.addColorStop(1, this.k([44, 54, 70])); g.fillStyle = sl; g.beginPath(); g.moveTo(s * .92, s * .62); g.quadraticCurveTo(s * 1.5, s * 1.6, s * 1.7, s * 4); g.lineTo(s * 4.2, s * 4); g.quadraticCurveTo(s * 3, s * 1.1, s * 1.42, s * .08); g.closePath(); g.fill(); g.fillStyle = this.k(skin); g.beginPath(); g.ellipse(s * .98, s * .3, s * .42, s * .25, .5, 0, TAU); g.fill(); g.strokeStyle = this.k(skin); g.lineWidth = s * .15; g.lineCap = 'round'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(s * .9, s * (.12 + k * .1)); g.quadraticCurveTo(s * .62, s * (.02 + k * .12), s * .5, s * (.12 + k * .11)); g.stroke(); } g.restore(); }
    g.restore();
  }

  // --- what somebody takes you to mean -------------------------------------------------
  // A small picture over their head, cut from the scene itself; or only dots.
  think(who, k, life = 3) { this.thoughts = this.thoughts.filter((b) => b.who !== who); if (life) this.thoughts.push({ who, k, life, t: 0, pic: null }); }
  sketch(b) {
    const [x, y] = this.spot(b.k), r = this.size(b.k) * (b.k === 'sea' ? .6 : .95), c = b.pic = document.createElement('canvas'), { d } = this; c.width = c.height = 160;
    const q = c.getContext('2d'); q.fillStyle = css(light(this.day).foot); q.fillRect(0, 0, 160, 160); q.drawImage(this.c, (x - r) * d, (y - r) * d, r * 2 * d, r * 2 * d, 0, 0, 160, 160);
  }
  bubbles(g, dt) {
    this.thoughts = this.thoughts.filter((b) => (b.t += dt) < b.life);
    for (const b of this.thoughts) {
      const p = this.people.find((q) => q.k === b.who); if (!p || !p.head) continue;
      const a = Math.min(1, b.t * 4, (b.life - b.t) * 2.5), r = this.u * .17 * (.7 + .3 * sm(0, .3, b.t)), side = p.k === 0 ? -1 : 1, x = Math.max(r + 6, Math.min(this.w - r - 6, p.head[0] + side * this.u * .2)), y = p.head[1] - this.u * .43 + Math.sin(this.t * 1.3) * 1.5;
      g.globalAlpha = a; g.fillStyle = 'rgba(250,244,228,.95)'; for (const [u, v, z] of [[.17, .02, .026], [.235, -.12, .034]]) { g.beginPath(); g.arc(p.head[0] + side * this.u * u, p.head[1] + this.u * v, this.u * z, 0, TAU); g.fill(); }
      g.beginPath(); g.arc(x, y, r + 3, 0, TAU); g.fill();
      if (b.pic) { g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.drawImage(b.pic, x - r, y - r, r * 2, r * 2); g.restore(); } else { g.fillStyle = '#5d6a70'; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + (k - 1) * r * .42, y + Math.sin(this.t * 4 - k) * r * .07, r * .1, 0, TAU); g.fill(); } }
    }
    g.globalAlpha = 1;
  }
  // Your turn: a small light on each thing in turn, and a ring under the pointer.
  inviting(g) {
    if (!this.invite) return; const all = this.things();
    all.forEach((k, i) => { const a = Math.max(0, Math.sin((this.t * .5 - i / all.length) * TAU)) ** 6; if (a < .03) return; const [x, y] = this.spot(k), r = 11 + 5 * a, f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(255,248,226,${.95 * a})`); f.addColorStop(.35, `rgba(255,226,170,${.5 * a})`); f.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); });
    if (this.hover) { const [x, y] = this.spot(this.hover), r = this.size(this.hover); g.strokeStyle = 'rgba(255,248,230,.75)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, r * 1.08, r * .95, 0, 0, TAU); g.stroke(); }
  }

  // --- words on the air, and rings round things --------------------------------------

  spot(k) { return typeof k === 'string' && k.startsWith('who') ? (() => { const p = this.people.find((q) => 'who' + q.k === k); return p && p.head ? [p.head[0], p.head[1] + this.u * .2] : this.at(k); })() : k === 'moon' && this.moonAt ? this.moonAt : (([x, y]) => [x, y - this.sh * (MIDDLE[k] || 0)])(this.at(k)); }
  size(k) { return k.startsWith('kind') ? Math.min(this.mat().w / this.laid * .49, this.mat().h * .62) : k.startsWith('who') ? this.u * .3 : SPAN[k] * this.sh * .5; }
  ringAll(color, life = 3) { this.marks = this.things().map((k) => ({ k, color, t: 0, life })); }
  ring(k, color = '#fff4dc', life = 3) { this.marks = this.marks.filter((m) => m.color !== color); if (k) this.marks.push({ k, color, t: 0, life }); }
  word(text, at, { color = '#fff', big = 1, life = 2.6, id = '' } = {}) { this.words = (this.words || []).filter((w) => (w.id !== id || w.t > .8) && w.at !== at); this.words.push({ text, at, color, big, life, id, t: 0 }); }

  writing(g, dt) {
    g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    this.inviting(g); this.bubbles(g, dt);
    this.marks = this.marks.filter((m) => (m.t += dt) < m.life);
    for (const m of this.marks) {
      const [x, y] = this.spot(m.k), r = this.size(m.k), a = Math.min(1, m.life - m.t), u = sm(0, .55, m.t);
      for (const [st, lw] of [['rgba(16,30,40,.35)', 4], [m.color, 1.9]]) { g.globalAlpha = a; g.strokeStyle = st; g.lineWidth = lw; g.beginPath(); for (let k = 0; k <= 60 * u; k++) { const q = -1.9 + k / 60 * (TAU + .35), w = 1 + .035 * Math.sin(q * 2 + 1) + k * .0009; g.lineTo(x + Math.cos(q) * r * w * 1.08, y + Math.sin(q) * r * w * .95); } g.stroke(); }
    }
    const put = (text, x, y, size, color, a) => { g.globalAlpha = a; g.font = `italic ${size}px ${FONT}`; const w = g.measureText(text).width / 2 + 10; x = Math.max(w, Math.min(this.w - w, x)); g.strokeStyle = 'rgba(14,30,38,.62)'; g.lineWidth = size * .19; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y); };
    const now = this.things(), fit = (text, size, room) => { g.font = `italic ${size}px ${FONT}`; return Math.max(12, Math.min(size, size * room / g.measureText(text).width)); };
    for (const [k, l] of this.labels) if (now.includes(k) && k.startsWith('kind') && !this.hush) { l.t = Math.min(1, (l.t || 0) + dt); const m = this.mat(), room = m.w / this.tray.sorts.length - 8; put(l.text, this.at(k)[0], m.y + m.h * .95, fit(l.text, 21, room), l.sure ? '#ffe9c4' : '#f1ede0', l.t); }
    for (const [k, l] of this.labels) if (now.includes(k) && !k.startsWith('kind') && !this.hush) { l.t = Math.min(1, (l.t || 0) + dt); const [x, y] = this.spot(k); put(l.text, x, Math.min(this.sh - 6, y + this.size(k) * .95 + 8), l.sure ? 19 : 17, l.sure ? '#ffe9c4' : '#dfe6e0', (l.sure ? 1 : .72) * l.t); }
    this.words = (this.words || []).filter((w) => (w.t += dt) < w.life);
    for (const w of this.words) { const u = w.t / w.life, [x, y] = typeof w.at === 'string' ? (w.at.startsWith('who') ? (this.people.find((q) => 'who' + q.k === w.at) || {}).head || this.at(w.at) : this.spot(w.at)) : w.at; put(w.text, x, Math.max(44, y - 12 - 16 * (1 - (1 - u) ** 2)), (this.tall ? 32 : 36) * w.big, w.color, Math.min(1, w.t * 5, (w.life - w.t) * 2)); }
    g.globalAlpha = 1;
  }

  // What did you point at? Small things win over the big ones behind them.
  hit(x, y, people = false) {
    if (y > this.sh + 12) return null;
    let best = null, b = 1.25;
    for (const k of this.things()) { const [a, c] = this.spot(k), r = Math.max(26, this.size(k)), q = Math.hypot(x - a, y - c) / r; if (q < 1.25 && q * (r / 60 + .5) < b) { b = q * (r / 60 + .5); best = k; } }
    if (people) for (const p of this.people) if (p.box && x > p.box[0] && x < p.box[0] + p.box[2] && y > p.box[1] && y < p.box[1] + p.box[3]) return best && b < .5 ? best : 'who' + p.k;
    if (!best && !this.tray) { if (y > this.horizon && y < this.edge(x) - 4 && x > this.w * .35) return 'sea'; if (this.peak && y < this.horizon && y > this.peak[1] && Math.abs(x - this.peak[0]) < this.w * .2) return 'mountain'; }
    return best;
  }
}

const GIFT = {
  [CI.flute](g, s, k) { g.save(); g.rotate(-.12); const f = g.createLinearGradient(0, -s * .2, 0, s * .1); f.addColorStop(0, k([240, 214, 158])); f.addColorStop(1, k([150, 104, 72])); g.fillStyle = f; g.fillRect(-s * 1.7, -s * .14, s * 3.4, s * .26); g.fillStyle = k([70, 46, 42]); for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(-s * .9 + i * s * .36, -s * .04, s * .055, s * .045, 0, 0, TAU); g.fill(); } g.beginPath(); g.ellipse(-s * 1.42, -s * .05, s * .09, s * .05, 0, 0, TAU); g.fill(); g.fillStyle = k([190, 84, 62]); for (const x of [-1.2, 1.3, 1.42]) g.fillRect(s * x, -s * .15, s * .07, s * .28); g.restore(); },
  [CI.lamp](g, s, k, t) { g.fillStyle = k([176, 104, 72]); g.beginPath(); g.moveTo(-s * .8, -s * .1); g.quadraticCurveTo(-s * .6, s * .4, 0, s * .4); g.quadraticCurveTo(s * .6, s * .4, s * .75, 0); g.lineTo(s * 1.12, -s * .22); g.quadraticCurveTo(s * .7, -s * .28, s * .4, -s * .2); g.quadraticCurveTo(-s * .2, -s * .34, -s * .8, -s * .1); g.fill(); g.fillStyle = k([84, 48, 46]); g.beginPath(); g.ellipse(-s * .1, -s * .19, s * .3, s * .075, 0, 0, TAU); g.fill(); const f = 1 + .12 * Math.sin(t * 9); g.fillStyle = 'rgba(255,170,70,.95)'; g.beginPath(); g.moveTo(s * .94, -s * .22); g.quadraticCurveTo(s * .82, -s * .5, s * 1.04, -s * .86 * f); g.quadraticCurveTo(s * 1.24, -s * .46, s * 1.1, -s * .22); g.fill(); g.fillStyle = 'rgba(255,240,190,.95)'; g.beginPath(); g.ellipse(s * 1.03, -s * .36, s * .06, s * .14, 0, 0, TAU); g.fill(); },
  [CI.drum](g, s, k) { const f = g.createLinearGradient(-s, 0, s, 0); f.addColorStop(0, k([96, 58, 58])); f.addColorStop(1, k([196, 130, 86])); g.fillStyle = f; g.beginPath(); g.moveTo(-s * .95, -s * .5); g.lineTo(-s * .8, s * .3); g.quadraticCurveTo(0, s * .62, s * .8, s * .3); g.lineTo(s * .95, -s * .5); g.fill(); g.strokeStyle = k([236, 214, 170]); g.lineWidth = s * .045; g.beginPath(); for (let i = 0; i <= 10; i++) { const u = i / 5 - 1; g.lineTo(u * s * (i % 2 ? .8 : .93), (i % 2 ? .33 : -.4) * s + (1 - u * u) * s * .16); } g.stroke(); g.fillStyle = k([238, 220, 186]); g.beginPath(); g.ellipse(0, -s * .5, s * .95, s * .28, 0, 0, TAU); g.fill(); g.strokeStyle = k([150, 86, 62]); g.lineWidth = s * .05; g.stroke(); },
  [CI.pot](g, s, k) { const f = g.createLinearGradient(-s, 0, s, 0); f.addColorStop(0, k([110, 60, 58])); f.addColorStop(.7, k([204, 128, 88])); f.addColorStop(1, k([236, 182, 130])); g.fillStyle = f; g.beginPath(); g.moveTo(-s * .5, -s * .9); g.quadraticCurveTo(-s * .4, -s * .66, -s * .8, -s * .3); g.bezierCurveTo(-s * 1.05, s * .15, -s * .5, s * .5, 0, s * .5); g.bezierCurveTo(s * .5, s * .5, s * 1.05, s * .15, s * .8, -s * .3); g.quadraticCurveTo(s * .4, -s * .66, s * .5, -s * .9); g.fill(); g.fillStyle = k([66, 38, 42]); g.beginPath(); g.ellipse(0, -s * .9, s * .5, s * .13, 0, 0, TAU); g.fill(); g.strokeStyle = k([244, 224, 188]); g.lineWidth = s * .05; g.beginPath(); for (let i = 0; i <= 16; i++) { const u = i / 8 - 1; g.lineTo(u * s * .86, -s * (.12 + (i % 2) * .15) + (1 - u * u) * s * .1); } g.stroke(); },
  [CI.rope](g, s, k) { for (let i = 0; i < 5; i++) { g.strokeStyle = k(i % 2 ? [214, 184, 128] : [186, 150, 100]); g.lineWidth = s * .17; g.beginPath(); g.ellipse(0, -s * .02 - i * s * .1, s * (.86 - i * .03), s * .32, 0, 0, TAU); g.stroke(); } g.strokeStyle = k([120, 88, 64], .6); g.lineWidth = s * .025; for (let a = 0; a < TAU; a += .22) { g.beginPath(); g.moveTo(Math.cos(a) * s * .78, -s * .4 + Math.sin(a) * s * .26); g.lineTo(Math.cos(a + .1) * s * .92, -s * .4 + Math.sin(a + .1) * s * .38); g.stroke(); } },
};
