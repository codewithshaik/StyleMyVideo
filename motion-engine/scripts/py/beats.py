"""Beat + onset times for one audio file (librosa, ISC license).

Usage: beats.py <audio> <out.json>
Writes {"tempo": bpm, "beats": [s...], "onsets": [s...], "downbeats": [s...], "energy": [[t, rms]...]}.
Downbeats are every 4th beat starting at the strongest of the first four.
"""
import json
import sys
import numpy as np
import librosa

src, out = sys.argv[1], sys.argv[2]
y, sr = librosa.load(src, sr=22050, mono=True)
tempo, beat_frames = librosa.beat.beat_track(y=y, sr=sr, units='frames')
beats = librosa.frames_to_time(beat_frames, sr=sr)
onset_env = librosa.onset.onset_strength(y=y, sr=sr)
onsets = librosa.onset.onset_detect(onset_envelope=onset_env, sr=sr, units='time', backtrack=True)
strength = onset_env[beat_frames] if len(beat_frames) else np.array([])
phase = int(np.argmax([strength[i::4].mean() for i in range(min(4, len(strength)))])) if len(strength) >= 4 else 0
rms = librosa.feature.rms(y=y, hop_length=2205)[0]  # 10 values per second
json.dump({
    'tempo': float(np.atleast_1d(tempo)[0]),
    'beats': [round(float(b), 3) for b in beats],
    'onsets': [round(float(o), 3) for o in onsets],
    'downbeats': [round(float(b), 3) for b in beats[phase::4]],
    'energy': [[round(i / 10, 2), round(float(v), 4)] for i, v in enumerate(rms)],
}, open(out, 'w'))
