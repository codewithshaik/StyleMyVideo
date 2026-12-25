"""Final mix for app-promo films: music plus real recorded effects, placed on the cue list the render wrote.

One mouse click for the whole film (press and release), a short dip in the music under each click, a real switch
for toggles, pops with a crisp edge, whooshes with air. Ends at -14 LUFS with the true peak at or under -1 dBTP.

  python app_promo_mix.py <cues.sfx.json> <music> <seconds> <out.wav> [effects-only.wav]
"""
import json, os, re, subprocess, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt, resample_poly

SR = 48000
LIB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'sfx')
db = lambda v: 10 ** (v / 20)


def load(path):
    raw = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def filt(x, kind, fc, order=3):
    return sosfiltfilt(butter(order, fc, kind, fs=SR, output='sos'), x, axis=0)


def cut(x, a, b, fin=0.0008, fout=0.02):
    y = x[int(a * SR):int(b * SR)].mean(1, keepdims=True).repeat(2, 1).copy()
    i, o = max(2, int(fin * SR)), int(fout * SR)
    y[:i] *= np.linspace(0, 1, i)[:, None]; y[-o:] *= np.linspace(1, 0, o)[:, None] ** 2
    return y


def onset(y, frac=0.3):  # the first moment the sound reaches `frac` of its peak: this lands on the beat
    m = np.abs(y).max(1); return int(np.argmax(m > m.max() * frac))


def norm(y):
    return y / np.abs(y).max()


def rate(y, r):
    n = int(round(len(y) / r)); return np.stack([np.interp(np.arange(n) * r, np.arange(len(y)), y[:, c]) for c in (0, 1)], 1)


def lay(*parts):  # (sound, offset seconds, gain)
    n = max(int(o * SR) + len(s) for s, o, _ in parts); y = np.zeros((n, 2))
    for s, o, g in parts: i = int(o * SR); y[i:i + len(s)] += s * g
    return y


def kit():
    fs, kn = os.path.join(LIB, 'freesound'), os.path.join(LIB, 'kenney', 'interface-sounds')
    c = load(os.path.join(fs, 'mouse-click-sounds-347544', 'mouse-click-sounds.mp3'))
    press, rel = filt(norm(cut(c, .962, 1.04)), 'high', 90), filt(norm(cut(c, 1.092, 1.165)), 'high', 90)
    press, rel = norm(press + .5 * filt(press, 'high', 3000)), norm(rel + .4 * filt(rel, 'high', 3000))
    click = lay((press, 0, 1), (rel, .085, .5))
    tick = norm(filt(press, 'high', 2500))[:int(.03 * SR)]
    tick[-240:] *= np.linspace(1, 0, 240)[:, None]
    p = load(os.path.join(fs, 'pop-2-244654', 'pop-2.mp3')); pop = norm(cut(p, .03, min(.14, len(p) / SR)))
    pop = lay((pop, 0, 1), (tick, 0, .32))
    s = [f for f in sorted(os.listdir(kn)) if f == 'switch_002.ogg'] if os.path.isdir(kn) else []
    if not s:
        s = [os.path.join(r, f) for r, _, fl in os.walk(kn) for f in fl if f == 'switch_002.ogg']
        sw = load(s[0]) if s else None
    else: sw = load(os.path.join(kn, s[0]))
    toggle = lay((press, 0, .9), (norm(cut(sw, 0, min(.14, len(sw) / SR))), 0, .5)) if sw is not None else click
    air = load(os.path.join(fs, 'airpipe-swoosh-02-aiff-157792', 'airpipe-swoosh-02-aiff.mp3'))
    air = norm(filt(cut(air, .03, .42, .03, .25), 'high', 1800))
    b = load(os.path.join(fs, 'boom-impact-2-535592', 'boom-impact-2.mp3')); boom = norm(cut(b, .0, 1.3, .0008, .7))
    boom = lay((boom, 0, 1), (tick, onset(boom) / SR, .3))
    return dict(click=click, tick=tick, pop=pop, toggle=toggle, air=air, impact=boom)


def loud(x):
    p = subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'],
                       input=x.astype(np.float32).tobytes(), capture_output=True).stderr.decode()
    j = json.loads(p[p.rindex('{'):p.rindex('}') + 1]); return float(j['input_i']), float(j['input_tp'])


def limit(x, ceil):  # look-ahead limiter on the 4x oversampled peak
    up = np.abs(resample_poly(x, 4, 1, axis=0)).max(1); up = up[:len(up) // 4 * 4].reshape(-1, 4).max(1)[:len(x)]
    up = np.pad(up, (0, len(x) - len(up)))
    need = np.minimum(1, ceil / np.maximum(up, 1e-9)); L = int(.0015 * SR)
    from scipy.ndimage import minimum_filter1d
    g = minimum_filter1d(need, 2 * L + 1); B = 16; q = len(g) // B * B  # release runs on 16-sample blocks (0.3 ms)
    out = np.append(g[:q].reshape(-1, B).min(1), g[q:].min() if q < len(g) else 1.0); a = np.exp(-B / (.05 * SR))
    for i in range(1, len(out)):
        if out[i] > out[i - 1]: out[i] = a * out[i - 1] + (1 - a) * out[i]
    out = np.minimum(np.repeat(out, B)[:len(g)], g)
    k = np.hanning(2 * L + 1); k /= k.sum(); out = np.minimum(np.convolve(np.pad(out, L, mode='edge'), k, 'valid'), 1)
    return x * out[:, None]


def main():
    cues, music, secs, dst = json.load(open(sys.argv[1])), load(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
    n = int(round(secs * SR)); music = np.pad(music, ((0, max(0, n - len(music))), (0, 0)))[:n]
    K = kit(); fx = np.zeros_like(music); duck = np.ones(n); used = {}
    here = os.path.dirname(os.path.abspath(sys.argv[1])); pub = next(d for d in (os.path.join(here, *['..'] * k, 'analysis') for k in (1, 2, 3)) if os.path.isdir(d))
    whoosh = {}
    for e in cues:
        p = e['params']; role, ev, t = p.get('role'), str(p.get('event', '')), float(p.get('eventSec', p.get('exactSec', 0)))
        if role == 'click':
            kind = 'toggle' if re.search('switch', ev) else 'click'; s, g, dip = K[kind], db(-3.5), -5
            if re.search('address', ev): g, dip = db(-10), 0  # the music has almost stopped here
        elif role == 'pop':
            s, g, dip = rate(K['pop'], 1 + .5 * (float(p.get('rate', 1)) - 1)), db(-8) * min(1.25, float(p.get('volume', .5)) / .45), -2
        elif role == 'impact': s, g, dip = K['impact'], db(-5), 0
        elif role == 'whoosh':
            src = os.path.join(pub, p['src'])
            if src not in whoosh: whoosh[src] = load(src)
            w = whoosh[src]; a = float(p.get('trimSec', 0)); w = cut(w, a, float(p.get('endSec') or len(w) / SR), .002, .03)
            i = int(float(p.get('exactSec', t)) * SR); w = w * float(p.get('volume', .4)); m = min(len(w), n - i); fx[i:i + m] += w[:m]
            s, g, dip = K['air'], db(-17), 0
            i = int(t * SR) - int(np.argmax(np.convolve(np.abs(s).max(1), np.ones(960) / 960, 'same')))
        else: continue
        if role != 'whoosh': i = int(round(t * SR)) - onset(s)
        j = max(0, -i); i = max(0, i); m = min(len(s) - j, n - i); fx[i:i + m] += s[j:j + m] * g
        used[role] = used.get(role, 0) + 1
        if dip:
            a, h, r = int(.008 * SR), int(.055 * SR), int(.09 * SR); c = int(t * SR)
            env = np.concatenate([np.linspace(0, dip, a), np.full(h, dip), np.linspace(dip, 0, r)]); q = max(0, c - a); z = min(n, q + len(env)); duck[q:z] = np.minimum(duck[q:z], db(env[:z - q]))
    I, _ = loud(music); music = music * db(-15.5 - I) * duck[:, None]; mix = music + fx * .8
    for _ in range(3): I, _t = loud(mix); mix = limit(mix * db(-14 - I), db(-2.2))
    sf.write(dst, mix, SR, subtype='PCM_24')
    if len(sys.argv) > 5: sf.write(sys.argv[5], fx * .8, SR, subtype='PCM_24'); sf.write(sys.argv[5].replace('.wav', '.music.wav'), music, SR, subtype='PCM_24')
    print('placed', used, 'LUFS, true peak', loud(mix))


main()
