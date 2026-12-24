// Everything you can hear: the sea, faintly, and people.
import { synth, makeVoice, RATE } from '../voice/synth.js';

// Browsers stretch a low-rate sound to the speakers' rate by joining the dots, which
// adds a gritty ghost of every hiss. Fill in the points between properly first.
const HALF = Array.from({ length: 12 }, (_, k) => { const x = k + .5; return Math.sin(Math.PI * x) / (Math.PI * x) * (.54 + .46 * Math.cos(Math.PI * x / 12)); });
function double(a) {
  const n = a.length, out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < 12; k++) s += HALF[k] * ((a[i - k] || 0) + (a[i + 1 + k] || 0));
    out[i * 2] = a[i]; out[i * 2 + 1] = s;
  }
  return out;
}

export class Ear {
  constructor() { this.on = true; this.token = 0; }
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.out = c.createGain(); this.out.gain.value = this.on ? 1 : 0; this.out.connect(c.destination);
    this.voice = c.createGain(); this.voice.gain.value = .85;
    const chest = c.createBiquadFilter(); chest.type = 'highpass'; chest.frequency.value = 110; chest.Q.value = .5; // nobody is speaking into your ear
    this.voice.connect(chest); chest.connect(this.out);
    // Open air: a few dark reflections off ground and hillside, then a short tail.
    const n = Math.round(c.sampleRate * .9), ir = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const a = ir.getChannelData(ch);
      for (let k = 0; k < 6; k++) { const i = Math.floor(c.sampleRate * (.022 + .07 * (k + Math.random()) / 6)); a[i] += (Math.random() < .5 ? -1 : 1) * .45 * (1 - k * .11); }
      for (let i = Math.floor(c.sampleRate * .03); i < n; i++) a[i] += (Math.random() * 2 - 1) * .16 * Math.exp(-i / n * 6.5);
      for (let pass = 0; pass < 2; pass++) { let l = 0; for (let i = 0; i < n; i++) { l += (a[i] - l) * .28; a[i] = l; } }
    }
    const rev = this.air = c.createConvolver(); rev.buffer = ir;
    const wet = c.createGain(); wet.gain.value = .5;
    rev.connect(wet); wet.connect(this.out);
    this.surf();
  }

  // Waves, with next to nothing between them: a constant hush under everything
  // sounds like a bad microphone, not a sea. Two stretches of shore, one to each side, each following its own long
  // list of swells, so the pair takes hours to come round to the same moment.
  surf() {
    const c = this.ctx, R = c.sampleRate, now = c.currentTime;
    const sea = this.sea = c.createGain(); sea.gain.value = 0; sea.gain.setTargetAtTime(.42, now, 1.2); sea.connect(this.out);
    const noise = (secs, pole) => { // pole: 0 is white, near 1 is a rumble
      const n = Math.round(R * secs), x = 4096, b = c.createBuffer(1, n, R), a = b.getChannelData(0), y = new Float32Array(n + x), k = Math.sqrt(1 - pole * pole);
      let p = 0; for (let i = 0; i < n + x; i++) { p = p * pole + (Math.random() * 2 - 1) * k; y[i] = p; }
      for (let i = 0; i < n; i++) a[i] = i < x ? y[i] * Math.sqrt(i / x) + y[n + i] * Math.sqrt(1 - i / x) : y[i];
      return b;
    };
    const loop = (b, rate = 1) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.start(); return s; };
    const filter = (type, hz, q = .5) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; return f; };
    const gain = (v) => { const g = c.createGain(); g.gain.value = v; return g; };
    // A slow curve, stored at 50 points a second: each wave gathers, breaks, and drags back out.
    const swells = (secs) => {
      const n = secs * 50, body = new Float32Array(n), foam = new Float32Array(n);
      for (let at = 0; at < secs - 5;) {
        const up = 2 + Math.random() * 1.6, down = 1.5 + Math.random() * 1.2, size = .3 + .7 * Math.random() ** 1.6;
        for (let i = 0; i < (up + down * 5) * 50; i++) {
          const t = i / 50, j = (Math.floor(at * 50) + i) % n;
          const v = t < up ? (t / up) ** 2.4 : Math.exp(-(t - up) / down);
          const f = t < up * .85 ? 0 : t < up + .35 ? (t - up * .85) / (up * .15 + .35) : Math.exp(-(t - up - .35) / (down * 1.5));
          body[j] = Math.max(body[j], v * size); foam[j] = Math.max(foam[j], f * size * size);
        }
        at += 8 + Math.random() * 10;
      }
      return [body, foam];
    };
    const control = (curve) => { const b = c.createBuffer(1, curve.length, R); b.copyToChannel(curve, 0); return loop(b, 50 / R); };
    const low = noise(7.3, .97), mid = noise(6.1, .8), high = noise(5.3, 0);
    const deep = filter('lowpass', 140), bed = gain(.018); loop(low).connect(deep); deep.connect(bed); bed.connect(sea);
    for (const [side, secs] of [[-.65, 97], [.65, 131]]) {
      const [body, foam] = swells(secs), pan = c.createStereoPanner(); pan.pan.value = side; pan.connect(sea);
      const b = control(body), f = control(foam);
      const roll = filter('lowpass', 260), rollGain = gain(0), open = gain(620), much = gain(.1);
      loop(mid, side < 0 ? 1 : .93).connect(roll); roll.connect(rollGain); rollGain.connect(pan);
      b.connect(open); open.connect(roll.frequency); b.connect(much); much.connect(rollGain.gain);
      const thin = filter('highpass', 1500), dull = filter('lowpass', 3400), foamGain = gain(0), some = gain(.008);
      loop(high, side < 0 ? 1 : .91).connect(thin); thin.connect(dull); dull.connect(foamGain); foamGain.connect(pan);
      f.connect(some); some.connect(foamGain.gain);
    }
  }
  mute(m) { this.on = !m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, .06); }
  hush() { this.token++; if (this.playing) for (const s of this.playing) { try { s.stop(); } catch { /* already over */ } } this.playing = []; }

  // items: [{segs, stress, who, gap, at}]  calls step(i) as each one starts
  // at: {pan, far}, where the speaker is. phrase: one person, one breath.
  say(items, { step, done, soft = 1, over = false, phrase = false } = {}) {
    this.wake();
    if (!this.ctx) return;
    if (!over) this.hush();
    const mine = this.token, c = this.ctx;
    let at = c.currentTime + .04;
    this.playing = this.playing || [];
    const n = items.length, half = n > 3 ? (n >> 1) - 1 : -1; // longer sayings pause for breath in the middle
    items.forEach((it, i) => {
      // The voice steps down through a saying, hangs at the pause, and comes to rest at the end.
      const level = (k) => 1.14 - .3 * k / n, tone = phrase && n > 1 ? { from: level(i), to: level(i + 1), fall: i === n - 1 ? 1.5 : i === half ? -.5 : 0, slow: i === n - 1 ? 1.22 : i === half ? 1.12 : .96 } : null;
      const data = synth(it.segs, { stress: it.stress, voice: makeVoice(it.who || null), tone });
      const fine = double(data), b = c.createBuffer(1, fine.length, RATE * 2); b.copyToChannel(fine, 0);
      const s = c.createBufferSource(), g = c.createGain(), { pan = 0, far = .12 } = it.at || {};
      const haze = c.createBiquadFilter(), side = c.createStereoPanner(), echo = c.createGain();
      g.gain.value = soft * (1 - .35 * far); haze.type = 'lowpass'; haze.Q.value = .4; haze.frequency.value = 9500 * Math.pow(.3, far); side.pan.value = pan; echo.gain.value = .25 + .5 * far;
      s.buffer = b; s.connect(haze); haze.connect(g); g.connect(side); side.connect(this.voice); side.connect(echo); echo.connect(this.air); s.start(at);
      this.playing.push(s);
      if (step) setTimeout(() => { if (mine === this.token) step(i); }, (at - c.currentTime) * 1000);
      at += data.length / RATE + (phrase ? (i === half ? .2 : -.07) : it.gap ?? .28); // each word carries a little silence at its end
    });
    // The sea draws back a little while somebody speaks.
    this.sea.gain.cancelScheduledValues(c.currentTime); this.sea.gain.setTargetAtTime(.2, c.currentTime, .2); this.sea.gain.setTargetAtTime(.42, at, 1.2);
    if (done) setTimeout(() => { if (mine === this.token) done(); }, (at - c.currentTime) * 1000);
  }
}
