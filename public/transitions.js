// Transitions at clip boundaries. A transition is stored on the incoming clip as
// clip.transition = {type, duration}. Half of it plays at the tail of the previous clip,
// half at the head of the incoming clip, as a post-process on the rendered frame.
import {easings} from './keyframes.js';

const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
export const transitionKinds = [
  ['none','Cut'],['dip-black','Dip to black'],['dip-white','Dip to white'],['flash','Flash frame'],['rack-focus','Rack focus (blur to sharp)'],
  ['zoom-blur','Zoom punch + blur'],['whip-left','Whip pan left'],['whip-right','Whip pan right'],['glitch','Glitch cut'],
  ['bar-wipe','White bar wipe'],['light-leak','Light leak'],['spin','Spin blur'],['pixelate','Pixelate'],['strobe','Strobe'],
];
const halfOnly = new Set(['rack-focus']);

// Finds the transition affecting this moment. Returns {type, phase:'out'|'in', p, amount} or null.
// p runs 0->1 across the whole transition; amount peaks (1) at the cut.
export function transitionAt(clips, position) {
  for (let i = 1; i < clips.length; i++) {
    const clip = clips[i], spec = clip.transition;
    if (!spec?.type || spec.type === 'none') continue;
    const duration = clamp(spec.duration ?? .4, .04, 3);
    const cut = clip.start;
    const outStart = halfOnly.has(spec.type) ? cut : cut - duration / 2;
    const end = halfOnly.has(spec.type) ? cut + duration : cut + duration / 2;
    if (position < outStart || position >= end) continue;
    const p = (position - outStart) / (end - outStart);
    const phase = position < cut ? 'out' : 'in';
    const amount = halfOnly.has(spec.type) ? 1 - p : 1 - Math.abs(p - .5) * 2;
    return {type:spec.type, phase, p, amount:clamp(amount), duration};
  }
  return null;
}

let pixelCanvas;
// snapshot: a canvas holding the frame as rendered so far. ctx is redrawn in place.
export function paintTransition(ctx, snapshot, info, {w, h, createCanvas} = {}) {
  if (!info) return false;
  const a = info.amount, e = easings.easeInOut(a);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const redraw = (filter, scale = 1, dx = 0, alpha = 1) => {
    ctx.save();
    if (filter && 'filter' in ctx) ctx.filter = filter;
    ctx.globalAlpha = alpha;
    ctx.translate(w / 2 + dx, h / 2); ctx.scale(scale, scale); ctx.translate(-w / 2, -h / 2);
    ctx.drawImage(snapshot, 0, 0, w, h);
    ctx.restore();
  };
  switch (info.type) {
    case 'dip-black': case 'dip-white':
      ctx.fillStyle = info.type === 'dip-black' ? '#000000' : '#ffffff'; ctx.globalAlpha = e; ctx.fillRect(0, 0, w, h); break;
    case 'flash':
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = a ** 3 * .95; ctx.fillRect(0, 0, w, h); break;
    case 'strobe':
      if (Math.floor(info.p * 8) % 2 === 0) { ctx.fillStyle = '#ffffff'; ctx.globalAlpha = .85 * a; ctx.fillRect(0, 0, w, h); }
      break;
    case 'rack-focus':
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); redraw(`blur(${(e * Math.min(w, h) * .028).toFixed(1)}px)`, 1 + .03 * e); break;
    case 'zoom-blur':
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); redraw(`blur(${(e * Math.min(w, h) * .02).toFixed(1)}px)`, 1 + .45 * e); break;
    case 'spin': {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
      ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate((info.phase === 'out' ? 1 : -1) * e * .5); ctx.scale(1 + .3 * e, 1 + .3 * e); ctx.translate(-w / 2, -h / 2);
      if ('filter' in ctx) ctx.filter = `blur(${(e * Math.min(w, h) * .015).toFixed(1)}px)`; ctx.drawImage(snapshot, 0, 0, w, h); ctx.restore();
      break;
    }
    case 'whip-left': case 'whip-right': {
      const dir = info.type === 'whip-left' ? -1 : 1;
      const travel = (info.phase === 'out' ? 1 : -1) * dir * w * .35 * e;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) for (const wrap of [-w, 0, w]) redraw(`blur(${(e * w * .012).toFixed(1)}px)`, 1, travel + wrap + dir * i * w * .03 * e, i ? .28 : 1);
      break;
    }
    case 'glitch': {
      const slices = 9, seed = Math.floor(info.p * 24);
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < slices; i++) {
        const y = h * i / slices, sh = h / slices + 1;
        const offset = Math.sin(seed * 12.9898 + i * 78.233) * w * .08 * e;
        ctx.drawImage(snapshot, 0, y, w, sh, offset, y, w, sh);
      }
      ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .5 * e;
      ctx.drawImage(snapshot, w * .012 * e, 0, w, h);
      ctx.drawImage(snapshot, -w * .012 * e, 0, w, h);
      break;
    }
    case 'bar-wipe': {
      const x = -w * .3 + info.p * w * 1.6;
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#ffffff'; ctx.shadowBlur = w * .05;
      ctx.fillRect(x - w * .07, 0, w * .14, h);
      break;
    }
    case 'light-leak': {
      ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = e;
      const g = ctx.createRadialGradient?.(w * info.p, h * .35, 0, w * info.p, h * .35, Math.max(w, h) * .8);
      if (g) { g.addColorStop(0, '#fff3d6'); g.addColorStop(.3, '#ff8a3d'); g.addColorStop(1, '#00000000'); ctx.fillStyle = g; }
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'pixelate': {
      const block = Math.max(1, Math.round(1 + e * 40));
      const dw = Math.max(1, Math.ceil(w / block)), dh = Math.max(1, Math.ceil(h / block));
      pixelCanvas ||= createCanvas?.(dw, dh);
      if (!pixelCanvas) break;
      if (pixelCanvas.width !== dw || pixelCanvas.height !== dh) { pixelCanvas.width = dw; pixelCanvas.height = dh; }
      const p = pixelCanvas.getContext('2d'); p.drawImage(snapshot, 0, 0, dw, dh);
      ctx.imageSmoothingEnabled = false; ctx.drawImage(pixelCanvas, 0, 0, w, h);
      break;
    }
  }
  ctx.restore();
  return true;
}
