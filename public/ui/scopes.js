// Signal scopes: waveform, RGB parade, vectorscope and histogram, computed from the real preview frame.
// Drawn on device-pixel canvases with hairline graticules and additive "phosphor" traces.

const SAMPLE_W = 192, SAMPLE_H = 108;
const kinds = [
  {id:'waveform', label:'WAVEFORM', icon:'wave'},
  {id:'parade', label:'RGB PARADE', icon:'chart'},
  {id:'vector', label:'VECTORSCOPE', icon:'target'},
  {id:'histogram', label:'HISTOGRAM', icon:'chart'},
];
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const hex = value => { const v = value.replace('#', ''); return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16)); };

// Rec.709 luma and colour difference, used by both the scope and its targets.
export function ycbcr(r, g, b) {
  const y = .2126 * r + .7152 * g + .0722 * b;
  return [y, (b - y) / 1.8556, (r - y) / 1.5748];
}
// Where a colour lands on the vectorscope, in -1..1 (x = Cb, y = Cr up).
export function vectorPoint(r, g, b) {
  const [, cb, cr] = ycbcr(r / 255, g / 255, b / 255);
  return [cb * 2, cr * 2];
}

let sampler, sctx;
function sample(source) {
  sampler ||= Object.assign(document.createElement('canvas'), {width:SAMPLE_W, height:SAMPLE_H});
  sctx ||= sampler.getContext('2d', {willReadFrequently:true});
  sctx.drawImage(source, 0, 0, SAMPLE_W, SAMPLE_H);
  return sctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
}

function fit(canvas) {
  const dpr = devicePixelRatio || 1, rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width * dpr)), h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return {w, h, dpr};
}

// Draws a density buffer as glowing traces: brightness grows with how many pixels land there.
function phosphor(ctx, w, h, buffers, colors, gain) {
  const image = ctx.createImageData(w, h), out = image.data;
  for (let i = 0; i < w * h; i++) {
    let r = 0, g = 0, b = 0;
    for (let k = 0; k < buffers.length; k++) {
      const d = buffers[k][i];
      if (!d) continue;
      const a = Math.min(1, Math.sqrt(d * gain));
      r += colors[k][0] * a; g += colors[k][1] * a; b += colors[k][2] * a;
    }
    const o = i * 4;
    out[o] = Math.min(255, r); out[o + 1] = Math.min(255, g); out[o + 2] = Math.min(255, b); out[o + 3] = r || g || b ? 255 : 0;
  }
  ctx.putImageData(image, 0, 0);
}

function hairline(ctx, x1, y1, x2, y2) {
  ctx.beginPath(); ctx.moveTo(Math.round(x1) + .5, Math.round(y1) + .5); ctx.lineTo(Math.round(x2) + .5, Math.round(y2) + .5); ctx.stroke();
}
function label(ctx, text, x, y, dpr, align = 'left') {
  ctx.font = `${10 * dpr}px ${css('--font-num') || 'monospace'}`; ctx.textAlign = align; ctx.fillStyle = css('--t3'); ctx.fillText(text, x, y);
}
// Shared 0-100 graticule with a left label column.
function levelGrid(ctx, w, h, dpr, pad, top = pad) {
  ctx.strokeStyle = css('--scope-grid'); ctx.lineWidth = 1;
  for (let step = 0; step <= 10; step++) {
    const y = top + (h - top - pad) * (1 - step / 10);
    ctx.globalAlpha = step % 5 === 0 ? 1 : .5; hairline(ctx, 26 * dpr, y, w - 4 * dpr, y);
    if (step % 2 === 0) { ctx.globalAlpha = 1; label(ctx, String(step * 10), 22 * dpr, y + 3 * dpr, dpr, 'right'); }
  }
  ctx.globalAlpha = 1;
}

function drawLevels(canvas, pixels, mode) {
  const ctx = canvas.getContext('2d'), {w, h, dpr} = fit(canvas), pad = 8 * dpr, top = 20 * dpr, left = 28 * dpr, plotW = w - left - 4 * dpr, plotH = h - top - pad;
  ctx.clearRect(0, 0, w, h);
  const channels = mode === 'parade' ? 3 : 1, gap = mode === 'parade' ? 4 * dpr : 0, laneW = (plotW - gap * (channels - 1)) / channels;
  const buffers = Array.from({length:channels}, () => new Float32Array(w * h));
  for (let y = 0; y < SAMPLE_H; y++) for (let x = 0; x < SAMPLE_W; x++) {
    const i = (y * SAMPLE_W + x) * 4, r = pixels[i] / 255, g = pixels[i + 1] / 255, b = pixels[i + 2] / 255;
    const values = mode === 'parade' ? [r, g, b] : [ycbcr(r, g, b)[0]];
    for (let c = 0; c < channels; c++) {
      const px = Math.floor(left + c * (laneW + gap) + (x + .5) / SAMPLE_W * laneW), py = Math.floor(top + (1 - values[c]) * (plotH - 1));
      buffers[c][py * w + px] += 1;
      if (px + 1 < w) buffers[c][py * w + px + 1] += .5;
    }
  }
  const colors = mode === 'parade' ? [hex(css('--scope-r')), hex(css('--scope-g')), hex(css('--scope-b'))] : [hex(css('--scope-luma'))];
  phosphor(ctx, w, h, buffers, colors, mode === 'parade' ? .55 : .35);
  ctx.globalCompositeOperation = 'destination-over';
  levelGrid(ctx, w, h, dpr, pad, top);
  ctx.globalCompositeOperation = 'source-over';
}

function drawVector(canvas, pixels) {
  const ctx = canvas.getContext('2d'), {w, h, dpr} = fit(canvas);
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2 + 6 * dpr, radius = Math.min(w, h - 12 * dpr) / 2 - 14 * dpr, zoom = 1;
  const buffer = new Float32Array(w * h);
  for (let i = 0; i < pixels.length; i += 4) {
    const [vx, vy] = vectorPoint(pixels[i], pixels[i + 1], pixels[i + 2]);
    const px = Math.round(cx + vx * radius * zoom), py = Math.round(cy - vy * radius * zoom);
    if (px >= 0 && py >= 0 && px < w && py < h) buffer[py * w + px] += 1;
  }
  phosphor(ctx, w, h, [buffer], [[150, 255, 170]], .6);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.strokeStyle = css('--scope-grid'); ctx.lineWidth = 1;
  for (const ring of [1, .5]) { ctx.beginPath(); ctx.arc(cx, cy, radius * ring, 0, Math.PI * 2); ctx.stroke(); }
  hairline(ctx, cx - radius, cy, cx + radius, cy); hairline(ctx, cx, cy - radius, cx, cy + radius);
  ctx.globalCompositeOperation = 'source-over';
  // 75% and 100% colour targets
  const targets = [['R', 255, 0, 0], ['Mg', 255, 0, 255], ['B', 0, 0, 255], ['Cy', 0, 255, 255], ['G', 0, 255, 0], ['Yl', 255, 255, 0]];
  ctx.lineWidth = 1;
  for (const [name, r, g, b] of targets) {
    for (const level of [.75, 1]) {
      const [vx, vy] = vectorPoint(r * level, g * level, b * level), x = cx + vx * radius, y = cy - vy * radius, s = (level === 1 ? 4 : 3) * dpr;
      ctx.strokeStyle = level === 1 ? css('--t3') : `rgb(${r},${g},${b})`;
      ctx.globalAlpha = level === 1 ? .6 : .9;
      ctx.strokeRect(Math.round(x - s) + .5, Math.round(y - s) + .5, s * 2, s * 2);
      if (level === 1) { ctx.globalAlpha = 1; label(ctx, name, x + (x > cx ? 7 : -7) * dpr, y + 3 * dpr, dpr, x > cx ? 'left' : 'right'); }
    }
  }
  ctx.globalAlpha = 1;
  // Skin-tone line
  const [sx, sy] = vectorPoint(224, 172, 138), length = Math.hypot(sx, sy);
  ctx.strokeStyle = css('--scope-skin'); ctx.globalAlpha = .75; ctx.setLineDash([4 * dpr, 3 * dpr]);
  hairline(ctx, cx, cy, cx + sx / length * radius, cy - sy / length * radius);
  ctx.setLineDash([]); ctx.globalAlpha = 1;
}

function drawHistogram(canvas, pixels) {
  const ctx = canvas.getContext('2d'), {w, h, dpr} = fit(canvas), pad = 8 * dpr, top = 20 * dpr, bins = 128;
  ctx.clearRect(0, 0, w, h);
  const counts = [new Float32Array(bins), new Float32Array(bins), new Float32Array(bins), new Float32Array(bins)];
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2], y = .2126 * r + .7152 * g + .0722 * b;
    counts[0][r >> 1]++; counts[1][g >> 1]++; counts[2][b >> 1]++; counts[3][Math.min(127, y >> 1)]++;
  }
  let peak = 1;
  for (const set of counts) for (let i = 2; i < bins - 2; i++) peak = Math.max(peak, set[i]);
  ctx.strokeStyle = css('--scope-grid'); ctx.lineWidth = 1;
  for (let step = 1; step < 4; step++) hairline(ctx, w * step / 4, pad, w * step / 4, h - pad);
  const colors = [css('--scope-r'), css('--scope-g'), css('--scope-b'), css('--scope-luma')];
  ctx.globalCompositeOperation = 'lighter';
  counts.forEach((set, c) => {
    ctx.beginPath();
    for (let i = 0; i < bins; i++) { const x = i / (bins - 1) * w, y = h - pad - Math.min(1, set[i] / peak) * (h - pad - top); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.lineTo(w, h - pad); ctx.lineTo(0, h - pad); ctx.closePath();
    ctx.globalAlpha = c === 3 ? .1 : .16; ctx.fillStyle = colors[c]; ctx.fill();
    ctx.globalAlpha = c === 3 ? .7 : .9; ctx.lineWidth = 1.5 * dpr; ctx.strokeStyle = colors[c]; ctx.stroke();
  });
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

export function installScopes() {
  const viewer = document.querySelector('.viewer'), source = document.getElementById('canvas');
  if (!viewer || !source || viewer.querySelector('.sig-scopes')) return;
  const dock = document.createElement('section');
  dock.className = 'sig-scopes';
  dock.setAttribute('aria-label', 'Video scopes');
  const head = document.createElement('div');
  head.className = 'sig-scopes-head';
  head.innerHTML = '<b>SCOPES · LIVE FRAME</b>';
  const grid = document.createElement('div');
  grid.className = 'sig-scopes-grid';
  const cells = kinds.map(kind => {
    const cell = document.createElement('div');
    cell.className = 'sig-scope'; cell.dataset.kind = kind.id;
    cell.innerHTML = `<canvas aria-label="${kind.label.toLowerCase()}"></canvas><span>${kind.label}</span>`;
    grid.append(cell);
    return cell;
  });
  let layout = localStorage.getItem('smv-signal-scopes') || 'all', last = 0;
  const modes = [['all', '4 up', 'cards'], ...kinds.map(kind => [kind.id, {parade:'Parade', vector:'Vector'}[kind.id] || kind.label[0] + kind.label.slice(1).toLowerCase(), kind.icon])];
  const buttons = modes.map(([id, text, glyph]) => {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = text; button.dataset.mode = id; button.dataset.icon = glyph;
    button.onclick = () => { layout = id; localStorage.setItem('smv-signal-scopes', id); applyMode(); };
    head.append(button);
    return button;
  });
  function applyMode() {
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.mode === layout));
    for (const cell of cells) cell.hidden = layout !== 'all' && cell.dataset.kind !== layout;
    dock.style.setProperty('--scope-cols', layout === 'all' ? 4 : 1);
    last = 0;
  }
  dock.append(head, grid);
  viewer.querySelector('.transport').before(dock);
  applyMode();

  const tick = now => {
    requestAnimationFrame(tick);
    if (document.body.dataset.ws !== 'color' || document.hidden || now - last < 66) return;
    last = now;
    let pixels;
    try { pixels = sample(source); } catch { return; }
    for (const cell of cells) {
      if (cell.hidden) continue;
      const canvas = cell.firstElementChild;
      if (cell.dataset.kind === 'waveform') drawLevels(canvas, pixels, 'luma');
      else if (cell.dataset.kind === 'parade') drawLevels(canvas, pixels, 'parade');
      else if (cell.dataset.kind === 'vector') drawVector(canvas, pixels);
      else drawHistogram(canvas, pixels);
    }
  };
  requestAnimationFrame(tick);
}
