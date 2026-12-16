// Stackable looks applied to a clip's rendered frame: glitch, RGB split, halftone, duotone, echo and more.
// clip.looks = [{id, amount, color?, color2?}], applied in order, before graphic layers.

const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
export const clipLooks = [
  ['rgb-split','RGB split'],['glitch','Glitch slices'],['halftone','Halftone dots'],['duotone','Duotone'],['echo','Ghost echo'],
  ['wave','Wave warp'],['mirror','Mirror'],['bw','Black and white'],['film','Warm film'],['cool','Cool teal'],['poster','High-contrast poster'],
  ['blur','Soft blur'],['shake','Camera shake'],['zoom-pulse','Zoom pulse'],
];
export const lookDefaults = {duotone:{color:'#0a1cff', color2:'#ffd84a'}, halftone:{color:'#111111', color2:'#f4efe4'}};

const surfaces = new Map();
function surface(key, w, h, create) {
  let canvas = surfaces.get(key);
  if (!canvas) { canvas = create?.(w, h); if (!canvas) return null; surfaces.set(key, canvas); }
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return canvas;
}
const hash = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };

// snapshot holds the frame; ctx is repainted. t = seconds into the clip.
export function paintClipLooks(ctx, snapshot, looks, {w, h, t = 0, createCanvas} = {}) {
  const active = (looks || []).filter(look => look?.id && (look.amount ?? .5) > 0);
  if (!active.length) return 0;
  const work = surface('work', w, h, createCanvas);
  if (!work) return 0;
  const wctx = work.getContext('2d');
  wctx.clearRect(0, 0, w, h); wctx.drawImage(snapshot, 0, 0, w, h);
  for (const look of active) applyLook(wctx, work, look, {w, h, t, createCanvas});
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h); ctx.drawImage(work, 0, 0);
  ctx.restore();
  return active.length;
}

function copyOf(canvas, w, h, createCanvas) {
  const copy = surface('copy', w, h, createCanvas);
  const c = copy.getContext('2d'); c.clearRect(0, 0, w, h); c.drawImage(canvas, 0, 0);
  return copy;
}

function applyLook(ctx, canvas, look, {w, h, t, createCanvas}) {
  const a = clamp(look.amount ?? .5), unit = Math.min(w, h);
  const defaults = lookDefaults[look.id] || {};
  ctx.save();
  switch (look.id) {
    case 'rgb-split': {
      const src = copyOf(canvas, w, h, createCanvas), shift = Math.max(1, unit * .012 * a * (1 + .5 * Math.sin(t * 17)));
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#00ffff'; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'screen';
      const red = surface('red', w, h, createCanvas), r = red.getContext('2d');
      r.globalCompositeOperation = 'source-over'; r.clearRect(0, 0, w, h); r.drawImage(src, shift, 0);
      r.globalCompositeOperation = 'multiply'; r.fillStyle = '#ff0000'; r.fillRect(0, 0, w, h);
      ctx.drawImage(red, 0, 0);
      break;
    }
    case 'glitch': {
      const src = copyOf(canvas, w, h, createCanvas), frame = Math.floor(t * 12);
      if (hash(frame) > 1 - a * .8) {
        const slices = 6 + Math.floor(hash(frame + 1) * 10);
        for (let i = 0; i < slices; i++) {
          const y = hash(frame * 7 + i) * h, sh = h * (.01 + hash(frame + i * 3) * .08), dx = (hash(frame * 13 + i) - .5) * w * .15 * a;
          ctx.drawImage(src, 0, y, w, sh, dx, y, w, sh);
        }
        ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .35 * a;
        ctx.drawImage(src, unit * .01 * a, 0); ctx.drawImage(src, -unit * .01 * a, 0);
      }
      break;
    }
    case 'halftone': {
      const dot = Math.max(4, Math.round(unit * (.012 + .02 * a)));
      const cols = Math.ceil(w / dot), rows = Math.ceil(h / dot);
      const small = surface('halftone', cols, rows, createCanvas), s = small.getContext('2d', {willReadFrequently:true});
      s.drawImage(canvas, 0, 0, cols, rows);
      const data = s.getImageData?.(0, 0, cols, rows)?.data;
      ctx.fillStyle = look.color2 || defaults.color2; ctx.fillRect(0, 0, w, h);
      if (!data) break;
      ctx.fillStyle = look.color || defaults.color;
      ctx.beginPath();
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4, luminance = (data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114) / 255;
        const r = dot * .55 * Math.sqrt(1 - luminance);
        if (r < .4) continue;
        const cx = x * dot + dot / 2 + (y % 2 ? dot / 2 : 0), cy = y * dot + dot / 2;
        ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }
      ctx.fill();
      break;
    }
    case 'duotone': {
      const src = copyOf(canvas, w, h, createCanvas);
      ctx.clearRect(0, 0, w, h);
      if ('filter' in ctx) ctx.filter = `grayscale(1) contrast(${1 + a * .4})`;
      ctx.drawImage(src, 0, 0); ctx.filter = 'none';
      ctx.globalCompositeOperation = 'lighten'; ctx.fillStyle = look.color || defaults.color; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = look.color2 || defaults.color2; ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'echo': {
      const trail = surface('echo', w, h, createCanvas), e = trail.getContext('2d');
      e.globalAlpha = 1 - .85 * a; e.drawImage(canvas, 0, 0); e.globalAlpha = 1;
      ctx.globalAlpha = .55 + .4 * a; ctx.drawImage(trail, 0, 0);
      break;
    }
    case 'wave': {
      const src = copyOf(canvas, w, h, createCanvas), strip = Math.max(2, Math.round(h / 90));
      ctx.clearRect(0, 0, w, h);
      for (let y = 0; y < h; y += strip) ctx.drawImage(src, 0, y, w, strip, Math.sin(y / h * 12 + t * 5) * unit * .02 * a, y, w, strip);
      break;
    }
    case 'mirror': {
      const src = copyOf(canvas, w, h, createCanvas);
      ctx.save(); ctx.beginPath(); ctx.rect(w / 2, 0, w / 2, h); ctx.clip(); ctx.translate(w, 0); ctx.scale(-1, 1); ctx.drawImage(src, 0, 0); ctx.restore();
      break;
    }
    case 'bw': case 'film': case 'cool': case 'poster': case 'blur': {
      const src = copyOf(canvas, w, h, createCanvas);
      const filters = {
        bw:`grayscale(${a}) contrast(${1 + a * .15})`,
        film:`sepia(${.35 * a}) saturate(${1 + .25 * a}) contrast(${1 + .12 * a}) brightness(${1 + .03 * a})`,
        cool:`hue-rotate(${-12 * a}deg) saturate(${1 + .15 * a}) contrast(${1 + .1 * a})`,
        poster:`contrast(${1 + a * 1.2}) saturate(${1 + a})`,
        blur:`blur(${(unit * .012 * a).toFixed(1)}px)`,
      };
      ctx.clearRect(0, 0, w, h);
      if ('filter' in ctx) ctx.filter = filters[look.id];
      ctx.drawImage(src, 0, 0); ctx.filter = 'none';
      if (look.id === 'film') { ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = '#ff9a3d'; ctx.globalAlpha = .25 * a; ctx.fillRect(0, 0, w, h); }
      if (look.id === 'cool') { ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = '#1fa0a8'; ctx.globalAlpha = .25 * a; ctx.fillRect(0, 0, w, h); }
      break;
    }
    case 'shake': case 'zoom-pulse': {
      const src = copyOf(canvas, w, h, createCanvas);
      const dx = look.id === 'shake' ? (hash(Math.floor(t * 24)) - .5) * unit * .03 * a : 0;
      const dy = look.id === 'shake' ? (hash(Math.floor(t * 24) + 9) - .5) * unit * .03 * a : 0;
      const scale = look.id === 'shake' ? 1 + .04 * a : 1 + .06 * a * Math.max(0, Math.sin(t * Math.PI * 2 * (look.rate || 2))) ** 4;
      ctx.clearRect(0, 0, w, h);
      ctx.translate(w / 2 + dx, h / 2 + dy); ctx.scale(scale, scale); ctx.translate(-w / 2, -h / 2); ctx.drawImage(src, 0, 0);
      break;
    }
  }
  ctx.restore();
}

// Drops cached work surfaces (e.g. after an export at another resolution, or in tests).
export function resetLookSurfaces() { surfaces.clear(); }
