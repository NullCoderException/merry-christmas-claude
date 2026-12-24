"""Cut Gentium Book Plus down to what the island needs.

Usage: python tools/font.py <folder with GentiumBookPlus-*.woff2>
Gentium is (c) SIL International, under the Open Font License, which asks that
altered versions carry another name. Hence "Isogloss Serif".
"""
import sys
from fontTools import subset
from fontTools.ttLib import TTFont

SRC = sys.argv[1]
U = set(range(0x20, 0x7F)) | set(range(0xA0, 0x250)) | set(range(0x250, 0x2B0)) | set(range(0x300, 0x334))
U |= {0x2B0, 0x2B7, 0x2BB, 0x2BC, 0x2C8, 0x2CC, 0x2D0, 0x3B2, 0x3B8, 0x3C7, 0x278} | set(range(0x1E00, 0x1F00))
U |= {0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x2022, 0x2032, 0x2081, 0x2082, 0x2190, 0x2192, 0x2205, 0x2212, 0x00D7, 0x221A}
for style in ("Regular", "Italic", "Bold"):
    f = TTFont(f"{SRC}/GentiumBookPlus-{style}.woff2")
    o = subset.Options()
    o.layout_features = ["kern", "liga", "mark", "mkmk", "ccmp", "locl", "smcp", "onum", "lnum"]
    o.flavor = "woff2"
    o.hinting = False
    o.name_IDs = ["*"]
    s = subset.Subsetter(o)
    s.populate(unicodes=U)
    s.subset(f)
    for n in f["name"].names:
        t = n.toUnicode()
        if n.nameID in (1, 3, 4, 6, 16):
            n.string = t.replace("Gentium Book Plus", "Isogloss Serif").replace("GentiumBookPlus", "IsoglossSerif")
    f.flavor = "woff2"
    f.save(f"assets/fonts/isogloss-serif-{style.lower()}.woff2")
