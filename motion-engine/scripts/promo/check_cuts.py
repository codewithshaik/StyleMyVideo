"""Is every scene change of a rendered app-promo film on the beat?  check_cuts.py <job> <9x16|16x9>   (run from motion-engine)

For each scene: how far its first frame is from the exact beat, and which frame near it changes the most. Both should be within a frame or so
(a scene that rushes out in a zoom can peak two or three frames early)."""
import json, subprocess, sys
import numpy as np
job, ratio = sys.argv[1:3]
tl = json.load(open(f'jobs/{job}/timeline.json')); V = f'jobs/{job}/out/{job}-{ratio}.mp4'
w, h = (108, 192) if ratio == '9x16' else (192, 108)
parts = [s for s in tl['scenes'] if s['layer'] == 'promo' and s['params']['kind'] != 'stage']
fps, fpb, beat, bad = tl['fps'], parts[0]['params']['fpb'], 0, 0
for s in parts:
    f, ideal = s['startFrame'], beat * fpb; beat += s['params']['beats']
    if f < 7: continue
    raw = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-ss', str((f - 7) / fps + 0.001), '-i', V, '-frames:v', '14', '-vf', f'scale={w}:{h}', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(float); k = f - 6 + int(np.abs(np.diff(a, axis=0)).mean((1, 2)).argmax())
    ok = abs(f - ideal) <= 1 and abs(k - f) <= 3; bad += not ok
    print(f"{'ok ' if ok else 'BAD'} {s['params']['kind']:9} frame {f:5}  off the beat {(f - ideal) / fps * 1000:+.1f} ms  biggest change at {k}")
sys.exit(bool(bad))
