"""Per-frame head track from face detection (MediaPipe BlazeFace, Apache-2.0).

Usage: head.py <proxy.mp4> <blaze_face.tflite> <out.json>
Writes {"fps": f, "track": [[cx, cy, h] | null per frame]} with the face centre and face height
normalised to the frame. Detection runs on every frame (VIDEO mode), the biggest face wins, gaps up
to 1 s are interpolated, and the path is smoothed with a zero-lag filter: a forward and a backward
One-Euro pass averaged, so text follows the head without jitter and without trailing behind it.
"""
import json
import sys
import math
import numpy as np
import cv2
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

src, model, out = sys.argv[1], sys.argv[2], sys.argv[3]
cap = cv2.VideoCapture(src)
fps = cap.get(cv2.CAP_PROP_FPS) or 30
det = vision.FaceDetector.create_from_options(vision.FaceDetectorOptions(
    base_options=BaseOptions(model_asset_path=model), running_mode=vision.RunningMode.VIDEO, min_detection_confidence=0.4))

raw = []
i = 0
while True:
    ok, frame = cap.read()
    if not ok:
        break
    h, w = frame.shape[:2]
    # BlazeFace short-range works on 128x128; give it the upper 2/3 of a portrait frame as a square-ish crop
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    r = det.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), int(i * 1000 / fps))
    best = None
    for d in r.detections:
        b = d.bounding_box
        if best is None or b.width * b.height > best.width * best.height:
            best = b
    raw.append(None if best is None else [(best.origin_x + best.width / 2) / w, (best.origin_y + best.height / 2) / h, best.height / h])
    i += 1

n = len(raw)
arr = np.full((n, 3), np.nan)
for k, v in enumerate(raw):
    if v:
        arr[k] = v
# fill gaps up to 1 s by linear interpolation; hold edges
idx = np.arange(n)
for c in range(3):
    good = ~np.isnan(arr[:, c])
    if good.sum() >= 2:
        filled = np.interp(idx, idx[good], arr[good, c])
        # only accept interpolation across short gaps
        gap = np.zeros(n, bool)
        run = 0
        for k in range(n):
            run = run + 1 if not good[k] else 0
            gap[k] = run > fps
        arr[:, c] = np.where(gap, np.nan, filled)


def one_euro(x, min_cutoff=1.2, beta=0.4, d_cutoff=1.0):
    y = np.copy(x)
    dx_prev = 0.0
    def alpha(cut):
        tau = 1 / (2 * math.pi * cut)
        return 1 / (1 + tau * fps)
    for k in range(1, len(x)):
        if np.isnan(x[k]) or np.isnan(y[k - 1]):
            continue
        dx = (x[k] - y[k - 1]) * fps
        a_d = alpha(d_cutoff)
        dx_hat = a_d * dx + (1 - a_d) * dx_prev
        cut = min_cutoff + beta * abs(dx_hat)
        a = alpha(cut)
        y[k] = a * x[k] + (1 - a) * y[k - 1]
        dx_prev = dx_hat
    return y


sm = np.copy(arr)
for c in range(3):
    f = one_euro(arr[:, c])
    b = one_euro(arr[::-1, c])[::-1]
    sm[:, c] = (f + b) / 2
track = [None if np.isnan(r).any() else [round(float(r[0]), 4), round(float(r[1]), 4), round(float(r[2]), 4)] for r in sm]
found = sum(1 for t in track if t)
json.dump({'fps': fps, 'found': found, 'frames': n, 'track': track}, open(out, 'w'))
print(f'head track: {found}/{n} frames')
