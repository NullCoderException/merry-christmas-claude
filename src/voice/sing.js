// Singing. The same mouth that speaks, but the tune decides when each syllable comes
// and how high, and the vowels are held for as long as the note is.

import { stressIndex } from '../sim/phonology.js';
import { plan, settle, makeVoice, RATE } from './synth.js';
import { softMouth, utter } from './mouth.js';

const LEAD = 25, S = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const BEAT = 370;         // ms for the shortest note
const SOFT = .55;                // how much of the edge is taken off: a voice beside a cradle has less of it than one that is talking

// Whatever has become of a word, its notes are still there. Too few syllables, and one
// is drawn out over two notes; too many, and a note is shared.
export function fit(n, notes) {
  const out = notes.map((x) => [x]); // one list of notes for each syllable
  while (out.length < n) {
    let k = 0; out.forEach((x, i) => { if (x[0][1] > out[k][0][1]) k = i; });
    const [p, d] = out[k][0]; out.splice(k, 1, [[p, d / 2]], [[p, d / 2]]);
  }
  while (out.length > n) {
    let k = 0, least = 1e9;
    for (let i = 0; i + 1 < out.length; i++) { const w = [...out[i], ...out[i + 1]].reduce((a, x) => a + x[1], 0); if (w < least) { least = w; k = i; } }
    out.splice(k, 2, [...out[k], ...out[k + 1]]);
  }
  return out;
}

// When every sound of a line begins and ends, and the tune as [ms, semitones].
// Vowels land on the beat; consonants borrow their time from the note before.
export function score(words, beat = BEAT) {
  const phones = [], tune = [], stop = (p) => p.g.manner === 'stop';
  for (const w of words) {
    const st = stressIndex(w.segs, w.stress), ph = plan(w.segs, w.stress, 1), heads = [];
    ph.forEach((p, i) => { p.word = w; p.stressed = i === st; if (p.g.v && !(i && ph[i - 1].g.v)) heads.push(p); });
    fit(heads.length, w.notes).forEach((ns, k) => { heads[k].notes = ns; });
    phones.push(...ph);
  }
  const first = phones.findIndex((p) => p.g.v), brief = (p) => Math.min(p.d, ['nas', 'lat', 'glide'].includes(p.g.manner) ? 95 : 120);
  let at = LEAD;
  for (let i = 0; i < first; i++) at += phones[i].d = !i && stop(phones[i]) ? (phones[i].g.voiced ? 45 : 15) : brief(phones[i]);
  for (let i = first, j; i < phones.length; i = j) {
    for (j = i + 1; j < phones.length && !phones[j].notes;) j++;
    const p = phones[i], len = p.notes.reduce((a, x) => a + x[1], 0) * beat, glide = i + 1 < j && phones[i + 1].g.v ? phones[i + 1] : null, between = phones.slice(i + (glide ? 2 : 1), j);
    let sum = 0; for (const c of between) sum += c.d = brief(c);
    const k = Math.min(1, len * .5 / (sum || 1)); for (const c of between) c.d *= k;
    p.d = len - sum * k; if (glide) { glide.d = Math.min(160, p.d * .35); p.d -= glide.d; }
    let t = at; for (const [semi, d] of p.notes) { tune.push([t, semi]); t += d * beat; }
    at += len;
  }
  let t = LEAD; for (const p of phones) { p.t0 = t; t += p.d; p.t1 = t; }
  return { phones, tune, end: t };
}

// One line, in one breath. words: [{ segs, stress, notes: [[semitones, beats]...] }]
// Gives back the sound, and when each word begins, in seconds; or null if there is no mouth to sing with.
export function sing(words, { voice = makeVoice(null), beat = BEAT } = {}) {
  const M = softMouth(); if (!M) return null;
  const { phones, tune, end } = score(words, beat), last = tune.length - 1;
  const home = voice.tract < 1.1 ? 1.1 : .85; // a comfortable key: a low voice sings above where it speaks
  const odd = (n) => { const x = Math.sin((voice.seed % 977 + n) * 12.9898) * 43758.5453; return n < 0 ? 0 : (x - Math.floor(x) - .5) * .3; }; // nobody hits a note dead on
  const pitch = () => (m) => {
    let k = 0; while (k < last && m >= tune[k + 1][0] - 52) k++;
    const [t0, semi] = tune[k], stop = k < last ? tune[k + 1][0] : end, to = semi + odd(k), from = k ? tune[k - 1][1] + odd(k - 1) : semi - 1.2;
    const sway = Math.sin((m - t0) * (.031 + .013 * odd(k))) * .13 * S((m - t0 - 220) / 400) * S((stop - m) / 160) + (Math.sin(m * .0051 + voice.seed % 7) * .6 + Math.sin(m * .0133 + voice.seed % 11) * .4) * .12; // it takes a held note a moment to settle and sway
    const sink = k === last ? .25 * S((m - stop + 260) / 260) : 0;
    return home * 2 ** ((from + (to - from) * S((m - t0 + 52) / (k ? 130 : 150)) + sway - sink) / 12);
  };
  const out = utter(M, phones, voice, pitch, RATE, phones.map((p) => p.g.id), true), k = 1 - Math.exp(-2 * Math.PI * 1500 / RATE);
  for (let j = 0, y = 0; j < out.length; j++) { // it swells into the middle of the line, and is let go toward the end
    const x = out[j] * (.72 + .28 * Math.sin(Math.PI * Math.min(1, j / RATE * 1000 / end) ** .8));
    y += (x - y) * k; out[j] = y * SOFT + x * (1 - SOFT);
  }
  return { sound: settle(out), times: words.map((w) => phones.find((p) => p.word === w).t0 / 1000), length: end / 1000 };
}
