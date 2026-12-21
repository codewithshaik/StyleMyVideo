// Colour curves: a master curve and one per channel, each a list of [x, y] points in 0..1.
// Points pass through a monotone cubic (Fritsch-Carlson), so a curve never overshoots or folds back.
export const curveChannels = ['master', 'r', 'g', 'b'];
const clamp = value => Math.min(1, Math.max(0, value));

export function curvePoints(points) {
  const list = (Array.isArray(points) ? points : []).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map(([x, y]) => [clamp(x), clamp(y)]).sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const point of list) if (!out.length || point[0] - out.at(-1)[0] > 1e-4) out.push(point);
  if (!out.length || out[0][0] > 0) out.unshift([0, out.length ? Math.min(out[0][1], 0) : 0]);
  if (out.at(-1)[0] < 1) out.push([1, out.length > 1 ? Math.max(out.at(-1)[1], 1) : 1]);
  return out;
}

export function curveFunction(points) {
  const p = curvePoints(points), n = p.length;
  if (n === 2 && p[0][1] === 0 && p[1][1] === 1) return x => clamp(x);
  const d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return x => {
    x = clamp(x);
    let i = 0;
    while (i < n - 2 && x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return clamp((2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * h * m[i + 1]);
  };
}

const identity = points => { const p = curvePoints(points); return p.length === 2 && p[0][1] === 0 && p[1][1] === 1; };
export const curvesActive = curves => Boolean(curves) && curveChannels.some(channel => curves[channel] && !identity(curves[channel]));

// 256 entries per channel, master applied first: table[i*3+channel].
export function curveTable(curves, size = 256) {
  const master = curveFunction(curves?.master), channel = ['r', 'g', 'b'].map(key => curveFunction(curves?.[key]));
  const table = new Float32Array(size * 3);
  for (let i = 0; i < size; i++) { const m = master(i / (size - 1)); for (let c = 0; c < 3; c++) table[i * 3 + c] = channel[c](m); }
  return table;
}
export function applyCurves(color, table, size = 256) {
  return color.map((value, c) => {
    const x = clamp(value) * (size - 1), lo = Math.floor(x), hi = Math.min(size - 1, lo + 1), f = x - lo;
    return table[lo * 3 + c] * (1 - f) + table[hi * 3 + c] * f;
  });
}
