// Everything you can hear: the sea, faintly, and people.
import { synth, makeVoice, phrasing, RATE } from '../voice/synth.js';
import { sing } from '../voice/sing.js';
import { loadMouths } from '../voice/mouth.js';
import { fire, drum, flute } from '../voice/things.js';

const AIR = 1.2;

export class Ear {
  constructor() { this.on = true; this.token = 0; this.ready = false; this.mouths = loadMouths().then(() => { this.ready = true; }); }
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.out = c.createGain(); this.out.gain.value = this.on ? 1 : 0; this.out.connect(c.destination);
    this.voice = c.createGain(); this.voice.gain.value = 1.25;
    const chest = c.createBiquadFilter(); chest.type = 'highpass'; chest.frequency.value = 110; chest.Q.value = .5; // nobody is speaking into your ear
    this.voice.connect(chest); chest.connect(this.out);
    // Open air gives back very little: no slap off a wall, only a short, dark breath of hillside.
    const n = Math.round(c.sampleRate * .5), ir = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const a = ir.getChannelData(ch), rise = c.sampleRate * .012;
      for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.min(1, i / rise) * Math.exp(-i / n * 7);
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
  buffer(...sides) { const b = this.ctx.createBuffer(sides.length, sides[0].length, this.ctx.sampleRate); sides.forEach((a, k) => b.copyToChannel(a, k)); return b; }
  // The sea and the fire draw back while somebody speaks or plays, and come up again in the pauses.
  under() {
    const now = this.ctx.currentTime; this.sea.gain.cancelScheduledValues(now); this.sea.gain.setTargetAtTime(.2, now, .2);
    if (this.hearth) { const { near } = this.hearth; near.gain.cancelScheduledValues(now); near.gain.setTargetAtTime(.3, now, .18); }
  }
  back(at = this.ctx.currentTime) {
    at = this.until = Math.max(at, this.until || 0); // a word can end while the flute is still going
    this.sea.gain.cancelScheduledValues(at); this.sea.gain.setTargetAtTime(.42, at, 1.2);
    if (this.hearth) { const { near } = this.hearth; near.gain.cancelScheduledValues(at); near.gain.setTargetAtTime(1, at, .9); }
  }
  // A fire, a little to your left. Two loops of different lengths, so it doesn't come round again.
  fire(on) {
    const c = this.ctx; if (!c) return;
    if (!on) { if (this.hearth) { const { g, all } = this.hearth; g.gain.setTargetAtTime(0, c.currentTime, .8); for (const s of all) s.stop(c.currentTime + 6); this.hearth = null; } return; }
    if (this.hearth) return;
    const g = c.createGain(), near = c.createGain(), p = c.createStereoPanner(); g.gain.value = 0; g.gain.setTargetAtTime(.8, c.currentTime, 1.5); p.pan.value = -.25; p.connect(near); near.connect(g); g.connect(this.out);
    this.wood = this.wood || [17, 23].map((secs) => this.buffer(...fire(c.sampleRate, secs)));
    const all = this.wood.map((b) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(p); s.start(0, Math.random() * b.duration); return s; });
    this.hearth = { g, near, all };
  }
  // What you have in your hands, if it makes a sound.
  play(what) {
    this.wake(); const c = this.ctx, make = { drum, flute }[what]; if (!c || !make) return 0;
    const s = c.createBufferSource(), wet = c.createGain(); s.buffer = this.buffer(make(c.sampleRate)); wet.gain.value = .7;
    s.connect(this.out); s.connect(wet); wet.connect(this.air); s.start(c.currentTime + .06);
    this.tune = c.currentTime + s.buffer.duration - .3; this.under(); this.back(this.tune);
    return s.buffer.duration * 1000 - 300;
  }
  mute(m) { this.on = !m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, .06); }
  hush() { this.token++; if (this.playing) for (const s of this.playing) { try { s.stop(); } catch { /* already over */ } } this.playing = [];
    if (this.ctx) { this.until = this.tune || 0; this.back(); } // whatever is being played goes on
  }

  // lines: [[{ segs, stress, notes }...]...], sung by one person, a breath between them.
  // step(line, word) as each word begins; line -1 when it is over.
  sing(lines, { who = null, at = {}, soft = 1, step, done, over = false, more = null } = {}) {
    this.wake();
    if (!this.ctx || !lines.length) return;
    if (!over) this.hush();
    const mine = this.token, c = this.ctx, voices = lines.map((_, k) => makeVoice(more ? more[k].who : who));
    if (!this.ready) { if (!over) this.mouths.then(() => { if (mine === this.token) this.sing(lines, { who, at, soft, step, done, over, more }); }); return; }
    this.playing = this.playing || [];
    let t = c.currentTime + .08;
    const line = (n) => {
      if (mine !== this.token) return;
      const got = sing(lines[n], { voice: voices[n] });
      if (!got) return this.say(lines.flat(), { phrase: true, done }); // no mouths came: speak it
      t = Math.max(t, c.currentTime + .03);
      const b = c.createBuffer(1, got.sound.length, RATE), s = c.createBufferSource(), g = c.createGain(), haze = c.createBiquadFilter(), side = c.createStereoPanner(), echo = c.createGain(), { pan = 0, far = .1 } = (more && more[n].at) || at;
      b.copyToChannel(got.sound, 0); s.buffer = b; g.gain.value = soft * .9 * (1 - .35 * far); haze.type = 'lowpass'; haze.Q.value = .4; haze.frequency.value = 9500 * Math.pow(.3, far); side.pan.value = pan; echo.gain.value = AIR + .6 * far * far; // a song, unlike a word, wants a little air round it
      s.connect(haze); haze.connect(g); g.connect(side); side.connect(this.voice); side.connect(echo); echo.connect(this.air); s.start(t);
      this.playing.push(s); this.under(); this.back(t + got.length);
      const from = t - c.currentTime;
      if (step) got.times.forEach((w, k) => setTimeout(() => { if (mine === this.token) step(n, k); }, (from + w) * 1000));
      t += got.length + (more ? .75 : .42);
      if (n + 1 < lines.length) setTimeout(() => line(n + 1), Math.max(0, from + .4) * 1000); // the next is made while this one is heard
      else if (done || step) setTimeout(() => { if (mine === this.token) { if (step) step(-1, 0); if (done) done(); } }, (from + got.length) * 1000);
    };
    line(0);
  }

  // items: [{segs, stress, who, gap, at}]  calls step(i) as each one starts
  // at: {pan, far}, where the speaker is. phrase: one person, one breath.
  say(items, { step, done, soft = 1, over = false, phrase = false } = {}) {
    this.wake();
    if (!this.ctx || !items.length) return;
    if (!over) this.hush();
    const mine = this.token, c = this.ctx;
    if (!this.ready) { // the first words wait for the mouths to arrive, but not for ever
      if (over) return;
      Promise.race([this.mouths, new Promise((ok) => setTimeout(ok, 8000))]).then(() => { this.ready = true; if (mine === this.token) this.say(items, { step, done, soft, over, phrase }); });
      return;
    }
    let at = c.currentTime + .04;
    this.playing = this.playing || [];
    const line = phrase ? phrasing(items.length) : null;
    // The first word is made at once and the rest one at a time while it plays, so the page never stalls.
    const word = (i) => {
      if (mine !== this.token) return;
      const it = items[i]; at = Math.max(at, c.currentTime + .02);
      const data = synth(it.segs, { stress: it.stress, voice: makeVoice(it.who || null), tone: line && line[i] });
      const b = c.createBuffer(1, data.length, RATE); b.copyToChannel(data, 0);
      const s = c.createBufferSource(), g = c.createGain(), { pan = 0, far = .12 } = it.at || {};
      const haze = c.createBiquadFilter(), side = c.createStereoPanner(), echo = c.createGain();
      g.gain.value = soft * (1 - .35 * far); haze.type = 'lowpass'; haze.Q.value = .4; haze.frequency.value = 9500 * Math.pow(.3, far); side.pan.value = pan; echo.gain.value = .05 + .9 * far * far; // beside you, a voice is dry
      s.buffer = b; s.connect(haze); haze.connect(g); g.connect(side); side.connect(this.voice); side.connect(echo); echo.connect(this.air); s.start(at);
      this.playing.push(s);
      if (step) setTimeout(() => { if (mine === this.token) step(i); }, (at - c.currentTime) * 1000);
      at += data.length / RATE + (line ? line[i].gap : it.gap ?? .28); // each word carries a little silence at its end
      if (i + 1 < items.length) setTimeout(() => word(i + 1), 0); else finish();
    };
    const finish = () => {
      this.back(at);
      if (done) setTimeout(() => { if (mine === this.token) done(); }, (at - c.currentTime) * 1000);
    };
    this.under();
    word(0);
  }
}
