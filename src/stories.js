// Looking through the island's records for the small things worth telling.
import { CONCEPTS, N, CORE } from './sim/concepts.js';
import { formDistance, syllables } from './sim/phonology.js';
import { gloss } from './history.js';
import { q, num, list } from './prose.js';

const CORES = new Set(CORE);

export function find(h, p, t, ends = null, kinds = null, songs = null) {
  const out = [], i = h.i, live = h.villages(t);
  const add = (kind, weight, title, text, go) => out.push({ kind, weight, title, text, go });

  for (const e of i.events) {
    if (e.y > t) break;
    if (e.type === 'lastspeaker' && e.unlike > .16) {
      const v = i.villages[e.v], known = e.lost.length / 2, eg = [];
      for (let k = 0; k < e.lost.length && eg.length < 3; k += 2) if (CONCEPTS[e.lost[k]].cls !== 'g') eg.push(`${p.word(e.lost[k + 1], e.y)} ${q(e.lost[k])}`);
      add('last', 9 + Math.min(3, known / 8), 'A last speaker', `${p.person(e.p)} died in ${e.y}, aged ${e.age}, the last to speak the way they did in ${p.village(v, v.ended)}. ${known ? `${known === 1 ? 'One word' : cap1(num(known)) + ' words'} went too${known > eg.length ? ', among them ' : ': '}${list(eg)}.` : 'Every word survives somewhere, in other mouths.'}`, { p: e.p });
    }
    if (e.type === 'taboo') {
      const v = i.villages[e.v];
      if (!h.alive(v, t)) continue;
      const now = h.usual(v, e.c, t);
      if (now && now !== e.l && e.y < t - 15) add('taboo', 7, 'A word given up', `When ${p.person(e.p)} died in ${e.y}, ${p.village(v, t)} stopped saying ${p.word(e.l, e.y)} ${q(e.c)}, because it was in the name. They say ${p.word(now, t)} now.`, { w: now });
    }
  }

  if (ends) ends.tales(t, add);
  if (kinds) kinds.tales(t, add);
  if (songs) songs.tales(t, add);

  const everywhere = new Map(), byForm = new Map();
  for (const v of live) {
    for (const pr of h.sayings(v, t)) {
      const now = p.nowHeard(pr, t);
      if (now && !now.lost && t - pr.year > 60 && !/ ‘/.test(now.text)) add('saying', 8 + (t - pr.year) / 400, 'A saying that slipped', `In ${pr.year} someone in ${p.village(i.villages[i.proverbs[pr.origin].v], t)} said: “${p.english(pr)}” ${i.proverbs[pr.origin].v === v.id ? 'The' : `In ${p.village(v, t)} the`} words have moved underneath it, and people now hear: “${now.text}”`, { v: v.id });
    }
    const seen = new Map();
    let only = null;
    for (let c = 0; c < N; c++) {
      const l = h.usual(v, c, t);
      if (!l) continue;
      const x = i.lexemes[l], r = x.root, f = h.formId(l, t), o = i.lexemes[r];
      if (!everywhere.has(r)) everywhere.set(r, { vs: new Set(), cs: new Set(), l, c, v });
      everywhere.get(r).vs.add(v.id); everywhere.get(r).cs.add(c);
      if (seen.has(r) && seen.get(r).l !== l) {
        const a = seen.get(r);
        if (h.formId(a.l, t) !== f) add('doublet', 7, 'Twins who don’t know it', `In ${p.village(v, t)}, ${p.word(a.l, t)} ${q(a.c)} and ${p.word(l, t)} ${q(c)} were once the same word. ${(i.lexemes[a.l].how === 'borrowed') !== (x.how === 'borrowed') ? 'One was handed down; the other came back from the neighbours, changed.' : 'They took different roads here, and nobody has introduced them.'}`, { w: l });
      } else seen.set(r, { l, c });
      if (o.how === 'compound' && t - o.year > 120) {
        const s = h.segs(l, t);
        if (syllables(s) <= 2 && o.c >= 0) add('hidden', 6 + (t - o.year) / 300, 'A word with two words inside', `${p.word(l, t)} ${q(c)} in ${p.village(v, t)} was once ${p.word(o.from[0], o.year)}-${p.word(o.from[1], o.year)}, ${q(o.parts[0])} and ${q(o.parts[1])}${o.c !== c ? `, made to mean ${q(o.c)}` : ''}. Nobody hears the seam any more.`, { w: l });
      }
      if (o.c >= 0 && o.c !== c && o.how !== 'name' && !CONCEPTS[c].kinC.includes(o.c)) {
        const path = [];
        for (const m of h.life(l, t)) { const k = m.kind === 'birth' ? m.x.c : m.kind === 'meaning' ? m.c : -1; if (k >= 0 && k !== c && !path.includes(k)) path.push(k); }
        if (path.length > 1 && path.length < 6) add('drift', 7 + path.length * .4, 'A long way from home', `${p.word(l, t)} means ${q(c)} in ${p.village(v, t)}. It has got there by way of ${list(path.map(q))}.`, { w: l });
      }
      if (!byForm.has(f)) byForm.set(f, []);
      byForm.get(f).push({ v, l, c, r });
      if (h.share(v, c, t) > .6 && CONCEPTS[c].cls !== 'g' && (!only || CONCEPTS[c].point < CONCEPTS[only.c].point)) only = x.how !== 'borrowed' && x.how !== 'inherited' && t - x.year > 40 ? { l, c, x } : only;
    }
    if (only) v.onlyHere = only;
  }
  for (const [r, a] of everywhere) {
    if (live.length > 5 && a.vs.size === live.length && t > 500 && CORES.has(a.c)) add('old', 4 + (CONCEPTS[a.c].cls === 'g' ? 0 : .8), 'What they all kept', `Every village on the island still says ${q(a.c)} with the word first spoken in the year ${i.lexemes[r].year}, though no longer in the same way.`, { c: a.c });
    if (a.vs.size === 1 && live.length > 4 && i.lexemes[r].how !== 'name' && t - i.lexemes[r].year > 60 && CONCEPTS[a.c].point < .5 && h.share(a.v, a.c, t) > .6) add('only', 5.5, 'Said in one place only', `${p.word(a.l, t)} ${q(a.c)} is heard in ${p.village(a.v, t)} and nowhere else on the island.`, { w: a.l });
  }
  for (const [, a] of byForm) for (let j = 1; j < a.length; j++) {
    const x = a[0], y = a[j];
    if (x.v !== y.v && x.r !== y.r && x.c !== y.c && h.segs(x.l, t).length > 2) { add('false', 6.2, 'False friends', `Say ${p.word(x.l, t)} in ${p.village(x.v, t)} and you have said ${q(x.c)}. Say it in ${p.village(y.v, t)} and you have said ${q(y.c)}. The likeness is an accident.`, { w: x.l }); break; }
  }
  for (const pl of i.places) {
    const v = i.villages[pl.v];
    if (pl.year > t - 200 || !h.alive(v, t)) continue;
    const parts = pl.parts.map((c) => h.usual(v, c, t)), then = i.lexemes[pl.l].from;
    const now = h.segs(pl.l, t);
    if (parts.every((l) => l) && parts.every((l) => { const s = h.segs(l, t); return s.length > now.length || bestSlice(now, s) > .34; })) {
      add('place', 6.6, 'A name nobody can read', `${p.village(v, t)} was named in ${pl.year}: ${p.word(then[0], pl.year)} and ${p.word(then[1], pl.year)}, ${pl.parts.map(gloss).map((g) => `‘${g}’`).join(' and ')}. The name wore down on its own, and no longer sounds like either.`, { v: v.id });
    }
  }
  // Two of a kind at most, strongest first.
  const count = {}, used = new Set();
  return out.sort((a, b) => b.weight - a.weight).filter((s) => { const k = JSON.stringify(s.go); if (used.has(k)) return false; count[s.kind] = (count[s.kind] || 0) + 1; if (count[s.kind] > 2) return false; used.add(k); return true; });
}

const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function bestSlice(long, short) {
  let b = 1;
  for (let k = 0; k + short.length <= long.length; k++) { const d = formDistance(long.slice(k, k + short.length), short); if (d < b) b = d; }
  return b;
}
