"""Measure audio/visual sync of a rendered video against the job's timeline.

Usage: verify_sync.py <video.mp4> <timeline.json>
Prints JSON: for every cut in the timeline, the frame where the picture actually changes (largest
frame-to-frame difference near it) and the nearest audio onset, with errors in ms.
"""
import json
import sys
import numpy as np
import cv2
import librosa
import subprocess
import tempfile
import os

video, tl_path = sys.argv[1], sys.argv[2]
tl = json.load(open(tl_path))
fps = tl['fps']
cuts = []
for s in tl['scenes']:
    if s['layer'] == 'beatcut':
        cuts += [x['start'] for x in s['params']['shots'][1:]]
sfx = [s['params'].get('exactSec') for s in tl['scenes'] if s['layer'] == 'sfx']

cap = cv2.VideoCapture(video)
diffs, prev = [], None
while True:
    ok, f = cap.read()
    if not ok:
        break
    g = cv2.cvtColor(cv2.resize(f, (90, 160)), cv2.COLOR_BGR2GRAY).astype(np.float32)
    diffs.append(0.0 if prev is None else float(np.abs(g - prev).mean()))
    prev = g
diffs = np.array(diffs)
tmp = os.path.join(tempfile.mkdtemp(), 'a.wav')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', video, '-vn', '-ac', '1', '-ar', '22050', tmp], check=True)
y, sr = librosa.load(tmp, sr=22050, mono=True)
env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=64)
on = librosa.onset.onset_detect(onset_envelope=env, sr=sr, hop_length=64, units='time')
rows = []
for c in cuts:
    want = round(c * fps)
    lo, hi = max(1, want - 3), min(len(diffs), want + 4)
    if lo >= hi:
        continue
    got = lo + int(np.argmax(diffs[lo:hi]))
    a = on[np.argmin(np.abs(on - c))] if len(on) else None
    rows.append({'beat': c, 'cut_frame': got, 'picture_err_ms': round((got / fps - c) * 1000, 1),
                 'audio_onset_err_ms': None if a is None else round((a - c) * 1000, 1)})
pe = [abs(r['picture_err_ms']) for r in rows]
ae = [abs(r['audio_onset_err_ms']) for r in rows if r['audio_onset_err_ms'] is not None]
print(json.dumps({'cuts': len(rows), 'picture_max_ms': max(pe) if pe else None, 'picture_mean_ms': round(float(np.mean(pe)), 1) if pe else None,
                  'audio_max_ms': max(ae) if ae else None, 'audio_mean_ms': round(float(np.mean(ae)), 1) if ae else None,
                  'frame_ms': round(1000 / fps, 1), 'rows': rows[:8]}))
