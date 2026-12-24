// Everything you can hear: the sea, faintly, and people.
import { synth, makeVoice, RATE } from '../voice/synth.js';

export class Ear {
  constructor() { this.on = true; this.token = 0; }
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.out = c.createGain(); this.out.gain.value = this.on ? 1 : 0; this.out.connect(c.destination);
    this.voice = c.createGain(); this.voice.gain.value = .85; this.voice.connect(this.out);
    // open air: a very short, dark echo
    const n = Math.round(c.sampleRate * .9), ir = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); let l = 0; for (let i = 0; i < n; i++) { l += ((Math.random() * 2 - 1) - l) * .35; a[i] = l * Math.exp(-i / n * 7); } }
    const rev = c.createConvolver(); rev.buffer = ir; const wet = c.createGain(); wet.gain.value = .22;
    this.voice.connect(rev); rev.connect(wet); wet.connect(this.out);
    this.surf();
  }
  surf() {
    const c = this.ctx, n = c.sampleRate * 8, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const a = b.getChannelData(ch); let p = 0;
      for (let i = 0; i < n; i++) { p = p * .985 + (Math.random() * 2 - 1) * .09; a[i] = p; }
      for (let i = 0; i < 4000; i++) { const k = i / 4000; a[i] = a[i] * k + a[n - 4000 + i] * (1 - k); }
    }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = 8 - 4000 / c.sampleRate;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620;
    const g = this.sea = c.createGain(); g.gain.value = .05;
    for (const [hz, depth] of [[.083, .032], [.117, .018]]) { const o = c.createOscillator(), k = c.createGain(); o.frequency.value = hz; k.gain.value = depth; o.connect(k); k.connect(g.gain); o.start(); }
    s.connect(f); f.connect(g); g.connect(this.out); s.start();
  }
  mute(m) { this.on = !m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, .06); }
  hush() { this.token++; if (this.playing) for (const s of this.playing) { try { s.stop(); } catch { /* already over */ } } this.playing = []; }

  // items: [{segs, stress, who, gap}]  calls step(i) as each one starts
  say(items, { step, done, soft = 1, over = false } = {}) {
    this.wake();
    if (!this.ctx) return;
    if (!over) this.hush();
    const mine = this.token, c = this.ctx;
    let at = c.currentTime + .04;
    this.playing = this.playing || [];
    items.forEach((it, i) => {
      const data = synth(it.segs, { stress: it.stress, voice: makeVoice(it.who || null) });
      const b = c.createBuffer(1, data.length, RATE); b.copyToChannel(data, 0);
      const s = c.createBufferSource(), g = c.createGain(); g.gain.value = soft; s.buffer = b; s.connect(g); g.connect(this.voice); s.start(at);
      this.playing.push(s);
      if (step) setTimeout(() => { if (mine === this.token) step(i); }, (at - c.currentTime) * 1000);
      at += data.length / RATE + (it.gap ?? .28);
    });
    if (done) setTimeout(() => { if (mine === this.token) done(); }, (at - c.currentTime) * 1000);
  }
}
