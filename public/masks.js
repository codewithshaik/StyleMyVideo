// Shape masks for clips and layers, and helpers for person-matte looks (silhouette, depth split).
import {fontString} from './fonts.js';

export const maskShapes = [['none','No mask'],['rect','Rectangle'],['round','Rounded rectangle'],['ellipse','Ellipse / circle'],['cross','Cross (five panels)'],['star','Star'],['diamond','Diamond'],['text','Text (letters reveal the video)']];
export const defaultMask = Object.freeze({shape:'none', w:.7, h:.7, x:.5, y:.5, radius:.08, feather:0, invert:false, text:'STYLE', font:'anton', background:'#d9d9dc', reveal:0});

const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));

// Adds the mask shape to the current path, centred at (cx, cy) with size (mw, mh).
export function maskPath(ctx, mask, cx, cy, mw, mh, unit) {
  const m = {...defaultMask, ...mask};
  ctx.beginPath();
  switch (m.shape) {
    case 'rect': ctx.rect(cx - mw / 2, cy - mh / 2, mw, mh); break;
    case 'round':
      if (ctx.roundRect) ctx.roundRect(cx - mw / 2, cy - mh / 2, mw, mh, Math.min(mw, mh) * clamp(m.radius, 0, .5));
      else ctx.rect(cx - mw / 2, cy - mh / 2, mw, mh);
      break;
    case 'ellipse': ctx.ellipse(cx, cy, mw / 2, mh / 2, 0, 0, Math.PI * 2); break;
    case 'diamond': ctx.moveTo(cx, cy - mh / 2); ctx.lineTo(cx + mw / 2, cy); ctx.lineTo(cx, cy + mh / 2); ctx.lineTo(cx - mw / 2, cy); ctx.closePath(); break;
    case 'cross': {
      // Five panels: centre plus four arms, with a small gap between panels.
      const cw = mw / 3, ch = mh / 3, gap = Math.min(cw, ch) * .06;
      for (const [dx, dy] of [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]) ctx.rect(cx + dx * cw - cw / 2 + gap, cy + dy * ch - ch / 2 + gap, cw - gap * 2, ch - gap * 2);
      break;
    }
    case 'star': {
      const r = Math.min(mw, mh) / 2;
      for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * .45 : r; i ? ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      ctx.closePath(); break;
    }
    default: ctx.rect(cx - mw / 2, cy - mh / 2, mw, mh);
  }
}

// Draws `source` (the rendered frame) through the mask onto ctx, over a background colour.
// reveal grows the mask from 0 to full size over that many seconds from `elapsed` 0.
export function paintMaskedFrame(ctx, source, mask, {w, h, elapsed = 10, createCanvas} = {}) {
  const m = {...defaultMask, ...mask};
  if (!m.shape || m.shape === 'none') return false;
  const unit = Math.min(w, h);
  const grow = m.reveal > 0 ? clamp(elapsed / m.reveal) : 1;
  const eased = 1 - (1 - grow) ** 3;
  const cx = m.x * w, cy = m.y * h, mw = m.w * w * eased, mh = m.h * h * eased;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = m.background; ctx.fillRect(0, 0, w, h);
  if (m.invert) { ctx.drawImage(source, 0, 0, w, h); ctx.fillStyle = m.background; }
  if (m.shape === 'text') {
    const layer = createCanvas?.(w, h);
    if (layer) {
      const t = layer.getContext('2d');
      t.font = fontString(m.font, mh * .8, 900); t.textAlign = 'center'; t.textBaseline = 'middle'; t.fillStyle = '#fff';
      t.fillText(m.text || 'STYLE', cx, cy, mw);
      t.globalCompositeOperation = m.invert ? 'source-out' : 'source-in';
      if (m.invert) { t.fillStyle = m.background; t.fillRect(0, 0, w, h); } else t.drawImage(source, 0, 0, w, h);
      ctx.drawImage(layer, 0, 0);
    }
  } else {
    if (m.feather > 0 && 'filter' in ctx) { ctx.shadowColor = '#00000066'; ctx.shadowBlur = m.feather * unit; }
    maskPath(ctx, m, cx, cy, mw, mh, unit);
    if (m.invert) { ctx.fill(); }
    else { ctx.save(); ctx.clip(); ctx.drawImage(source, 0, 0, w, h); ctx.restore(); }
  }
  ctx.restore();
  return true;
}

// Fills the person cutout with a solid colour (silhouette). Returns a canvas.
export function silhouette(subject, color, target) {
  const canvas = target;
  if (canvas.width !== subject.width || canvas.height !== subject.height) { canvas.width = subject.width; canvas.height = subject.height; }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(subject, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color || '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

// The line where a "split" layer passes from behind the head to in front of the body.
export function depthSplitY(face, h) {
  return face ? face.y + (face.height || h * .2) * .62 : h * .42;
}
