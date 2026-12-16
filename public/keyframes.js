// Generic keyframe animation: any numeric, colour or numeric-array property, with easing curves.
// A track is a list of keys {time, value, ease}. A key's ease shapes the segment that ENDS at that key.

const clamp01 = t => Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0));

export function cubicBezier(x1, y1, x2, y2) {
  const ax = 3 * x1 - 3 * x2 + 1, bx = 3 * x2 - 6 * x1, cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1, by = 3 * y2 - 6 * y1, cy = 3 * y1;
  const sampleX = t => ((ax * t + bx) * t + cx) * t;
  const sampleY = t => ((ay * t + by) * t + cy) * t;
  const slopeX = t => (3 * ax * t + 2 * bx) * t + cx;
  return x => {
    x = clamp01(x);
    if (x === 0 || x === 1) return x;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x, slope = slopeX(t);
      if (Math.abs(error) < 1e-6) return sampleY(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }
    let low = 0, high = 1;
    t = x;
    for (let i = 0; i < 30; i++) {
      const value = sampleX(t);
      if (Math.abs(value - x) < 1e-6) break;
      if (value < x) low = t; else high = t;
      t = (low + high) / 2;
    }
    return sampleY(t);
  };
}

const back = (s = 1.70158) => t => { t = clamp01(t) - 1; return t * t * ((s + 1) * t + s) + 1; };

// Closed-form damped-spring step response (0 -> 1, zero initial velocity), adapted from the MIT-licensed
// engine in Barty-Bart/motion-graphics (skills/motion-broll/engine/motion.js) for a normalized 0..1
// duration instead of real seconds. angularFrequency and dampingRatio keep their source meaning: a
// dampingRatio under 1 overshoots and settles (springy); 1 or above never overshoots (critically/over damped).
export const spring = (angularFrequency, dampingRatio) => t => {
  t = clamp01(t);
  if (t <= 0) return 0;
  if (t >= 1) return 1; // same convention as elastic/bounce above: exact at the endpoints
  const w = angularFrequency, z = dampingRatio;
  if (z < 1) { const wd = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z * w / wd * Math.sin(wd * t)); }
  if (z > 1 + 1e-6) { const q = w * Math.sqrt(z * z - 1), r1 = -z * w + q, r2 = -z * w - q; return 1 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1); }
  return 1 - Math.exp(-w * t) * (1 + w * t);
};
export const easings = Object.freeze({
  linear: t => clamp01(t),
  hold: t => (clamp01(t) < 1 ? 0 : 1),
  easeIn: t => clamp01(t) ** 3,
  easeOut: t => 1 - (1 - clamp01(t)) ** 3,
  easeInOut: t => { t = clamp01(t); return t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; },
  smooth: t => { t = clamp01(t); return t * t * (3 - 2 * t); },
  expoOut: t => { t = clamp01(t); return t === 1 ? 1 : 1 - 2 ** (-10 * t); },
  backOut: back(),
  softBack: back(.9),
  elastic: t => {
    t = clamp01(t);
    if (t === 0 || t === 1) return t;
    return 2 ** (-10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI) / 3) + 1;
  },
  bounce: t => {
    t = clamp01(t);
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375;
    return n * (t -= 2.625 / d) * t + .984375;
  },
  springSmooth: spring(9, .62),
  springBouncy: spring(11, .42),
  springSnappy: spring(15, .85),
});
export const easingNames = Object.keys(easings);

const bezierCache = new Map();
export function easingFunction(spec) {
  if (typeof spec === 'function') return spec;
  if (typeof spec === 'string') return easings[spec] || easings.linear;
  if (Array.isArray(spec?.bezier) && spec.bezier.length === 4 && spec.bezier.every(Number.isFinite)) {
    const key = spec.bezier.join(',');
    if (!bezierCache.has(key)) bezierCache.set(key, cubicBezier(...spec.bezier));
    return bezierCache.get(key);
  }
  if (Number.isFinite(spec?.back)) return back(spec.back);
  if (Array.isArray(spec?.spring) && spec.spring.length === 2 && spec.spring.every(Number.isFinite)) return spring(...spec.spring);
  return easings.linear;
}

const hex = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
export function parseColor(value) {
  const match = typeof value === 'string' && value.trim().match(hex);
  if (!match) return undefined;
  let digits = match[1];
  if (digits.length <= 4) digits = [...digits].map(d => d + d).join('');
  const n = parseInt(digits.slice(0, 6), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255, digits.length === 8 ? parseInt(digits.slice(6), 16) / 255 : 1];
}
export function formatColor([r, g, b, a = 1]) {
  const part = v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');
  return '#' + part(r) + part(g) + part(b) + (a < 1 ? part(a * 255) : '');
}

export function mixValues(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  const ca = parseColor(a), cb = parseColor(b);
  if (ca && cb) return formatColor(ca.map((v, i) => v + (cb[i] - v) * t));
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((v, i) => mixValues(v, b[i], t));
  return t < 1 ? a : b;
}

export function sortedKeys(keys) {
  return (Array.isArray(keys) ? keys : []).filter(key => Number.isFinite(key?.time)).sort((a, b) => a.time - b.time);
}

export function sampleTrack(keys, time, fallback) {
  const list = sortedKeys(keys);
  if (!list.length) return fallback;
  if (time <= list[0].time) return list[0].value ?? fallback;
  const last = list.at(-1);
  if (time >= last.time) return last.value ?? fallback;
  const index = list.findIndex(key => key.time >= time);
  const left = list[index - 1], right = list[index];
  const span = Math.max(1e-6, right.time - left.time);
  const shaped = easingFunction(right.ease)((time - left.time) / span);
  return mixValues(left.value ?? fallback, right.value ?? fallback, shaped);
}

// tracks: {property: [keys]}. Properties without a track keep their base value.
export function animateProperties(base = {}, tracks = {}, time = 0) {
  const result = {...base};
  for (const [name, keys] of Object.entries(tracks || {})) result[name] = sampleTrack(keys, time, base[name]);
  return result;
}

export function setKey(tracks, property, time, value, ease = 'easeInOut', tolerance = 1 / 60) {
  const t = Math.max(0, Number(time) || 0);
  const list = (tracks[property] || []).filter(key => Math.abs(key.time - t) > tolerance);
  list.push({time: t, value, ease});
  tracks[property] = sortedKeys(list);
  return tracks;
}

export function removeKey(tracks, property, time, tolerance = 1 / 60) {
  if (!tracks[property]) return tracks;
  tracks[property] = tracks[property].filter(key => Math.abs(key.time - time) > tolerance);
  if (!tracks[property].length) delete tracks[property];
  return tracks;
}

export function snapToFrame(time, fps = 30) {
  const rate = Math.max(1, Number(fps) || 30);
  return Math.round(Number(time || 0) * rate) / rate;
}

// The "pop" used by kinetic captions: start small, overshoot, settle. Defaults 80% -> 105% -> 100% in 0.2 s.
export function popScale(elapsed, {from = .8, peak = 1.05, duration = .2} = {}) {
  const t = clamp01(elapsed / Math.max(1e-3, duration));
  if (t < .6) return from + (peak - from) * easings.easeOut(t / .6);
  return peak + (1 - peak) * easings.smooth((t - .6) / .4);
}

// Progress of an entry animation, eased; convenient for presets.
export function entry(elapsed, duration, ease = 'easeOut') {
  return easingFunction(ease)(clamp01(elapsed / Math.max(1e-3, duration)));
}
