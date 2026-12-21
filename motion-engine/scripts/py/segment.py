"""Person matte for one video: writes an 8-bit grayscale mask video (raw frames on stdout).

Usage: segment.py <proxy.mp4> <model.tflite> [anchor.json]
Frames are read with OpenCV, segmented with MediaPipe Image Segmenter in
overlapping square tiles (the models are 256x256, so a 9:16 frame squeezed
into one pass loses the head outline), refined with a guided filter against
the frame, and smoothed over time. The caller pipes stdout into ffmpeg.
"""
import sys
import numpy as np
import cv2
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

src, model = sys.argv[1], sys.argv[2]
anchor_path = sys.argv[3] if len(sys.argv) > 3 else None
import json
kind = 'multiclass' if 'multiclass' in model else 'selfie'

seg = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
    base_options=BaseOptions(model_asset_path=model), output_confidence_masks=True,
    running_mode=vision.RunningMode.IMAGE))


def person(rgb):
    r = seg.segment(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
    m = r.confidence_masks[0].numpy_view()[..., 0] if r.confidence_masks[0].numpy_view().ndim == 3 \
        else r.confidence_masks[0].numpy_view()
    return (1.0 - m) if kind == 'multiclass' else m


def tiled(rgb):
    h, w = rgb.shape[:2]
    side = min(h, w)
    acc = np.zeros((h, w), np.float32)
    cnt = np.zeros((h, w), np.float32)
    n = 1 if h == w else 3
    for i in range(n):
        if h > w:
            y = round(i * (h - side) / max(1, n - 1)); x = 0
        else:
            x = round(i * (w - side) / max(1, n - 1)); y = 0
        tile = rgb[y:y + side, x:x + side]
        m = cv2.resize(person(tile).astype(np.float32), (side, side), interpolation=cv2.INTER_LINEAR)
        # Feathered weights so neighbouring tiles blend without a seam.
        ramp = np.minimum(np.linspace(0, 1, side), np.linspace(1, 0, side)) * 2
        ramp = np.clip(ramp, 0.05, 1).astype(np.float32)
        wgt = ramp[:, None] if h > w else ramp[None, :]
        wgt = np.broadcast_to(wgt, (side, side))
        acc[y:y + side, x:x + side] += m * wgt
        cnt[y:y + side, x:x + side] += wgt
    # Whole-frame pass keeps the body coherent where tiles disagree.
    whole = cv2.resize(person(rgb).astype(np.float32), (w, h), interpolation=cv2.INTER_LINEAR)
    return 0.7 * acc / np.maximum(cnt, 1e-3) + 0.3 * whole


def guided(I, p, r=12, eps=1e-3):
    box = lambda x: cv2.boxFilter(x, -1, (r, r))
    mI, mp_ = box(I), box(p)
    a = (box(I * p) - mI * mp_) / (box(I * I) - mI * mI + eps)
    b = mp_ - a * mI
    return box(a) * I + box(b)


cap = cv2.VideoCapture(src)
prev = None
track = []  # per frame: top of the subject and x-centre of the head band, normalised
out = sys.stdout.buffer
while True:
    ok, bgr = cap.read()
    if not ok:
        break
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    m = tiled(rgb)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
    m = np.clip(guided(gray, m), 0, 1)
    m = m if prev is None else 0.65 * m + 0.35 * prev  # temporal smoothing
    prev = m
    a = np.clip((m - 0.35) / 0.3, 0, 1)
    a = a * a * (3 - 2 * a)  # smoothstep: firm core, soft edge
    out.write((a * 255).astype(np.uint8).tobytes())
    h, w = a.shape
    rows = np.where(a[:, w // 8: w - w // 8].max(axis=1) > 0.5)[0]
    if len(rows):
        top = int(rows[0])
        band = a[top: top + max(8, h // 12)]
        cols = band.sum(axis=0)
        cx = float((cols * np.arange(w)).sum() / max(cols.sum(), 1e-6)) / w
        track.append([round(top / h, 4), round(cx, 4)])
    else:
        track.append(None)
cap.release()
if anchor_path:
    good = [t for t in track if t]
    med = [float(np.median([t[0] for t in good])), float(np.median([t[1] for t in good]))] if good else [0.1, 0.5]
    json.dump({'top': med[0], 'cx': med[1], 'track': track}, open(anchor_path, 'w'))
