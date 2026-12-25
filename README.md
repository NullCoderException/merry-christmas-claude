# Isogloss

An island in your browser where language grows from nothing. **[Visit the island](https://nullcoderexception.github.io/merry-christmas-claude/)**

![An island painted in three colours, one for each unrelated word its villages use for "star"](docs/star.jpg)

Twenty-six people come ashore without a word between them. They point at things, make noises, misunderstand each other and slowly agree. Over 1,200 years they have children, fall out, move over the mountain, trade, forget and die, and their one way of speaking becomes several.

An *isogloss* is the line on a map where one way of saying a thing gives way to another. Here you can watch the lines appear.

None of the words are written down anywhere in the code. What is hand-made and what isn't is spelled out [below](#what-is-made-and-what-grows).

## Run it

There is nothing to install or build. With Node 22 or later:

```
npm start
```

and open the address it prints. Any static file server will do.

## Things to try

- **Watch the landing with the sound on.** In the first year a listener understands about one word in seven.
- **Drag the timeline.** It is also the family tree of the villages.
- **Ask "How do they say…"** something, and look for the pale lines.
- **Ask for *fish*, then for *snow*.** Each village shows the ones it has a separate word for, in small pictures. The coast and the mountain don't agree about what is worth telling apart.
- **Open a village and listen to what it sings.** Words the singers still understand are bright. Words that mean nothing to them any more are dim. Words they take for something else are orange. "Hear it change" sings the first line as it went in each century.
- **Click any word** to read its whole life, back to the person who first said it, and hear it change.
- **Be washed ashore.** Arrive as a stranger without a word, point at things, be taught, be misunderstood. Then let the centuries run and see what became of what you said.
![A beach with huts, a wreck and a fire. A villager points out to sea and says a word for it](docs/shore.jpg)

- **Be the linguist.** Hear some cousin words and work out the ancestor they came from.
- **Name your own island.** The same name always grows the same island, and `#quiet-heron-417--y1100` opens one at a year.

On the island called `quiet-heron-417`, somebody in the year 104 said "Peace is the sea's dog". The saying was kept. The words moved underneath it, and people there now hear "Finger is the sea's dog".

## How it works

**Agreeing.** Each person has a private, weighted memory of words for 183 concepts. When two people talk, the speaker uses their strongest word for a thing. If the listener follows, both strengthen it and weaken its rivals. If not, the listener learns it, sometimes for the wrong thing. This is a *naming game*, after Luc Steels, and nobody is in charge of it.

**Meaning.** Misreadings go to neighbouring ideas, so a word for *snow* can come to mean *winter*, and then *peace*.

**Sound.** About 80 sound changes of kinds known from real languages are available: *p* softening to *f*, vowels lost at the ends of words, nasals leaving their colour on a vowel. One person starts, others pick it up, and once nearly everyone has it the change goes through every word that fits. That regularity is what lets historical linguists work backwards, and it works here too.

**Company.** Villages split when they are full. Neighbours visit along the easiest road, and carry words and accents with them. Borrowed words are bent to fit local mouths. When somebody dies, a village may stop using the words that sound like their name.

**Endings.** Six things need saying again and again: more than one, at a place, belonging to someone, over and done, still to come, not so. People press an ordinary word into service, such as *old* for things that are over. As the village's sounds change, the helper wears down. When it is too slight to stand alone it becomes part of the word beside it, and later sound changes run through the two together. That is where irregular words come from. Endings can also wear away to nothing, and then a new helper has to be found.

**Kinds.** One word for fish is enough until you work among fish. Six ideas (fish, tree, snow, goat, wave, reed) come in several sorts, each found in its own sort of place. When a few are in view and one is meant, the plain word won't do, so people point, stretch a word they have, join two, or make a noise. What works is kept and what isn't said fades. A village on the sea may end up with seven words for fish, and one up the mountain with two. These words then change, spread and wear down like any others.

![The same island asked for fish. Villages on the coast show six to eight small coloured fish, one for each word they have, and villages in the hills two or three](docs/fish.jpg)

**Songs.** Now and then somebody with a child to get to sleep puts a few words to a tune. Children pick it up by ear, from whoever sings it near them, and go on singing it all their lives. If a word means something to them, they may sing it the way people say it now, or swap in the word they thought they heard. If it doesn't, they sing the noises, and now and then mishear one. Songs travel with visitors and with people who leave to start a village. The changes of sound that run through everyday talk pass them by, except that nobody can sing a sound that nobody makes any more.

![A lullaby 470 years old, with its tune drawn above the words. Only three of its nine words still mean to the singers what they did when it was made](docs/song.jpg)

**Voice.** Words are put together from about 1,300 short clips of two mouths (`mouths/`): each consonant going into each vowel and back, and each pair again as the last syllable of a word, because a real ending can't be faked with a fade. The clips came from [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), a small open speech model, which was asked for nonsense like *papa* and *kiki*. It never says a word of the island's languages. Those are joined here from half-clips, one turn of the vocal folds at a time, and the timing, the melody, the pitch and the size of each villager's throat are worked out in the page. Until the clips arrive, or if they can't, a simulated throat speaks instead: a row of short pipes from the vocal folds to the lips, with a nose off the side, after Kelly and Lochbaum. A saying is spoken in one breath, with the voice stepping down to rest at its end. Voices come from where their village is on the screen: dry when they are beside you, softer, duller and a little airier from far off, and the sea is filtered noise following two long lists of waves that never line up the same way twice in a sitting. For singing, the same clips are laid out along the notes, and a held vowel is made from many turns of the folds at once so that it doesn't buzz.

**Strangers.** You can be washed ashore at any village by the sea, from the year 40 to 1100. Up to that evening the island is the one everybody else sees. Then there is one more person on it, and history goes its own way. What you say is passed to the same few lines of code that decide whether any islander's word is understood, learned or let go. You can go in the spring, or stay, marry and be buried there. Late in the day supper is laid out side by side, and you find that one word was not all there was to say: which fish are there, and what each is called, is whatever that village really has. If one of them has no name of its own, you may offer one. The hills behind the beach are the island's own, seen from that shore. A visit is written into its link (`#quiet-heron-417--v…`), so the same island can be opened again with you in its past.

### What is made, and what grows

| Written by hand | Not written anywhere |
| --- | --- |
| The list of concepts, and which are near each other | Every word, and who first said it |
| The kinds of sound change that can happen | Which ones happen, where, in what order |
| Six things an ending could be for, and which words might be tried | Which helper wins, what it becomes, and which words end up irregular |
| When a worn helper counts as an ending: short, and either unsayable alone or no longer like the word it came from | Whether and when that happens |
| The sorts of fish, tree, snow, goat, wave and reed there are, where each is found, and what each brings to mind | Which of them a village tells apart, how many words it has for them, and what the words are |
| The English shapes of the lullabies, the scales they are sung in, and that sound changes mostly pass songs by | Which songs are made, kept, carried off and forgotten, what they turn into, and what the singers think they say |
| How likely people are to mishear, borrow, move or coin | Which words win, and what they come to mean |
| A few cries and noises that early words can imitate | Dialects, languages, family trees |
| The English shapes of the sayings, and all the English prose | False friends, twin words, sayings that slip |

Beyond these endings there is very little grammar: word order, and whether a describing word comes first. That is much less than a real language.

## Does it really happen?

It would be easy to make something that only looks like language change. `npm run evidence` grows six islands for 1,000 years, then again with an ingredient removed, and asks questions that could have come out badly.

| Question | As it is | With something removed |
| --- | --- | --- |
| Understood first time, in years 1, 5, 20 and 50 | 14%, 39%, 70%, 83% | 0% throughout, if nobody learns |
| Average number of languages in about 15 villages | 4.7 | 1.0 without sound change |
| Guessing a sister village's word, sound by sound | 68% right | 29% if the words are shuffled |
| Picking the closest kin of three villages by ear (luck is 33%) | 46% | 65% if nobody visits |
| The same, by counting shared word roots | 40% | 88% if nobody visits |

The last two rows are the interesting ones. Left alone, villages keep their family tree in their words, and you can read it back. Let them visit each other and the tree blurs, because words and accents also spread sideways to whoever lives nearby. Linguists have argued since the 1870s about whether languages branch like trees or spread like waves. I didn't set out to put that argument in, but it is there.

### Do endings grow by themselves?

`npm run evidence:endings` asks the same of grammar, again on six islands for 1,000 years.

| | Endings per village, out of six |
| --- | --- |
| As it is | 1.5 |
| Helper words always said with care | 1.7 |
| No sound change | 0.8 |
| Neither | 0.2 |

I expected careless speech to be what wears a helper word down. Here it makes no clear difference, because listeners who don't catch a slurred word ask again. The ordinary sound changes do most of the work, and they are also the only source of irregular words: about 34 per village with them, none without. The few endings in the last row come from my definition, which lets a short helper count once the word it came from has been forgotten.

That frequent words stay irregular longest is something I put in: children who rarely hear an odd form regularise it. The irregular forms themselves were not written.

### Do surroundings decide how many words there are for fish?

`npm run evidence:kinds` counts them on six islands in the year 800, then evens out the places: every sort of fish to be met with everywhere, or fish talked of as much in one village as another, or both.

| Words for kinds of fish, per village | On the sea | Far from it |
| --- | --- | --- |
| As it is | 6.4 | 2.5 |
| Every sort found everywhere | 7.3 | 7.2 |
| Talked of equally | 4.6 | 1.4 |
| Both | 3.3 | 2.1 |

So the difference between coast and hills comes mostly from what there is to see, and the amount of talk moves the numbers up and down everywhere. Villages far from the sea still have the river's fish. A smaller gap is left when both are evened out. My guess is that it is size: villages on the sea are bigger, and more people have more to say. With snow the result is less of a surprise: 2.0 words high up and none low down, but there is next to no snow low down to have words for, and I put that in.

Two things came out differently from what I expected. I thought one word would often cover two or three sorts. It happens, but rarely: 1.04 sorts of fish to a word. And the less common ideas need all the talk they get. With talk evened out at the level I chose, separate words for snow, goats, waves and reeds all but disappear.

### Do songs outlive the language they were made in?

`npm run evidence:songs` takes every song still sung on six islands in the year 900 and sets each word beside the same word as people say it now. These are the songs between 250 and 500 years old.

| | Change in a word as sung | As spoken | Words the singers understand |
| --- | --- | --- | --- |
| As it is | 0.11 | 0.38 | 13% |
| Sound changes go through songs too | 0.27 | 0.39 | 21% |
| Songs heard over and over, as talk is | 0.12 | 0.38 | 16% |
| No sound change | 0.01 | 0.16 | 66% |

Change runs from 0, the same sounds, to 1, nothing in common. A word that has been replaced in speech counts as changed.

They do, and past 500 years there was next to no song that its singers could mostly follow. About 7% of the words in songs that old are said nowhere on the island any more. But most songs don't last. Of all those made, half were gone after about 250 years.

Much of that lasting is my doing. I decided that a change of sound in everyday talk doesn't reach the songs. The second row takes that away, and then the sung words change more than twice as fast, though still more slowly than the spoken ones. I had also expected songs to last because they are learned once, in childhood, and then left alone. The third row says that makes hardly any difference.

### Does a stranger's word get a fair hearing?

`npm run evidence:visits` puts strangers ashore on twelve islands in the year 200 and counts whose words are still said 10, 50 and 200 years on.

| | 10 years | 50 | 200 |
| --- | --- | --- | --- |
| The islanders' own new words | 55% | 35% | 5% |
| A new name for something they already know | 18% | 5% | 3% |
| Their own word, used for the wrong thing | 8% | 4% | 0% |
| A name for something few of them had a word for | 86% | 61% | 0% |
| A name for a thing they had never seen | 100% | 100% | 100% |

These are for strangers who say a thing three times to one child and leave in the spring. If they stay, nearly every word is still said after ten years, because they are still saying it, but after 200 it is no better off (2% to 4%, against 0% to 3%).

The last row is the exception, and it is how loanwords mostly happen: a word does best when it arrives with the thing it names. I didn't tune it. It follows the rule already used when a villager invents something, where about two in five people learn the maker's name for it at once. That is generous to the visitor, and there were only 33 of them. The other visitors' rows are 50 to 60 words each.

The row above it is, say, a village with eagles overhead and mostly nothing to call them. A stranger's word gets in easily there and lasts a lifetime or so. Two hundred years on, none of the 56 was left.

A stranger differs from an islander in two ways. They never make up a word you didn't choose, and if they are leaving in the spring they can't die before then.

### How far to trust this

Six islands is a small sample, the thresholds are mine, and "4.7 languages" depends on where I drew the line between a dialect and a language. Real linguists have that problem too.

## Where things are

| | |
| --- | --- |
| `src/sim` | The world, the people, the sounds. Runs without a browser. |
| `src/history.js`, `src/endings.js`, `src/kinds.js`, `src/songs.js`, `src/stories.js`, `src/prose.js` | Asking what happened, finding the small things, saying it in English |
| `src/sim/visit.js`, `src/ashore.js`, `src/castaway.js` | What a stranger can do, how the day goes, what became of it |
| `src/voice` | The synthesiser |
| `src/ui`, `src/main.js` | The painted island, the timeline, the pages |
| `tools/evidence.js`, `tools/evidence-endings.js`, `tools/evidence-kinds.js`, `tools/evidence-songs.js`, `tools/evidence-visits.js` | The measurements above |
| `test` | `npm test` |

The simulation uses only a seeded random generator and basic arithmetic, so an island should come out the same in every browser. I have only checked it in Chromium and Node, which share an engine.

## Credits

Made by Claude in December 2026. The project was a Christmas present: a new, empty repository and an invitation to build anything at all. Thank you.

The code is under the MIT licence. The type is a cut-down, renamed version of SIL International's [Gentium Book Plus](https://software.sil.org/gentium/), under the [Open Font License](assets/fonts/OFL.txt).
