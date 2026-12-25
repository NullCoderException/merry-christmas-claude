// The island as it is lived on: smoke, footpaths, boats, words in the air.

import { W, H } from '../sim/world.js';
import { S, PW, PH, project } from './terrain.js';
import { tint, pale, rgb } from './color.js';
import { draw as drawSort } from './sorts.js';

const INK = 'rgba(12,30,36,', LIGHT = 'rgba(240,246,238,';
const FONT = '"Isogloss Serif", "Gentium Book Plus", "Charis SIL", Georgia, serif';

export class IslandMap {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.cam = { x: PW / 2, y: PH / 2, z: 1 };
    this.pad = { l: 0, r: 0, t: 0, b: 0 };
    this.floats = [];
    this.walkers = [];
    this.hits = [];
    this.wash = document.createElement('canvas');
    this.wash.width = PW / 2; this.wash.height = PH / 2;
    this.washKey = '';
    this.gestures();
  }

  setWorld(island, history, painted) {
    this.island = island; this.h = history; this.painted = painted;
    this.floats = []; this.walkers = []; this.washKey = ''; this.lines = [];
    const w = island.world;
    let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0;
    for (let i = 0; i < W * H; i++) if (w.h[i] > 0) { const p = project(i % W, (i / W) | 0, w.h[i]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    this.box = [x0, y0, x1, y1];
    this.spots = w.sites.map((s) => { const p = project(s.x, s.y, painted.hAt(s.x, s.y)); return { x: p[0], y: p[1], huts: huts(s, painted.hAt) }; });
    this.fields = island.travel.fields; // on foot, before boats: whose valley is whose
    this.fit();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    this.w = r.width; this.hgt = r.height; this.d = d;
    this.canvas.width = Math.round(r.width * d); this.canvas.height = Math.round(r.height * d);
  }

  fit(now = true) {
    if (!this.box) return;
    const [x0, y0, x1, y1] = this.box, p = this.pad;
    const fw = Math.max(200, this.w - p.l - p.r), fh = Math.max(160, this.hgt - p.t - p.b);
    const z = Math.min(fw / (x1 - x0 + 90), fh / (y1 - y0 + 90));
    this.goal = { z, x: (x0 + x1) / 2 - ((p.l - p.r) / 2) / z, y: (y0 + y1) / 2 - ((p.t - p.b) / 2) / z };
    this.minZ = z * .8;
    if (now) this.cam = { ...this.goal };
  }

  flyTo(v, k = 1.9) {
    const s = this.spots[v.site], z = Math.max(this.cam.z, this.minZ * k), p = this.pad;
    this.goal = { z, x: s.x - ((p.l - p.r) / 2) / z, y: s.y - ((p.t - p.b) / 2) / z };
  }

  toScreen(x, y) { return [(x - this.cam.x) * this.cam.z + this.w / 2, (y - this.cam.y) * this.cam.z + this.hgt / 2]; }

  gestures() {
    const c = this.canvas, at = new Map();
    let moved = 0, gap = 0;
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); at.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; gap = 0; });
    c.addEventListener('pointermove', (e) => {
      const was = at.get(e.pointerId);
      if (!was) { this.hover = this.hit(e.offsetX, e.offsetY); c.style.cursor = this.hover ? 'pointer' : 'grab'; return; }
      const dx = e.clientX - was[0], dy = e.clientY - was[1];
      moved += Math.abs(dx) + Math.abs(dy);
      at.set(e.pointerId, [e.clientX, e.clientY]);
      this.goal = null;
      if (at.size === 1) { if (moved > 5) { this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; } } else {
        const [a, b] = [...at.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (gap) this.zoom(g / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        gap = g;
      }
    });
    const up = (e) => {
      if (at.has(e.pointerId) && moved < 6 && at.size === 1 && e.type === 'pointerup') { const h = this.hit(e.offsetX, e.offsetY); this.onpick && this.onpick(h); }
      at.delete(e.pointerId); gap = 0;
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.goal = null; this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0014)), e.offsetX, e.offsetY); }, { passive: false });
  }

  zoom(k, sx, sy) {
    const z = Math.max(this.minZ || .3, Math.min(5, this.cam.z * k)), f = 1 / this.cam.z - 1 / z;
    this.cam.x += (sx - this.w / 2) * f; this.cam.y += (sy - this.hgt / 2) * f; this.cam.z = z;
  }

  hit(x, y) {
    for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (x >= h.x && y >= h.y && x <= h.x + h.w && y <= h.y + h.h) return h; }
    return null;
  }

  // Tint every valley by who lives there, and draw a line wherever the answer
  // changes. On a dialect map that line is called an isogloss.
  territory(live, classOf, key) {
    if (key === this.washKey) return;
    this.washKey = key;
    const owner = new Int16Array(W * H).fill(-1), w = this.island.world;
    for (let i = 0; i < W * H; i++) {
      if (w.h[i] <= 0) continue;
      let b = 150;
      for (const v of live) { const d = this.fields[v.site][i]; if (d < b) { b = d; owner[i] = v.id; } }
    }
    const cls = new Map(live.map((v) => [v.id, classOf(v)]));
    const kind = new Int16Array(W * H).fill(-1);
    for (let i = 0; i < W * H; i++) if (owner[i] >= 0) kind[i] = cls.get(owner[i]);
    // the beach belongs to whoever is behind it
    for (let r = 0; r < 2; r++) {
      const was = kind.slice();
      for (let i = W; i < W * H - W; i++) if (was[i] < 0) for (const j of [i - 1, i + 1, i - W, i + W]) if (was[j] >= 0 && (w.h[i] <= 0 || r)) { kind[i] = was[j]; break; }
    }
    this.kinds = new Set(cls.values()).size;
    const g = this.wash.getContext('2d'), n = this.wash.width, img = g.createImageData(n, this.wash.height), px = img.data, pick = this.painted.pick;
    for (let y = 0; y < this.wash.height; y++) for (let x = 0; x < n; x++) {
      const c = pick[y * 2 * PW + x * 2];
      if (c < 0 || kind[c] < 0) continue;
      const t = tint(kind[c]), o = (y * n + x) * 4;
      px[o] = t[0]; px[o + 1] = t[1]; px[o + 2] = t[2]; px[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    this.lines = trace(kind, w.h, this.painted);
    this.washT = 0;
  }

  // Where a village would be heard from: pan -1..1, and far 0 (beside you) to 1.
  place(v) {
    const s = this.spots[v.site], [x, y] = this.toScreen(s.x, s.y), u = (x / this.w) * 2 - 1, w = (y / this.hgt) * 2 - 1;
    const away = Math.min(1, Math.hypot(u, w) / 1.4), high = Math.max(0, Math.min(1, 1.5 - .5 * this.cam.z / (this.minZ || 1)));
    return { pan: Math.max(-.75, Math.min(.75, u * .8)), far: Math.min(1, .15 + .45 * high + .4 * away) };
  }
  say(v, word, sub, color, big, pic = null, life = 0) {
    const s = this.spots[v.site];
    this.floats = this.floats.filter((f) => f.v !== v.id || f.t > 1.4).slice(-14);
    this.floats.push({ v: v.id, x: s.x + (Math.random() - .5) * 26, y: s.y - 12, word, sub, color, t: 0, big, pic, life: life || (big ? 4.6 : pic ? 4 : 3.2) });
  }

  travel(a, b, route, boat) {
    if (this.walkers.length < 12) this.walkers.push({ route, t: 0, boat, a, b });
  }

  draw(dt, t, view) {
    const { g, d, cam } = this;
    if (!this.painted) return;
    if (this.goal) {
      const k = 1 - Math.exp(-dt * 3.2);
      cam.x += (this.goal.x - cam.x) * k; cam.y += (this.goal.y - cam.y) * k; cam.z += (this.goal.z - cam.z) * k;
      if (Math.abs(this.goal.z - cam.z) < 1e-3 && Math.abs(this.goal.x - cam.x) < .1) this.goal = null;
    }
    const clock = this.clock = (this.clock || 0) + dt, { h } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const z = cam.z * d, ox = (this.w / 2 - cam.x * cam.z) * d, oy = (this.hgt / 2 - cam.y * cam.z) * d;
    g.setTransform(z, 0, 0, z, ox, oy);
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.painted.canvas, 0, 0);

    const live = h.villages(t);
    this.territory(live, view.classOf, view.key + '|' + live.map((v) => v.id + ':' + view.classOf(v)).join());
    this.washT = Math.min(1, (this.washT || 0) + dt * 2.5);
    const force = view.strength * (this.kinds > 1 ? 1 : .35);
    g.globalAlpha = force * this.washT;
    g.globalCompositeOperation = 'soft-light';
    g.drawImage(this.wash, 0, 0, PW, PH);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = force * .36 * this.washT;
    g.drawImage(this.wash, 0, 0, PW, PH);
    g.globalAlpha = this.washT * Math.min(1, view.strength * 1.25);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [style, width] of [[INK + '.4)', 3.6], [LIGHT + '.92)', 1.5]]) {
      g.strokeStyle = style; g.lineWidth = width / Math.max(.8, Math.sqrt(cam.z));
      for (const l of this.lines) { g.beginPath(); l.forEach((p, i) => (p ? (i && l[i - 1] ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])) : 0)); g.stroke(); }
    }
    g.globalAlpha = 1;

    // Where villages used to be
    for (const v of h.i.villages) if (v.ended >= 0 && v.ended <= t && !live.some((u) => u.site === v.site)) {
      const s = this.spots[v.site];
      g.strokeStyle = 'rgba(40,46,60,.5)'; g.lineWidth = .8;
      for (const [x, y] of s.huts.slice(0, 5)) { g.strokeRect(x - 2, y - 2.4, 4, 2.4); }
    }

    // people on the roads
    this.walkers = this.walkers.filter((w) => (w.t += dt * 26 / w.route.length) < 1);
    for (const w of this.walkers) {
      const f = w.t * (w.route.length - 1), i = Math.floor(f), a = w.route[i], b = w.route[Math.min(w.route.length - 1, i + 1)], u = f - i;
      const x = (a % W) * (1 - u) + (b % W) * u, y = ((a / W) | 0) * (1 - u) + ((b / W) | 0) * u, hh = this.painted.hAt(x, y);
      if (!this.painted.seen(x, y)) continue;
      const [px, py] = project(x, y, hh);
      if (hh <= .01) boat(g, px, py + Math.sin(clock * 2 + w.route.length) * .5, b % W < a % W); else person(g, px, py, clock * 7, '#2c2a3c');
    }

    for (const v of live) this.village(g, v, t, clock);

    // --- labels are set in screen space so the type stays crisp
    g.setTransform(d, 0, 0, d, 0, 0);
    this.hits = [];
    const boxes = [];
    const named = live.map((v) => ({ v, s: this.spots[v.site] })).sort((a, b) => b.v.pop.length - a.v.pop.length);
    for (const { v, s } of named) {
      const [x, y] = this.toScreen(s.x, s.y), lab = view.label(v);
      if (!lab || !lab.main) { this.hits.push({ x: x - 22, y: y - 26, w: 44, h: 40, v }); continue; }
      const tight = this.w < 620;
      if (tight && lab.word) lab.sub = '';
      const pw = tight ? 16 : 27, across = lab.pics ? Math.min(lab.pics.length, lab.pics.length > 5 ? 4 : 5) : 0, row = across ? across * (pw + 3) - 3 : 0, line = pw * .64 + 3, ph = row ? Math.ceil(lab.pics.length / across) * line + 1 : 0;
      const size = (lab.word ? 23 : 17) - (tight ? 3 : 0), c = lab.cls === undefined ? [244, 248, 240] : pale(lab.cls);
      g.font = `${lab.word ? 'italic ' : ''}${size}px ${FONT}`;
      const w = g.measureText(lab.main).width;
      g.font = `14px ${FONT}`;
      const w2 = lab.sub ? g.measureText(lab.sub).width : 0, bw = Math.max(w, w2, row), bh = size + (lab.sub ? 15 : 0) + ph;
      // try below, above, right, left
      const spots = [[x - bw / 2, y + 9], [x - bw / 2, y - 27 - bh], [x + 22, y - bh / 2 - 4], [x - 22 - bw, y - bh / 2 - 4], [x - bw / 2, y + 24]];
      if (row) { // pictures take room: keep them on the page, and out from under the heading
        const right = this.w - this.pad.r - bw - 8;
        for (const q of spots) q[0] = Math.max(8, Math.min(right, q[0]));
        if (!boxes.length) boxes.push([0, 0, tight ? this.w : 330, 58]);
      }
      let p = spots.find(([a, b]) => boxes.every((q) => a > q[2] || a + bw < q[0] || b > q[3] || b + bh < q[1]));
      if (!p && v !== view.selected && cam.z < this.minZ * 2.2 && boxes.length > 5) { this.hits.push({ x: x - 20, y: y - 26, w: 40, h: 34, v }); continue; } // no room; it will show when you come closer
      p = p || spots[0];
      boxes.push([p[0] - 3, p[1], p[0] + bw + 3, p[1] + bh]);
      const cx = p[0] + bw / 2, on = this.hover && this.hover.v === v;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
      g.font = `${lab.word ? 'italic ' : ''}${size}px ${FONT}`;
      g.strokeStyle = INK + '.62)'; g.lineWidth = 4; g.strokeText(lab.main, cx, p[1] + size * .82);
      g.fillStyle = on ? '#fff' : rgb(c); g.fillText(lab.main, cx, p[1] + size * .82);
      if (lab.sub) {
        g.font = `14px ${FONT}`; g.lineWidth = 3; g.strokeText(lab.sub, cx, p[1] + size + 11);
        g.fillStyle = LIGHT + '.8)'; g.fillText(lab.sub, cx, p[1] + size + 11);
      }
      if (row) lab.pics.forEach(([idea, sort, color], j) => drawSort(g, idea, sort, color, cx - row / 2 + (j % across) * (pw + 3), p[1] + size + (lab.sub ? 17 : 3) + Math.floor(j / across) * line, pw));
      this.hits.push({ x: x - 20, y: y - 26, w: 40, h: 34, v }, { x: p[0] - 6, y: p[1] - 2, w: bw + 12, h: bh + 6, v, l: lab.l });
      if (v === view.selected) { g.strokeStyle = LIGHT + '.9)'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, y - 2, 25 * Math.sqrt(cam.z), 13 * Math.sqrt(cam.z), 0, 0, 7); g.stroke(); }
    }

    // words, on the air
    this.floats = this.floats.filter((f) => (f.t += dt) < f.life);
    for (const f of this.floats) {
      const u = f.t / f.life, [x, y] = this.toScreen(f.x, f.y), a = Math.min(1, u * 7, (1 - u) * 3), size = f.big ? 34 : 21;
      const yy = y - 26 - 34 * (1 - (1 - u) ** 2);
      g.globalAlpha = a; g.textAlign = 'center';
      g.font = `italic ${size}px ${FONT}`;
      g.strokeStyle = INK + '.6)'; g.lineWidth = 4; g.strokeText(f.word, x, yy);
      g.fillStyle = f.color || '#fff'; g.fillText(f.word, x, yy);
      if (f.sub) { g.font = `14px ${FONT}`; g.lineWidth = 3; g.strokeText(f.sub, x, yy + 17); g.fillStyle = LIGHT + '.85)'; g.fillText(f.sub, x, yy + 17); }
      if (f.pic) drawSort(g, ...f.pic, x - 21, yy + 6, 42);
      g.globalAlpha = 1;
    }
  }

  village(g, v, t, clock) {
    const s = this.spots[v.site], pop = this.h.pop(v, t), n = Math.max(1, Math.min(s.huts.length, Math.round(pop / 5)));
    const young = t < 2;
    // a fire in the middle
    const fl = .75 + .25 * Math.sin(clock * 9 + v.id * 3) * Math.sin(clock * 5.3 + v.id);
    const glow = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, 15);
    glow.addColorStop(0, `rgba(255,196,104,${.62 * fl})`); glow.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = glow; g.fillRect(s.x - 15, s.y - 15, 30, 30);
    for (let i = 0; i < n; i++) {
      const [x, y, k] = s.huts[i];
      if (young) continue;
      hut(g, x, y, k, v.id);
    }
    g.fillStyle = `rgba(255,150,60,${.9 * fl})`; g.beginPath(); g.ellipse(s.x, s.y - .6, 1.5, 2.1 * fl, 0, 0, 7); g.fill();
    // everyone who lives here, more or less
    const m = Math.min(26, Math.round(pop * .45));
    for (let i = 0; i < m; i++) {
      const a = i * 2.399 + v.id, r = 4 + (i % 7) * 1.9, w = clock * (.05 + (i % 5) * .013) * (i % 2 ? 1 : -1);
      const x = s.x + Math.cos(a + w) * r * 1.5, y = s.y + 1 + Math.sin(a + w) * r * .62;
      person(g, x, y, clock * 5 + i, PEOPLE[i % PEOPLE.length], 1.05);
    }
    // smoke
    if (!young) for (let i = 0; i < 5; i++) {
      const u = (clock * .11 + i / 5 + v.id * .13) % 1;
      g.fillStyle = `rgba(232,238,236,${.26 * (1 - u) * Math.min(1, u * 6)})`;
      g.beginPath(); g.arc(s.x + Math.sin(u * 5 + v.id) * 3 + u * 11, s.y - 4 - u * 32, 1.4 + u * 5, 0, 7); g.fill();
    }
  }
}

const PEOPLE = ['#3a2f3d', '#7a3f38', '#2f4a52', '#8a6a3c', '#4b3a5a', '#5b4a35'];

function person(g, x, y, k, color, s = 1) {
  g.fillStyle = 'rgba(30,34,60,.28)'; g.beginPath(); g.ellipse(x + 1, y + .2, 1.6 * s, .6 * s, 0, 0, 7); g.fill();
  const bob = Math.abs(Math.sin(k)) * .3;
  g.fillStyle = color; g.beginPath(); g.moveTo(x - 1.05 * s, y); g.lineTo(x - .5 * s, y - 2.7 * s - bob); g.lineTo(x + .5 * s, y - 2.7 * s - bob); g.lineTo(x + 1.05 * s, y); g.fill();
  g.fillStyle = '#d9b08c'; g.beginPath(); g.arc(x, y - 3.3 * s - bob, .78 * s, 0, 7); g.fill();
}

function boat(g, x, y, flip) {
  g.save(); g.translate(x, y); if (flip) g.scale(-1, 1);
  g.fillStyle = 'rgba(16,40,48,.35)'; g.beginPath(); g.ellipse(0, 1.2, 6, 1.3, 0, 0, 7); g.fill();
  g.fillStyle = '#5a3f2e'; g.beginPath(); g.moveTo(-5, -1); g.quadraticCurveTo(0, 2.6, 5.4, -1.6); g.lineTo(4, .4); g.quadraticCurveTo(0, 2.2, -4, .6); g.fill();
  g.fillStyle = '#efe6d2'; g.beginPath(); g.moveTo(.3, -.4); g.lineTo(.3, -8.4); g.quadraticCurveTo(5.6, -5, 4.2, -1.3); g.fill();
  g.fillStyle = 'rgba(120,120,150,.35)'; g.beginPath(); g.moveTo(.3, -.4); g.lineTo(.3, -8.4); g.quadraticCurveTo(2, -5, 1.6, -.8); g.fill();
  g.restore();
}

function hut(g, x, y, k, id) {
  const w = 4.3 + k * 1.5, hh = 3.4 + k * .7, r = ['#a4743f', '#8d6a45', '#b0854f', '#7d6a55'][(id + Math.round(k * 9)) % 4];
  g.fillStyle = 'rgba(40,40,76,.34)'; g.beginPath(); g.moveTo(x - w, y); g.lineTo(x + w, y); g.lineTo(x + w + 4, y + 1.6); g.lineTo(x - w + 4, y + 1.9); g.fill();
  g.fillStyle = '#e2d3b4'; g.fillRect(x - w * .8, y - hh, w * .9, hh);
  g.fillStyle = '#b39f8c'; g.fillRect(x + w * .1, y - hh, w * .7, hh);
  g.fillStyle = '#4b3a34'; g.fillRect(x - w * .5, y - hh * .72, 1.5, hh * .72);
  g.fillStyle = r; g.beginPath(); g.moveTo(x - w * 1.08, y - hh + .5); g.lineTo(x - w * .1, y - hh - 5); g.lineTo(x + w * .22, y - hh + .5); g.fill();
  g.fillStyle = 'rgba(66,52,72,.92)'; g.beginPath(); g.moveTo(x - w * .1, y - hh - 5); g.lineTo(x + w * 1.04, y - hh + .3); g.lineTo(x + w * .22, y - hh + .5); g.fill();
}

function huts(site, hAt) {
  const out = [];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.39996 + site.id, r = 1.35 + Math.sqrt(i) * .72, x = site.x + Math.cos(a) * r * 1.25, y = site.y + Math.sin(a) * r;
    const h = hAt(x, y);
    if (h < .008) continue;
    const p = project(x, y, h);
    out.push([p[0], p[1], ((i * 37 + site.id * 11) % 10) / 10]);
  }
  const first = out.slice();
  return first.map((h, i) => [h[1], i, h]).sort((a, b) => a[1] - b[1]).map((h) => h[2]);
}

// Walk the borders between different answers, corner to corner, and smooth them.
function trace(kind, h, painted) {
  const edges = new Map(), key = (x, y) => y * (W + 1) + x;
  const link = (a, b) => { if (!edges.has(a)) edges.set(a, []); if (!edges.has(b)) edges.set(b, []); edges.get(a).push(b); edges.get(b).push(a); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, a = kind[i];
    if (a < 0 || h[i] <= 0) continue;
    if (x + 1 < W && kind[i + 1] >= 0 && kind[i + 1] !== a) link(key(x + 1, y), key(x + 1, y + 1));
    if (y + 1 < H && kind[i + W] >= 0 && kind[i + W] !== a) link(key(x, y + 1), key(x + 1, y + 1));
  }
  const used = new Set(), out = [], ek = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
  const walk = (a, b) => {
    const path = [a, b];
    used.add(ek(a, b));
    for (;;) {
      const n = edges.get(b);
      if (n.length !== 2) break;
      const c = n[0] === a ? n[1] : n[0];
      if (used.has(ek(b, c))) break;
      used.add(ek(b, c)); path.push(c); a = b; b = c;
    }
    return path;
  };
  for (const [a, n] of edges) if (n.length !== 2) for (const b of n) if (!used.has(ek(a, b))) out.push(walk(a, b));
  for (const [a, n] of edges) for (const b of n) if (!used.has(ek(a, b))) out.push(walk(a, b));
  return out.filter((p) => p.length > 3).map((p) => {
    let q = p.map((k) => [k % (W + 1) - .5, Math.floor(k / (W + 1)) - .5]);
    for (let r = 0; r < 14; r++) q = q.map((c, i) => (i && i < q.length - 1 ? [(q[i - 1][0] + c[0] * 2 + q[i + 1][0]) / 4, (q[i - 1][1] + c[1] * 2 + q[i + 1][1]) / 4] : c));
    void h;
    return q.map(([x, y]) => (painted.seen(x, y) ? project(x, y, painted.hAt(x, y)) : null));
  });
}
export { S };
