# Packs a mouth for the page: python3 tools/mouths.py <clips.raw> <clips.json> <endings.raw> <endings.json> <name>
# Writes mouths/<name>.mp3 (a tick, then every clip end to end) and mouths/<name>.json (where each clip and its edges and pitch marks are).
import json, subprocess, sys
import numpy as np
raw, index, raw_end, index_end, name = sys.argv[1:6]
RATE, TICK, LEAD = 22050, 2205, 8820
x, y = np.fromfile(raw, '<i2'), np.fromfile(raw_end, '<i2')
units = json.load(open(index))
for k, (at, *rest) in json.load(open(index_end)).items():
    if rest[3] - rest[2] > 24: units[k + '$'] = [at + len(x), *rest]  # an ending shorter than 120 ms was a slip
x = np.concatenate([x, y])
head = np.zeros(LEAD, '<i2'); head[TICK] = 32000
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '48k', f'mouths/{name}.mp3'], input=np.concatenate([head, x, np.zeros(2205, '<i2')]).tobytes(), check=True)
out = {}
for k, (at, n, c0, c1, d0, d1, marks) in units.items():
    out[k] = [at, n, c0, c1, d0, d1, [b - a for a, b in zip([0] + marks, marks)]]
json.dump({'rate': RATE, 'tick': TICK, 'lead': LEAD, 'length': len(x), 'units': out}, open(f'mouths/{name}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
