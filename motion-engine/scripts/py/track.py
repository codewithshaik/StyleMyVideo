"""Track one point through a video (OpenCV pyramidal Lucas-Kanade, Apache-2.0).

Usage: track.py <video> <x> <y> <t_seconds> <out.json>
x, y are normalised (0..1) at time t. A cluster of corner features around the
point is tracked forward and backward from t; the point moves by the median
feature displacement, so one bad feature does not drag it. Output: per-frame
[x, y] normalised, or null once tracking is lost.
"""
import json
import sys
import cv2
import numpy as np

src, x0, y0, t0, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]), sys.argv[5]
cap = cv2.VideoCapture(src)
fps = cap.get(cv2.CAP_PROP_FPS) or 30
frames = []
while True:
    ok, f = cap.read()
    if not ok:
        break
    frames.append(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY))
h, w = frames[0].shape
start = min(len(frames) - 1, max(0, round(t0 * fps)))
lk = dict(winSize=(31, 31), maxLevel=4, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 30, 0.01))


def seed(gray, p):
    r = int(min(w, h) * 0.08)
    mask = np.zeros_like(gray)
    cv2.circle(mask, (int(p[0]), int(p[1])), r, 255, -1)
    pts = cv2.goodFeaturesToTrack(gray, maxCorners=60, qualityLevel=0.01, minDistance=5, mask=mask)
    return pts if pts is not None else np.array([[p]], np.float32)


def run(order):
    res = {}
    p = np.array([x0 * w, y0 * h], np.float32)
    pts = seed(frames[start], p)
    prev = frames[start]
    res[start] = p.copy()
    for i in order:
        nxt, st, _ = cv2.calcOpticalFlowPyrLK(prev, frames[i], pts, None, **lk)
        good = st.reshape(-1) == 1
        if good.sum() < 3:
            break
        d = np.median((nxt[good] - pts[good]).reshape(-1, 2), axis=0)
        p = p + d
        if not (0 <= p[0] < w and 0 <= p[1] < h):
            break
        res[i] = p.copy()
        pts, prev = nxt[good].reshape(-1, 1, 2), frames[i]
        if len(pts) < 12:
            pts = seed(prev, p)  # re-seed when features drift away
    return res


track = {**run(range(start + 1, len(frames))), **run(range(start - 1, -1, -1))}
json.dump([[round(float(track[i][0] / w), 4), round(float(track[i][1] / h), 4)] if i in track else None
           for i in range(len(frames))], open(out, 'w'))
