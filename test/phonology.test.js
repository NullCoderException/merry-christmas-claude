import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, spell, applyRule, RULES, SEG, sayable, formDistance, stressIndex, syllables, ruleSign } from '../src/sim/phonology.js';

const rule = (name) => { const r = RULES.find((x) => x.name === name); assert.ok(r, name); return r; };
const change = (name, word, stress = 'penult') => spell(applyRule(rule(name), parse(word), stress));

test('famous changes come out the way they did in life', () => {
  assert.equal(change('voicing', 'v i t a'), 'vida');                         // Latin vita, Spanish vida
  assert.equal(change('clusters double', 'o k t o'), 'otto');                 // Latin octo, Italian otto
  assert.equal(change('a vowel before s-clusters', 's k o l a'), 'eskola');   // Latin schola, Spanish escuela
  assert.equal(change('softening before front vowels', 'k e n t o'), 'čento'); // Latin centum, Italian cento
  assert.equal(change('diphthongs smooth', 'a u r o'), 'ōro');                // Latin aurum, Italian oro
  assert.equal(change('i-mutation of back vowels', 'f o t i'), 'föti');       // the step before feet
  assert.equal(change('long vowels break', 't iː m'), 'taim');                // English time
  assert.equal(change('nasal vowels appear', 'b o n'), 'bõ');                 // French bon
  assert.equal(change('hushing of p', 'p a t e r'), 'fater');
});

test('a change only happens where its surroundings allow', () => {
  assert.equal(change('voicing', 't a t a'), 'tada');
  assert.equal(change('softening before i', 't a t i'), 'taci');
  assert.equal(change('final devoicing', 'd i d'), 'dit');
  assert.equal(change('loss of final short vowels', 'm a t a'), 'mat');
});

test('no change ever leaves a word that cannot be said', () => {
  const words = ['p a', 'a', 'm a t a k i', 's k o n d u', 'a i', 'k r e k', 'h u', 't aː', 'n a ŋ i s', 'ʔ a ʔ', 'b ã'.normalize('NFD'), 'a h t e m p i'];
  for (const w of words) {
    const s = parse(w);
    if (!sayable(s)) continue;
    for (const r of RULES) for (const st of ['initial', 'penult', 'final']) {
      const o = applyRule(r, s, st);
      assert.ok(o.length > 0, `${r.name} emptied ${w}`);
      assert.ok(o.every((x) => SEG[x]), `${r.name} made a sound that does not exist, from ${w}`);
      assert.ok(o === s || sayable(o), `${r.name} made ${spell(o)} from ${w}`);
    }
  }
});

test('every change can be written down', () => { for (const r of RULES) { assert.match(ruleSign(r), /→/); assert.ok(r.say && r.note, r.name); } });

test('stress, syllables and distance', () => {
  const w = parse('m a t a k i');
  assert.equal(syllables(w), 3);
  assert.deepEqual(['initial', 'penult', 'final'].map((s) => stressIndex(w, s)), [1, 3, 5]);
  assert.equal(formDistance(w, w), 0);
  assert.ok(formDistance(parse('p a t a'), parse('b a t a')) < formDistance(parse('p a t a'), parse('l u n i')));
});
