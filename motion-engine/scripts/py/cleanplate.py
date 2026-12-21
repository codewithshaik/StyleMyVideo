"""Clean plate: the background with the person removed, for camera moves that move the background
and the subject differently (orbit, vertigo). Median of the background over time where the subject
matte is clear, then inpaint whatever was never visible.
    python cleanplate.py proxy.mp4 subject.webm out.jpg
"""
import subprocess, sys, json
import numpy as np, cv2

proxy, subject, out = sys.argv[1:4]
info = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
                                  '-of', 'json', proxy], capture_output=True, text=True).stdout)['streams'][0]
W, H = info['width'] // 2 * 2, info['height'] // 2 * 2
w, h = W // 2, H // 2  # work at half size, the plate is blurred by the moves anyway

def frames(path, fmt, ch, extra=()):
    raw = subprocess.run(['ffmpeg', '-v', 'error', *extra, '-i', path, '-vf', f'fps=4,scale={w}:{h}', '-f', 'rawvideo', '-pix_fmt', fmt, '-'],
                         capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w, ch)

rgb = frames(proxy, 'bgr24', 3)
alpha = frames(subject, 'rgba', 4, ('-c:v', 'libvpx-vp9'))[..., 3]
n = min(len(rgb), len(alpha))
rgb, alpha = rgb[:n].astype(np.float32), alpha[:n]
kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))
clear = np.stack([cv2.dilate((a > 20).astype(np.uint8), kernel) == 0 for a in alpha])
stack = np.where(clear[..., None], rgb, np.nan)
with np.errstate(all='ignore'):
    plate = np.nanmedian(stack, axis=0)
hole = np.isnan(plate[..., 0]).astype(np.uint8)
plate = np.nan_to_num(plate).clip(0, 255).astype(np.uint8)
if hole.any():
    # inpaint at quarter size (large holes) then blend back, softened so the fill reads as out-of-focus background
    small = cv2.resize(plate, (w // 2, h // 2)); sh = cv2.resize(hole, (w // 2, h // 2), interpolation=cv2.INTER_NEAREST)
    fill = cv2.inpaint(small, sh, 25, cv2.INPAINT_TELEA)
    fill = cv2.GaussianBlur(cv2.resize(fill, (w, h)), (0, 0), 9)
    m = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 6)[..., None]
    plate = (plate * (1 - m) + fill * m).astype(np.uint8)
cv2.imwrite(out, cv2.resize(plate, (W, H), interpolation=cv2.INTER_CUBIC), [cv2.IMWRITE_JPEG_QUALITY, 90])
print(json.dumps({'hole': round(float(hole.mean()), 3), 'frames': int(n)}))
