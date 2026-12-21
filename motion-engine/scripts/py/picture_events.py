"""Find the picture event each sound cue belongs to, so the sound can land on it.

Usage: picture_events.py <video.mp4> <cues.json>
cues.json: [{"id", "event": s, "swell": bool, "lo": s, "hi": s}]  (lo/hi bound the search window)
Prints JSON {id: seen_seconds | null}. A cue's picture event is the frame where the image changes most
inside its window (whooshes, risers: the peak of the change; hits: the first frame that reaches half of
it). Events weaker than the clip's own motion (a speaker gesturing) are not reported.
"""
import json
import sys

import cv2
import numpy as np

video, cues_path = sys.argv[1], sys.argv[2]
cues = json.load(open(cues_path))
cap = cv2.VideoCapture(video)
fps = cap.get(cv2.CAP_PROP_FPS) or 30
diffs, prev = [], None
while True:
    ok, f = cap.read()
    if not ok:
        break
    g = cv2.cvtColor(cv2.resize(f, (90, 160)), cv2.COLOR_BGR2GRAY).astype(np.float32)
    diffs.append(0.0 if prev is None else float(np.abs(g - prev).mean()))
    prev = g
diffs = np.array(diffs)


def nearest_event(w, base, lo, want, swell):
    """Frame of the picture event nearest `want` among the strong ones in window `w` (which starts at frame lo).
    An event is a run of frames above half the window's strongest change; a swell lands on the run's peak,
    a hit on its first frame."""
    thr = base + 0.5 * (w.max() - base)
    runs, k = [], 0
    while k < len(w):
        if w[k] >= thr:
            j = k
            while j + 1 < len(w) and w[j + 1] >= thr:
                j += 1
            runs.append((k, j))
            k = j + 1
        else:
            k += 1
    # a run already falling at the window's first frame is the tail of the event before, not this one
    runs = [(a, b) for a, b in runs if not (a == 0 and len(w) > 1 and w[1] <= w[0])]
    if not runs:
        return None
    if swell:
        pts = [lo + a + int(np.argmax(w[a:b + 1])) for a, b in runs]
    else:
        # a hit starts where the change jumps up: each run's first frame, and inside a run (another animation
        # still settling when this one starts) every frame where the change rises by at least half the biggest jump
        rise = np.diff(w, prepend=w[0])
        big = 0.5 * rise.max() if rise.max() > 0 else np.inf
        pts = [lo + a for a, b in runs] + [lo + k for a, b in runs for k in range(a + 1, b + 1) if rise[k] >= big]
    return min(pts, key=lambda x: abs(x - want))


out = {}
for c in cues:
    lo = max(1, int(round(c['lo'] * fps)))
    hi = min(len(diffs), int(round(c['hi'] * fps)) + 1)
    out[c['id']] = None
    if hi - lo < 2:
        continue
    w = diffs[lo:hi]
    base = float(np.median(diffs[max(1, lo - int(fps)):min(len(diffs), hi + int(fps))]))
    if w.max() <= base * 2.5 + 0.4:
        continue
    k = nearest_event(w, base, lo, c['event'] * fps, bool(c.get('swell')))
    out[c['id']] = None if k is None else k / fps
print(json.dumps(out))
