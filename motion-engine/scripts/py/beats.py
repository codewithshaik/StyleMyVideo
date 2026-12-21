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
# Track beats on the low band (kick/bass) where the pulse lives; full-band tracking locks onto hats/off-beats.
low_env = librosa.onset.onset_strength(y=y, sr=sr, fmax=250, n_mels=16)
tempo, beat_frames = librosa.beat.beat_track(onset_envelope=low_env, sr=sr, start_bpm=110, units='frames')
if len(beat_frames) < 4:  # no clear low end (e.g. acoustic): fall back to the full band
    tempo, beat_frames = librosa.beat.beat_track(y=y, sr=sr, units='frames')
beats = librosa.frames_to_time(beat_frames, sr=sr)
onset_env = librosa.onset.onset_strength(y=y, sr=sr)
onsets = librosa.onset.onset_detect(onset_envelope=onset_env, sr=sr, units='time', backtrack=True)
# Refine each beat to the transient: a fine onset envelope (hop 64 @ 22.05 kHz = 2.9 ms) and the
# strongest attack within +-70 ms of librosa's grid beat. Cuts and SFX then land on the hit you hear.
HOP = 64
fine_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=HOP, n_fft=1024, fmax=250, n_mels=16)
fine_t = librosa.frames_to_time(np.arange(len(fine_env)), sr=sr, hop_length=HOP)
def refine(t):
    lo, hi = np.searchsorted(fine_t, [t - 0.07, t + 0.07])
    if hi <= lo:
        return t
    i = lo + int(np.argmax(fine_env[lo:hi]))
    # the onset envelope peaks a few ms after the attack starts; step back to where it crosses half the peak
    j = i
    while j > lo and fine_env[j - 1] > fine_env[i] * 0.5:
        j -= 1
    return float(fine_t[j])
beats = np.array([refine(b) for b in beats])
# The tracker often skips the first/last beats; extend by the median period while a real hit is there.
def strength_at(t):
    lo, hi = np.searchsorted(fine_t, [t - 0.03, t + 0.03])
    return float(fine_env[lo:hi].max()) if hi > lo else 0.0
if len(beats) >= 4:
    period = float(np.median(np.diff(beats)))
    ref = np.median([strength_at(b) for b in beats])
    dur = len(y) / sr
    while beats[0] - period > -0.02 and strength_at(beats[0] - period) > 0.35 * ref:
        beats = np.insert(beats, 0, max(0.0, refine(beats[0] - period)))
    while beats[-1] + period < dur - 0.05 and strength_at(beats[-1] + period) > 0.35 * ref:
        beats = np.append(beats, refine(beats[-1] + period))
strength = onset_env[beat_frames] if len(beat_frames) else np.array([])
phase = int(np.argmax([strength[i::4].mean() for i in range(min(4, len(strength)))])) if len(strength) >= 4 else 0
rms = librosa.feature.rms(y=y, hop_length=2205)[0]  # 10 values per second
json.dump({
    'tempo': float(np.atleast_1d(tempo)[0]),
    'beats': [round(float(b), 4) for b in beats],
    'grid': 'refined-to-transient',
    'onsets': [round(float(o), 3) for o in onsets],
    'downbeats': [round(float(b), 3) for b in beats[phase::4]],
    'energy': [[round(i / 10, 2), round(float(v), 4)] for i, v in enumerate(rms)],
}, open(out, 'w'))
