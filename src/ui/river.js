// The timeline is also the family tree: every village is a thread, thick with
// people, leaving its mother village where it was founded and stopping where
// the last of them left.

import { tint, rgb } from './color.js';

export class River {
  constructor(canvas, onseek, onpick) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.lane = new Map();
    const at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left - this.x0) / (this.w - this.x0 - this.x1) * this.end, e.clientY - r.top]; };
    let down = false, moved = 0, sx = 0;
    canvas.addEventListener('pointerdown', (e) => { down = true; moved = 0; sx = e.clientX; canvas.setPointerCapture(e.pointerId); onseek(at(e)[0], true); });
    canvas.addEventListener('pointermove', (e) => { const [y, py] = at(e); this.mouse = [y, py]; if (down) { moved += Math.abs(e.clientX - sx); sx = e.clientX; onseek(y, true); } });
    canvas.addEventListener('pointerleave', () => { this.mouse = null; });
    const up = (e) => { if (down && moved < 4 && e.type === 'pointerup') { const v = this.near(...at(e)); if (v) onpick(v); } down = false; onseek(null); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    this.x0 = 16; this.x1 = 16; this.end = 1200;
  }
  resize() {
    const r = this.c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    this.w = r.width; this.h = r.height; this.d = d; this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d);
  }
  setWorld(island, h) { this.i = island; this.his = h; this.lane.clear(); }
  X(y) { return this.x0 + y / this.end * (this.w - this.x0 - this.x1); }

  order() {
    const kids = new Map();
    for (const v of this.i.villages) if (v.parent >= 0) { if (!kids.has(v.parent)) kids.set(v.parent, []); kids.get(v.parent).push(v); }
    const out = [];
    const go = (v, k) => { const c = (kids.get(v.id) || []).slice().reverse(), up = c.filter((_, i) => (i + k) % 2), dn = c.filter((_, i) => !((i + k) % 2)); up.reverse().forEach((u) => go(u, k + 1)); out.push(v); dn.forEach((u) => go(u, k + 1)); };
    go(this.i.villages[0], 0);
    return out;
  }

  near(y, py) {
    let best = null, bd = 14;
    for (const v of this.i.villages) {
      if (y < v.founded || (v.ended >= 0 && y > v.ended)) continue;
      const d = Math.abs(py - (this.lane.get(v.id) ?? -99));
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  draw(dt, t, sel) {
    if (!this.i) return;
    const { g, d, i } = this, top = 12, bottom = this.h - 24, past = i.past;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.w, this.h);
    const list = this.order(), n = list.length;
    list.forEach((v, k) => {
      const goal = n === 1 ? (top + bottom) / 2 : top + (bottom - top) * (k + .5) / n, was = this.lane.get(v.id);
      this.lane.set(v.id, was === undefined ? (this.lane.get(v.parent) ?? goal) : was + (goal - was) * Math.min(1, dt * 4));
    });
    g.font = '13px "Isogloss Serif", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const each = this.w < 620 ? 200 : 100;
    for (let y = 0; y <= this.end; y += each) {
      const x = this.X(y);
      g.strokeStyle = 'rgba(220,236,230,.09)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 4); g.lineTo(x, this.h - 20); g.stroke();
      g.fillStyle = 'rgba(214,230,224,.62)'; if (y || this.w > 620) g.fillText(y || 'landing', y === 0 ? x + 16 : y === this.end ? x - 8 : x, this.h - 6);
    }
    const hover = this.mouse && this.near(...this.mouse), step = 5;
    for (const v of list) {
      const y0 = this.lane.get(v.id), end = v.ended >= 0 ? Math.min(v.ended, past) : past;
      const width = (y) => 1 + Math.sqrt(this.his.pop(v, y)) * (n > 8 ? .62 : .95);
      if (v.parent >= 0) { // the leaving
        const py = this.lane.get(v.parent), x = this.X(v.founded), m = Math.min(16, x - this.X(0));
        g.strokeStyle = rgb(tint(Math.max(0, this.his.languageAt(v, v.founded + 13))), .75); g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(x - m, py); g.bezierCurveTo(x - m * .3, py, x - m * .7, y0, x, y0); g.stroke();
      }
      let a = v.founded;
      while (a < end) {
        const L = Math.max(0, this.his.languageAt(v, a + 1) < 0 ? (v.parent >= 0 ? this.his.languageAt(i.villages[v.parent], a) : 0) : this.his.languageAt(v, a + 1));
        const b = Math.min(end, (Math.floor(a / 25) + 1) * 25);
        g.fillStyle = rgb(tint(L), sel === v || hover === v ? 1 : .82);
        g.beginPath();
        for (let y = a; ; y = Math.min(b, y + step)) { g.lineTo(this.X(y), y0 - width(y) / 2); if (y >= b) break; }
        for (let y = b; ; y = Math.max(a, y - step)) { g.lineTo(this.X(y), y0 + width(y) / 2); if (y <= a) break; }
        g.fill();
        a = b;
      }
      if (v.ended >= 0 && v.ended <= past) { g.strokeStyle = 'rgba(236,244,240,.8)'; g.lineWidth = 1.3; const x = this.X(v.ended) + 3; g.beginPath(); g.moveTo(x, y0 - 3.5); g.lineTo(x, y0 + 3.5); g.stroke(); }
    }
    if (i.visit && i.visit.came <= past) { // somebody from outside
      const xv = this.X(i.visit.came), yv = this.lane.get(i.visit.v.id); g.strokeStyle = '#ffe9d6'; g.lineWidth = 1.6; g.beginPath(); g.arc(xv, yv, 6, 0, 7); g.stroke(); g.fillStyle = '#ffe9d6'; g.beginPath(); g.arc(xv, yv, 2.2, 0, 7); g.fill();
    }
    // what has not happened yet
    const xp = this.X(past);
    if (past < this.end) { g.fillStyle = 'rgba(220,236,230,.05)'; g.fillRect(xp, 4, this.w - this.x1 - xp, this.h - 24); }
    const x = this.X(t);
    g.fillStyle = 'rgba(16,40,48,.74)'; g.fillRect(x, 0, Math.max(0, xp - x), this.h - 19);
    g.strokeStyle = '#ff7f5c'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 2); g.lineTo(x, this.h - 19); g.stroke();
    g.fillStyle = '#ff7f5c'; g.beginPath(); g.arc(x, 5, 4.5, 0, 7); g.fill();
    if (hover) {
      const name = this.his.villageName(hover, Math.max(hover.founded, Math.min(past, this.mouse[0]))) || 'unnamed', lx = this.X(this.mouse[0]), ly = this.lane.get(hover.id);
      g.font = 'italic 16px "Isogloss Serif", Georgia, serif'; g.lineWidth = 4; g.strokeStyle = 'rgba(12,32,38,.9)'; g.lineJoin = 'round';
      const tx = Math.max(40, Math.min(this.w - 40, lx)), ty = Math.max(16, ly - 8); g.strokeText(name, tx, ty); g.fillStyle = '#fff'; g.fillText(name, tx, ty);
    }
  }
}
