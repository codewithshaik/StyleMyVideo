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
# Transient times from a short-window RMS envelope (256-sample frames, 32-sample hop: under 6 ms of smear).
# librosa's default onset envelope uses a 2048-sample centred FFT and reads ~40 ms early, so it is not used.
HOP, FL = 32, 256
rms = librosa.feature.rms(y=y, frame_length=FL, hop_length=HOP, center=True)[0]
t_rms = np.arange(len(rms)) * HOP / sr
rise = np.diff(rms, prepend=rms[0])

def transient_near(c, win=0.06):
    m = (t_rms > c - win) & (t_rms < c + win)
    if not m.any() or rise[m].max() <= 0:
        return None
    return float(t_rms[m][np.argmax(rise[m])])
rows = []
for c in cuts:
    want = round(c * fps)
    lo, hi = max(1, want - 3), min(len(diffs), want + 4)
    if lo >= hi:
        continue
    # the cut is the FIRST frame whose change reaches half the window's biggest change (flashes and
    # punch-ins after a cut can change the picture as much as the cut itself)
    w = diffs[lo:hi]
    got = lo + int(np.argmax(w >= 0.5 * w.max()))
    a = transient_near(c)
    rows.append({'beat': c, 'cut_frame': got, 'picture_err_ms': round((got / fps - c) * 1000, 1),
                 'audio_onset_err_ms': None if a is None else round((a - c) * 1000, 1)})
pe = [abs(r['picture_err_ms']) for r in rows]
ae = [abs(r['audio_onset_err_ms']) for r in rows if r['audio_onset_err_ms'] is not None]
print(json.dumps({'cuts': len(rows), 'picture_max_ms': max(pe) if pe else None, 'picture_mean_ms': round(float(np.mean(pe)), 1) if pe else None,
                  'audio_max_ms': max(ae) if ae else None, 'audio_mean_ms': round(float(np.mean(ae)), 1) if ae else None,
                  'frame_ms': round(1000 / fps, 1), 'rows': rows}))
