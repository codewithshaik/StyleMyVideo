"""Peak time and duration of SFX files, so a hit's loudest moment can land on the beat.
Usage: sfx_timing.py <file>...  -> JSON {file: {"peak": s, "attack": s, "dur": s}}"""
import json
import sys
import numpy as np
import soundfile as sf

out = {}
for f in sys.argv[1:]:
    y, sr = sf.read(f, always_2d=True)
    m = np.abs(y).max(axis=1)
    win = max(1, int(sr * 0.005))  # 5 ms envelope
    env = np.convolve(m, np.ones(win) / win, mode='same')
    pk = int(np.argmax(env))
    # attack: first time the envelope reaches half of the peak (what the ear hears as "the hit")
    above = np.nonzero(env >= env[pk] * 0.5)[0]
    attack = int(above[0]) if len(above) else pk
    out[f] = {'peak': round(pk / sr, 4), 'attack': round(attack / sr, 4), 'dur': round(len(m) / sr, 4)}
print(json.dumps(out))
