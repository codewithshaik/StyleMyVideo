"""Where the one sound in each SFX file is, so it can be played alone and land exactly.

Usage: sfx_timing.py <file>...  -> JSON {file: {"peak", "attack", "start", "end", "dur"}} (seconds)
- attack: first time the envelope reaches half of the peak (what the ear hears as "the hit")
- peak:   the loudest moment of the first sound (a whoosh's or riser's climax)
- start:  where this sound's own material begins (quiet lead-in before it is skipped)
- end:    where it has died away (later hits in the same file, e.g. a pack of 6 clicks, are not played)
"""
import json
import subprocess
import sys
import tempfile
import os

import numpy as np
import soundfile as sf

out = {}
for f in sys.argv[1:]:
    try:
        y, sr = sf.read(f, always_2d=True)
    except Exception:
        tmp = os.path.join(tempfile.mkdtemp(), 'a.wav')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, tmp], check=True)
        y, sr = sf.read(tmp, always_2d=True)
    m = np.abs(y).max(axis=1)
    win = max(1, int(sr * 0.005))  # 5 ms envelope
    env = np.convolve(m, np.ones(win) / win, mode='same')
    # Packs hold several sounds (6 clicks, 4 pops): use the FIRST one that is at least half as loud as the
    # loudest, so a cue plays exactly one sound and its attack, peak and end all describe that one.
    gmax = env.max()
    above = np.nonzero(env >= gmax * 0.5)[0]
    attack = int(above[0]) if len(above) else int(np.argmax(env))
    # that sound's own peak: the loudest point before it first falls back under 15% of the loudest for 40 ms
    hold = int(sr * 0.04)
    k = attack
    while k < len(env) - hold and not (env[k:k + hold] < gmax * 0.15).all():
        k += max(1, hold // 8)
    pk = attack + int(np.argmax(env[attack:max(attack + 1, k)]))
    top = env[pk]
    above = np.nonzero(env[:pk + 1] >= top * 0.5)[0]
    attack = int(above[0]) if len(above) else pk
    # the sound's own start: walk back from the attack (or, for a swell, the peak) while it is still audible
    ref = attack
    i = ref
    quiet = top * 0.05
    while i > 0 and env[i] > quiet:
        i -= 1
    start = max(0, i)
    # the end: first 40 ms stretch after the peak where it stays under 6% of the peak
    low = env < top * 0.06
    end = len(env)
    j = pk
    while j < len(env) - hold:
        if low[j] and low[j:j + hold].all():
            end = j
            break
        j += max(1, hold // 4)
    out[f] = {'peak': round(pk / sr, 4), 'attack': round(attack / sr, 4), 'start': round(start / sr, 4),
              'end': round(min(len(env), end + int(sr * 0.03)) / sr, 4), 'dur': round(len(m) / sr, 4)}
print(json.dumps(out))
