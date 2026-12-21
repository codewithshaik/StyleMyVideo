"""Synthesise a simple drum + bass loop (original audio, no samples) for beat-cut tests.
Usage: synth_beat.py <out.wav> <bpm> <seconds>"""
import sys
import numpy as np
import soundfile as sf

out, bpm, secs = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
sr = 44100
n = int(sr * secs)
y = np.zeros(n)
beat = 60 / bpm
t = np.arange(int(sr * 0.5)) / sr
kick = np.sin(2 * np.pi * (50 + 120 * np.exp(-t * 30)) * t) * np.exp(-t * 9)
rng = np.random.default_rng(1)
snare = (rng.standard_normal(len(t)) * 0.6 + np.sin(2 * np.pi * 190 * t)) * np.exp(-t * 18)
hat = rng.standard_normal(int(sr * 0.05)) * np.exp(-np.arange(int(sr * 0.05)) / sr * 90) * 0.25
bassline = [55, 55, 65.4, 49]


def put(sig, at, gain):
    i = int(at * sr)
    j = min(n, i + len(sig))
    if i < n:
        y[i:j] += sig[: j - i] * gain


k = 0
at = 0.0
while at < secs:
    put(kick, at, 0.9 if k % 2 == 0 else 0.6)
    if k % 2 == 1:
        put(snare, at, 0.5)
    put(hat, at + beat / 2, 1.0)
    f = bassline[(k // 4) % 4]
    bt = np.arange(int(sr * beat * 0.9)) / sr
    put(np.sin(2 * np.pi * f * bt) * np.exp(-bt * 3) * 0.35, at, 1.0)
    k += 1
    at += beat
y /= np.max(np.abs(y)) * 1.1
sf.write(out, y.astype(np.float32), sr)
