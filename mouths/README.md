# Mouths

`low.mp3` and `high.mp3` each hold 330 short clips: one consonant, one vowel, and the consonant again, for every pair the island can need. Nearly every pair is there a second time as the last syllable of a word, down to where the breath gives out; those keys end in `$`. The `.json` beside each says where every clip is, where its sounds begin and end, and where each turn of the vocal folds falls.

The clips were made with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad, released under the Apache License 2.0, using its voices `am_michael` and `af_nova`. They were then cut, levelled and marked for this project. `tools/mouths.py` packs them.
