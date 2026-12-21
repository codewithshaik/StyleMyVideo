"""Measure audio/visual sync of a rendered video against the job's timeline.

Usage: verify_sync.py <video.mp4> <timeline.json> [sfx-stem.wav]
Prints JSON with two parts:
- cuts: for every beat cut, the frame where the picture changes and the nearest audio onset (errors in ms).
- cues: for every sound effect, when its transient is heard and when the picture event it belongs to
  happens. The sound is measured on the SFX-only stem when there is one (speech can't mask it), and the
  picture event is the frame where the image changes most around the cue (a caption landing, a toggle
  flipping, a transition covering the frame). Hits are measured at their attack, whooshes and risers at
  their peak, against the onset (hits) or the peak (whooshes) of the picture change.
"""
import json
import os
import subprocess
import sys
import tempfile

import cv2
import librosa
import numpy as np
import soundfile as sf

video, tl_path = sys.argv[1], sys.argv[2]
stem = sys.argv[3] if len(sys.argv) > 3 and os.path.exists(sys.argv[3]) else None
tl = json.load(open(tl_path))
fps = tl['fps']
cuts, swaps = [], set()
for s in tl['scenes']:
    if s['layer'] == 'beatcut':
        cuts += [x['start'] for x in s['params']['shots'][1:]]
    elif s['layer'] == 'promo' and s['params'].get('cut'):
        cuts.append(s['startFrame'] / fps)
        swaps.add(cuts[-1])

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


def load(path):
    tmp = os.path.join(tempfile.mkdtemp(), 'a.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-vn', '-ac', '1', '-ar', '22050', tmp], check=True)
    y, _ = librosa.load(tmp, sr=22050, mono=True)
    return y


SR = 22050
# Transient times from a short-window RMS envelope (256-sample frames, 32-sample hop: under 6 ms of smear).
# librosa's default onset envelope uses a 2048-sample centred FFT and reads ~40 ms early, so it is not used.
HOP, FL = 32, 256


def envelope(y):
    rms = librosa.feature.rms(y=y, frame_length=FL, hop_length=HOP, center=True)[0]
    return np.arange(len(rms)) * HOP / SR, rms


t_mix, rms_mix = envelope(load(video))
rise_mix = np.diff(rms_mix, prepend=rms_mix[0])


def transient_near(c, win=0.06):
    m = (t_mix > c - win) & (t_mix < c + win)
    if not m.any() or rise_mix[m].max() <= 0:
        return None
    return float(t_mix[m][np.argmax(rise_mix[m])])


rows = []
for c in cuts:
    want = round(c * fps)
    lo, hi = max(1, want - 3), min(len(diffs), want + 4)
    if lo >= hi:
        continue
    # the cut is the FIRST frame whose change reaches half the window's biggest change (flashes and
    # punch-ins after a cut can change the picture as much as the cut itself)
    w = diffs[lo:hi]
    # (an app-promo scene rushes out in a zoom blur before its hard swap: there the cut is the biggest change)
    got = lo + int(np.argmax(w) if c in swaps else np.argmax(w >= 0.5 * w.max()))
    a = transient_near(c)
    rows.append({'beat': c, 'cut_frame': got, 'picture_err_ms': round((got / fps - c) * 1000, 1),
                 'audio_onset_err_ms': None if a is None else round((a - c) * 1000, 1)})

# ---- every sound cue against its own event
SWELL = ('whoosh', 'riser')
cue_rows = []
timing_cache = {}


def file_timing(path):
    """attack (half-peak) and peak time of a sound file, like sfx_timing.py."""
    if path not in timing_cache:
        try:
            y, sr = sf.read(path, always_2d=True)
            m = np.abs(y).max(axis=1)
            win = max(1, int(sr * 0.005))
            env = np.convolve(m, np.ones(win) / win, mode='same')
            pk = int(np.argmax(env))
            above = np.nonzero(env >= env[pk] * 0.5)[0]
            timing_cache[path] = (float(above[0]) / sr if len(above) else pk / sr, pk / sr)
        except Exception:
            timing_cache[path] = None
    return timing_cache[path]


pub = os.path.join(os.path.dirname(tl_path), 'analysis')
cue_cache = {}


def cue_wave(path, rate, trim, end=None):
    key = (path, round(rate, 4), round(trim, 4), end)
    if key not in cue_cache:
        y, sr = sf.read(path, always_2d=True)
        y = y.mean(axis=1)
        # what the mixer plays: from `trim` (file seconds), sped up by `rate`, at the stem's rate
        y = y[int(trim * sr):int(end * sr) if end else None]
        n_out = int(len(y) / rate * SR / sr)
        y = np.interp(np.arange(n_out) * rate * sr / SR, np.arange(len(y)), y) if n_out > 1 else y
        cue_cache[key] = y[: int(SR * 0.5)]
    return cue_cache[key]


def locate(p, start, rate, trim, swell, reach=0.15):
    path = os.path.join(pub, str(p.get('src', '')))
    if not os.path.exists(path):
        return None
    w = cue_wave(path, rate, trim, p.get('endSec'))
    tm = file_timing(path)
    if tm is None or len(w) < 16:
        return None
    a, b = int(max(0, start - reach) * SR), int((start + reach) * SR) + len(w)
    seg = stem_y[a:b]
    if len(seg) <= len(w):
        return None
    corr = np.correlate(seg, w, mode='valid')
    lag = int(np.argmax(np.abs(corr)))
    found = (a + lag) / SR
    return found + ((tm[1] if swell else tm[0]) - trim) / rate
stem_y = load(stem) if stem else None
side = video[:-4] + '.sfx.json'
sfx_scenes = json.load(open(side)) if os.path.exists(side) else [s for s in tl['scenes'] if s['layer'] == 'sfx']
pre = []
for s in sfx_scenes:
    p = s['params']
    role = p.get('role') or next((k for k in ('whoosh', 'riser', 'impact', 'pop', 'click', 'glitch', 'shutter', 'ding') if k in str(p.get('src', ''))), 'hit')
    swell = role in SWELL
    start = float(p.get('exactSec', s['startFrame'] / fps))
    rate = float(p.get('rate', 1) or 1)
    trim = float(p.get('trimSec', 0) or 0)
    event = p.get('eventSec')
    if event is None:  # older timelines: the event is where the file's attack/peak was placed
        tm = file_timing(os.path.join(pub, str(p.get('src', ''))))
        if tm is None:
            continue
        event = start + ((tm[1] if swell else tm[0]) - trim) / rate
    pre.append((s, p, role, swell, float(event), start, rate, trim))
evs = sorted(x[4] for x in pre)
for s, p, role, swell, event, start, rate, trim in pre:
    i = evs.index(event)
    prev_ev = max([e for e in evs if e < event - 1e-3], default=None)
    next_ev = min([e for e in evs if e > event + 1e-3], default=None)
    half_lo = min(0.25, (event - prev_ev) / 2) if prev_ev is not None else 0.25
    half_hi = min(0.25, (next_ev - event) / 2) if next_ev is not None else 0.25
    # heard: find this cue's own waveform in the SFX stem (cross-correlation, so overlapping sounds can't
    # be mistaken for it), then its transient = where it starts + the file's attack (hits) or peak (swells)
    heard = None
    if stem:
        # the same sound repeated close by (typing, tile pops) would match too: search only up to halfway to it
        same = [x[5] for x in pre if x[1].get('src') == p.get('src') and abs(x[5] - start) > 1e-4]
        gap = min([abs(x - start) for x in same], default=1.0)
        heard = locate(p, start, rate, trim, swell, max(0.012, min(0.15, gap / 2 - 0.002)))
    else:
        heard = transient_near(event, 0.1)
    # seen: the picture change around the event
    want = event * fps
    lo, hi = max(1, int(round(want - half_lo * fps))), min(len(diffs), int(round(want + half_hi * fps)) + 1)
    seen = None
    if hi - lo > 2:
        w = diffs[lo:hi]
        base = float(np.median(diffs[max(1, lo - fps):hi + fps])) if hi > lo else 0.0
        if w.max() > base * 2.5 + 0.4:  # a real graphic event, not just the speaker moving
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
            runs = [(a, b) for a, b in runs if not (a == 0 and len(w) > 1 and w[1] <= w[0])]  # tail of the event before
            if not runs:
                pts = []
            elif swell:
                pts = [lo + a + int(np.argmax(w[a:b + 1])) for a, b in runs]
            else:  # same rule as picture_events.py: run starts and big rises inside a run
                rise = np.diff(w, prepend=w[0])
                big = 0.5 * rise.max() if rise.max() > 0 else np.inf
                pts = [lo + a for a, b in runs] + [lo + k for a, b in runs for k in range(a + 1, b + 1) if rise[k] >= big]
            seen = min(pts, key=lambda x: abs(x - want)) / fps if pts else None
    cue_rows.append({'id': s['id'], 'role': role, 'event': p.get('event'), 'event_sec': round(event, 3),
                     'heard_err_ms': None if heard is None else round((heard - event) * 1000, 1), 'swell': swell,
                     'seen_err_ms': None if seen is None else round((seen - event) * 1000, 1),
                     'sound_vs_picture_ms': None if heard is None or seen is None else round((heard - seen) * 1000, 1)})

pe = [abs(r['picture_err_ms']) for r in rows]
ae = [abs(r['audio_onset_err_ms']) for r in rows if r['audio_onset_err_ms'] is not None]
he = [abs(r['heard_err_ms']) for r in cue_rows if r['heard_err_ms'] is not None]
# a hit is heard at its attack and must be within 25 ms; a swell's peak is broad, so 40 ms (both are under what an ear separates)
heard_off = [r['id'] for r in cue_rows if r['heard_err_ms'] is not None and abs(r['heard_err_ms']) > (40 if r['swell'] else 25)]
sv = [abs(r['sound_vs_picture_ms']) for r in cue_rows if r['sound_vs_picture_ms'] is not None]
print(json.dumps({'cuts': len(rows), 'picture_max_ms': max(pe) if pe else None, 'picture_mean_ms': round(float(np.mean(pe)), 1) if pe else None,
                  'audio_max_ms': max(ae) if ae else None, 'audio_mean_ms': round(float(np.mean(ae)), 1) if ae else None,
                  'frame_ms': round(1000 / fps, 1), 'rows': rows,
                  'cue_count': len(cue_rows), 'stem': bool(stem),
                  'cue_heard_max_ms': max(he) if he else None, 'cue_heard_off': heard_off, 'cue_heard_mean_ms': round(float(np.mean(he)), 1) if he else None,
                  'cue_vs_picture_measured': len(sv),
                  'cue_vs_picture_max_ms': max(sv) if sv else None, 'cue_vs_picture_mean_ms': round(float(np.mean(sv)), 1) if sv else None,
                  'cue_rows': cue_rows}))
