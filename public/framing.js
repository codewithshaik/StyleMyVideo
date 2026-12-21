// Paints one storyboard line: framing A–F, its card, the hook opener and the camera.
// Everything is a function of time, so the live preview, the prototype and the final render match frame for frame.
import {fontString} from './fonts.js';
import {easings} from './keyframes.js';
import {looks, captionStyles, zoomLevels, itemTime, keywords, lineAt} from './storyboard.js';

const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
const mix = (a, b, p) => a + (b - a) * p;
const out = t => easings.easeOut(clamp(t)), back = t => t >= 1 ? 1 : easings.backOut(clamp(t));
const canvases = new Map();
function scratch(name, w, h) {
  let c = canvases.get(name);
  if (!c) { c = document.createElement('canvas'); canvases.set(name, c); }
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else c.getContext('2d').clearRect(0, 0, w, h);
  return c;
}
const sizeOf = image => [image.videoWidth || image.naturalWidth || image.width, image.videoHeight || image.naturalHeight || image.height];
function rounded(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }
/** Draw an image to cover a box, keeping (fx,fy) of the image as close to the middle as the edges allow. */
export function coverRect(sw, sh, w, h, fx = .5, fy = .5, zoom = 1) {
  const scale = Math.max(w / sw, h / sh) * zoom, cw = w / scale, ch = h / scale;
  return {sx:clamp(fx * sw - cw / 2, 0, sw - cw), sy:clamp(fy * sh - ch / 2, 0, sh - ch), sw:cw, sh:ch};
}
function cover(ctx, image, x, y, w, h, fx, fy, zoom) {
  const [sw, sh] = sizeOf(image); if (!sw || !sh) return;
  const r = coverRect(sw, sh, w, h, fx, fy, zoom);
  ctx.drawImage(image, r.sx, r.sy, r.sw, r.sh, x, y, w, h);
}
export const fontOf = {
  heavy:(size) => fontString('bricolage-grotesque', size, 800), text:(size, weight = 700) => fontString('plus-jakarta-sans', size, weight), caps:size => fontString('anton', size, 400),
  serif:size => fontString('instrument-serif', size, 400, 'italic'), roman:size => fontString('instrument-serif', size, 400), mono:size => fontString('jetbrains-mono', size, 700),
};
/** Largest size at which the text fits the width, up to max. */
function fit(ctx, text, font, width, max) {
  ctx.font = font(100);
  const measured = ctx.measureText(text).width || 1;
  return Math.min(max, 100 * width / measured);
}
function wrap(ctx, text, width, lines = 3) {
  const words = String(text).split(/\s+/).filter(Boolean), rows = [];
  let row = '';
  for (const word of words) {
    const next = row ? row + ' ' + word : word;
    if (row && ctx.measureText(next).width > width && rows.length < lines - 1) { rows.push(row); row = word; } else row = next;
  }
  if (row) rows.push(row);
  return rows;
}
function backdrop(ctx, look, w, h, t = 0) {
  const g = ctx.createRadialGradient(w * .5, h * (.3 + .03 * Math.sin(t * .7)), 0, w * .5, h * .4, Math.max(w, h) * .75);
  g.addColorStop(0, look.bg[0]); g.addColorStop(1, look.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
/** A glass, dark or light panel. Glass blurs what is behind it with a small copy, which stays fast at any size. */
function panel(ctx, look, x, y, w, h, r, {kind = look.card, plate} = {}) {
  ctx.save();
  ctx.shadowColor = '#00000066'; ctx.shadowBlur = r * 1.2; ctx.shadowOffsetY = r * .3;
  rounded(ctx, x, y, w, h, r);
  ctx.fillStyle = kind === 'light' ? '#ffffff' : kind === 'dark' ? '#101319f2' : '#1a2230'; ctx.fill();
  ctx.restore();
  if (kind === 'glass' && plate) {
    ctx.save(); rounded(ctx, x, y, w, h, r); ctx.clip();
    const [pw, ph] = sizeOf(plate), sx = pw / ctx.canvas.width, sy = ph / ctx.canvas.height;
    const small = scratch('glass', 14, Math.max(4, 14 * h / w)), c = small.getContext('2d');
    c.drawImage(plate, clamp(x, 0, ctx.canvas.width) * sx, clamp(y, 0, ctx.canvas.height) * sy, Math.max(1, w * sx), Math.max(1, h * sy), 0, 0, small.width, small.height);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(small, x, y, w, h);
    ctx.fillStyle = '#0c121ea8'; ctx.fillRect(x, y, w, h);
    const shine = ctx.createLinearGradient(x, y, x, y + h); shine.addColorStop(0, '#ffffff2e'); shine.addColorStop(.45, '#ffffff08'); shine.addColorStop(1, '#ffffff12');
    ctx.fillStyle = shine; ctx.fillRect(x, y, w, h); ctx.restore();
  }
  ctx.save(); rounded(ctx, x, y, w, h, r); ctx.lineWidth = Math.max(1, r * .06); ctx.strokeStyle = kind === 'light' ? '#0000001a' : '#ffffff3a'; ctx.stroke(); ctx.restore();
}
function tick(ctx, x, y, r, p, color, ring) {
  ctx.save(); ctx.lineWidth = r * .22; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (p >= .5) { ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x - r * .42, y + r * .02); ctx.lineTo(x - r * .1, y + r * .34); ctx.lineTo(x + r * .46, y - r * .34); ctx.stroke(); }
  else { ctx.strokeStyle = ring; ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, r, p * 20, p * 20 + 1.6); ctx.strokeStyle = color; ctx.stroke(); }
  ctx.restore();
}
/** Count from 0 to a written number, keeping its currency sign, decimals and unit. */
export function countText(text, p) {
  const match = String(text).match(/^(\D*)([\d.,]+)(.*)$/); if (!match) return String(text);
  const digits = match[2].replace(/,/g, ''), target = Number(digits); if (!Number.isFinite(target)) return String(text);
  if (p >= 1) return String(text);
  const places = digits.split('.')[1]?.length || 0, year = target >= 1900 && target <= 2100 && !places;
  const value = (year ? mix(target - 26, target, p) : target * p).toFixed(places);
  return match[1] + (match[2].includes(',') ? Number(value).toLocaleString('en-US') : value) + match[3];
}

/** A card inside a box. t = seconds since the card appeared, length = seconds of the line. */
export function paintCard(ctx, card, box, {look, accent, t, length = 3, unit, plate, big = false}) {
  if (!card || card.type === 'none') return;
  const {x, y, w, h} = box, enter = back(t / .34), ink = big ? look.ink : look.card === 'light' ? '#14161a' : '#ffffff', soft = big ? look.soft : look.card === 'light' ? '#6b6f78' : '#c3cad8';
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 + (1 - out(t / .34)) * unit * .06); ctx.scale(mix(.9, 1, enter), mix(.9, 1, enter)); ctx.globalAlpha *= clamp(t / .16); ctx.translate(-w / 2, -h / 2);
  ctx.textBaseline = 'middle';
  const pad = unit * .045;
  if (card.type === 'comment') {
    const word = card.text || 'your word', bubbleH = Math.min(h * .62, unit * .2), size = fit(ctx, `Comment “${word}”`, fontOf.heavy, w - pad * 2, bubbleH * .42);
    panel(ctx, look, 0, (h - bubbleH) / 2, w, bubbleH, bubbleH * .3, {kind:'light'});
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(w * .16, (h + bubbleH) / 2 - 1); ctx.lineTo(w * .14, (h + bubbleH) / 2 + bubbleH * .2); ctx.lineTo(w * .28, (h + bubbleH) / 2 - 1); ctx.fill();
    ctx.font = fontOf.heavy(size); ctx.textAlign = 'left'; const a = 'Comment ', full = ctx.measureText(`Comment “${word}”`).width; let at = (w - full) / 2;
    ctx.fillStyle = '#14161a'; ctx.fillText(a, at, h / 2); at += ctx.measureText(a).width; ctx.fillStyle = accent === '#ffffff' ? '#2f7bff' : accent; ctx.fillText(`“${word}”`, at, h / 2);
    ctx.restore(); return;
  }
  if (!big) panel(ctx, look, 0, 0, w, h, unit * .04, {plate});
  if (card.type === 'number') {
    const p = out(t / Math.min(1.1, Math.max(.4, length * .5))), size = fit(ctx, card.text, fontOf.heavy, w * (big ? .86 : .46), big ? unit * .42 : h * .56);
    ctx.fillStyle = accent; ctx.font = fontOf.heavy(size);
    if (big) {
      ctx.textAlign = 'center'; ctx.fillText(countText(card.text, p), w / 2, h * .44);
      ctx.fillStyle = ink; ctx.font = fontOf.serif(Math.min(unit * .1, fit(ctx, card.sub || ' ', fontOf.serif, w * .8, unit * .1))); ctx.fillText(card.sub || '', w / 2, h * .44 + size * .68);
      ctx.fillStyle = '#ffffff22'; rounded(ctx, w * .2, h * .44 + size * 1.05, w * .6, unit * .012, 99); ctx.fill(); ctx.fillStyle = accent; rounded(ctx, w * .2, h * .44 + size * 1.05, w * .6 * p, unit * .012, 99); ctx.fill();
    } else {
      ctx.textAlign = 'left'; ctx.fillText(countText(card.text, p), pad, h * (card.sub ? .43 : .52));
      ctx.fillStyle = soft; ctx.font = fontOf.text(Math.min(h * .15, unit * .038), 500); if (card.sub) ctx.fillText(card.sub, pad, h * .8);
      const bars = 6, bw = w * .34 / bars; for (let i = 0; i < bars; i++) { const bh = h * .62 * (.25 + .75 * (i + 1) / bars) * out((t - i * .06) / .4); ctx.fillStyle = i === bars - 1 ? accent : look.card === 'light' ? '#14161a22' : '#ffffff30'; rounded(ctx, w - pad - (bars - i) * bw, h * .82 - bh, bw * .66, Math.max(1, bh), bw * .2); ctx.fill(); }
    }
  } else if (card.type === 'checklist') {
    const items = (card.items || []).slice(0, 5), head = card.text, rowH = Math.min(unit * (big ? .15 : .09), (h - pad * 2) / (items.length + 1)), top = (h - rowH * (items.length + 1)) / 2;
    ctx.textAlign = 'left'; ctx.fillStyle = ink; ctx.font = (big ? fontOf.heavy : fontOf.text)(fit(ctx, head, big ? fontOf.heavy : fontOf.text, w - pad * 2, rowH * .7)); ctx.fillText(head, pad, top + rowH * .45);
    items.forEach((item, i) => {
      const local = t + .0 - itemTime({length}, i, items.length) + .3; if (local < 0) return;
      const p = out(local / .3), cy = top + rowH * (i + 1.5), r = rowH * .24;
      ctx.save(); ctx.globalAlpha *= p; ctx.translate((1 - p) * unit * .05, 0);
      tick(ctx, pad + r, cy, r, clamp(local / .7), accent === '#ffffff' ? '#2fbf71' : accent, look.card === 'light' ? '#00000030' : '#ffffff55');
      ctx.fillStyle = ink; ctx.font = fontOf.text(fit(ctx, item, fontOf.text, w - pad * 2 - r * 3, rowH * .46), 700); ctx.fillText(item, pad + r * 3, cy); ctx.restore();
    });
  } else {
    const quote = card.type === 'quote', font = quote ? fontOf.serif : fontOf.heavy, max = big ? unit * .19 : h * (card.sub ? .32 : .38);
    ctx.textAlign = 'center'; ctx.fillStyle = ink;
    let size = max; ctx.font = font(size); let rows = wrap(ctx, (quote ? '“' : '') + card.text + (quote ? '”' : ''), w - pad * 2, big ? 4 : 2);
    size = Math.min(size, ...rows.map(row => fit(ctx, row, font, w - pad * 2, max)), (h - pad * 2) / (rows.length + (card.sub ? .8 : 0)) / 1.02); ctx.font = font(size);
    const mid = h / 2 - (card.sub ? size * .3 : 0);
    rows.forEach((row, i) => { const p = out((t - i * .1) / .32); ctx.save(); ctx.globalAlpha *= p; ctx.fillStyle = i === rows.length - 1 && rows.length > 1 ? accent : ink; ctx.fillText(row, w / 2, mid + (i - (rows.length - 1) / 2) * size * 1.02 + (1 - p) * size * .4); ctx.restore(); });
    if (card.sub) { ctx.fillStyle = soft; ctx.font = fontOf.text(fit(ctx, card.sub, fontOf.text, w - pad * 2, size * .42), 500); ctx.fillText(card.sub, w / 2, mid + (rows.length + .15) * size * .62 + size * .25); }
  }
  ctx.restore();
}

/** Camera for a line at local time: scale, flash and sideways offset, plus the zoom moments on key words. */
export function cameraAt(line, zooms, level, position) {
  const t = position - (line?.start ?? 0), length = line?.length || 1;
  let scale = 1, flash = 0, dx = 0;
  switch (line?.camera) {
    case 'push': scale = 1 + .1 * clamp(t / length); break;
    case 'pull': scale = 1.14 - .14 * out(t / length); break;
    case 'whip': scale = 1 + .55 * (1 - out(t / .3)); break;
    case 'flash': flash = clamp(1 - t / .22); break;
    case 'push-flash': scale = 1 + .1 * clamp(t / length); flash = clamp(1 - t / .22) * .8; break;
    case 'slide': dx = 1 - out(t / .34); break;
  }
  const amount = zoomLevels[level] ?? 0;
  for (const zoom of zooms || []) {
    const z = position - zoom.time; if (z < 0 || z > zoom.length) continue;
    scale += amount * out(z / .14) * (1 - clamp((z - zoom.length + .25) / .25));
  }
  if (line?.start === 0 || !line) flash = 0; // Never flash the opening frame: it is the picture people see before they press play.
  return {scale, flash, dx};
}
const hookOn = (studio, position) => studio.hook.id && position < studio.hook.length && (studio.hook.style !== 'none' || studio.hook.extra);
/** What the frame at this time needs before it can be painted. */
export function flowNeeds(project, position) {
  const studio = project.studio; if (!studio?.lines?.length) return null;
  const line = lineAt(project, position) || studio.lines.at(-1), hook = hookOn(studio, position);
  const behind = hook && (studio.hook.style === 'behind' || ['collage', 'widgets', 'count', 'name'].includes(studio.hook.extra));
  return {studio, line, hook, matte:Boolean(behind || line.framing === 'D'), face:true, screen:['B', 'C', 'D'].includes(line.framing) && line.screen ? line.screen : ''};
}
/** The clip with the hook's engine effect switched on for the opening seconds. The saved clip stays as it is. */
export function hookClip(project, clip) {
  const hook = project.studio?.hook;
  if (!clip || !hook?.effect || clip.start >= hook.length || clip.effect) return clip;
  return {...clip, effect:hook.effect, effectStart:0, effectDuration:Math.min(hook.length - clip.start, clip.length), effectText:hook.text.filter(Boolean).join(' ') || undefined};
}

const defaultHead = (w, h) => ({x:w / 2, y:h * (h > w ? .36 : .4), height:Math.min(w, h) * .34});
function hookText(ctx, style, text, {w, h, unit, t, length, look, accent, head, size, layer}) {
  const [a = '', b = '', c = ''] = text, leave = clamp((length - t) / .25), alpha = clamp(t / .08) * leave;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const low = Math.min(h * .8, head.y + head.height * 1.15 + unit * .12), shadow = () => { ctx.shadowColor = '#000000a0'; ctx.shadowBlur = unit * .03; };
  const slam = (at, from = 1.5) => mix(from, 1, back((t - at) / .26));
  const row = (label, font, y, max, color, at, extra = {}) => {
    if (!label || t < at) return 0;
    const s = fit(ctx, label, font, w * (extra.width || .88), max * size); ctx.save(); ctx.translate(w / 2, y); ctx.rotate(extra.rotate || 0); const k = slam(at, extra.from); ctx.scale(k, k); ctx.globalAlpha *= clamp((t - at) / .1);
    ctx.font = font(s); const tw = ctx.measureText(label).width;
    if (extra.box) { ctx.fillStyle = extra.box; rounded(ctx, -tw / 2 - s * .24, -s * .62, tw + s * .48, s * 1.2, extra.radius ?? s * .08); ctx.fill(); } else shadow();
    ctx.fillStyle = color; ctx.fillText(label, 0, extra.box ? s * .02 : 0); ctx.restore(); return s;
  };
  if (style === 'behind') {
    if (layer === 'back' && a) {
      const s = fit(ctx, a, fontOf.heavy, w * .94, h * .3) * Math.min(1.25, size), y = Math.max(s * .5 + unit * .04, head.y - head.height * .42);
      ctx.translate(w / 2, y + (1 - out(t / .3)) * -unit * .3); ctx.scale(slam(0, 1.25), slam(0, 1.25) * Math.min(2.1, Math.max(1, h * .19 / s))); ctx.font = fontOf.heavy(s);
      if (look.neon) { ctx.shadowColor = accent; ctx.shadowBlur = unit * .09; ctx.globalAlpha *= t < .5 && Math.floor(t * 22) % 3 === 0 ? .35 : 1; ctx.strokeStyle = accent; ctx.lineWidth = s * .05; ctx.strokeText(a, 0, 0); }
      ctx.fillStyle = look.neon ? '#ffffff' : accent === '#ffffff' ? '#ffffff' : accent; ctx.fillText(a, 0, 0);
    }
    if (layer === 'front' && b) row(b, fontOf.serif, low, unit * .2, '#ffffff', .22);
  } else if (layer === 'front') {
    if (style === 'serif-stack') { row(a, fontOf.roman, low - unit * .15, unit * .075, '#fff', 0, {from:1.1}); row(b, fontOf.serif, low, unit * .2, accent, .18, {from:1.2}); row(c, fontOf.roman, low + unit * .14, unit * .075, '#fff', .36, {from:1.1}); }
    if (style === 'marker') { row(a, fontOf.heavy, low - unit * .07, unit * .095, '#14161a', 0, {box:'#ffffff', width:.8}); row(b, fontOf.heavy, low + unit * .06, unit * .095, '#14161a', .2, {box:'#ffe14a', width:.8}); }
    if (style === 'red-block') { row(a, fontOf.text, low - unit * .15, unit * .06, '#fff', 0); row(b, fontOf.caps, low, unit * .19, '#fff', .14, {box:'#e5202e', rotate:-.045, width:.8, from:1.8}); row(c, fontOf.text, low + unit * .17, unit * .06, '#fff', .32); }
    if (style === 'stamp') {
      const s = fit(ctx, a, fontOf.caps, w * .7, unit * .22 * size), k = mix(2.6, 1, out(t / .16)), shake = t > .16 && t < .4 ? Math.sin(t * 90) * unit * .008 : 0;
      ctx.translate(w / 2 + shake, low); ctx.rotate(-.16); ctx.scale(k, k); ctx.font = fontOf.caps(s); const tw = ctx.measureText(a).width;
      ctx.strokeStyle = ctx.fillStyle = accent === '#ffffff' ? '#ff2d3d' : accent; ctx.lineWidth = s * .07; rounded(ctx, -tw / 2 - s * .25, -s * .68, tw + s * .5, s * 1.36, s * .1); ctx.stroke(); ctx.fillText(a, 0, s * .04);
    }
    if (style === 'frosted') [a, b, c].forEach((label, i) => row(label, i === 1 ? fontOf.heavy : fontOf.text, low + (i - 1) * unit * .13, unit * (i === 1 ? .085 : .055), '#fff', i * .16, {box:i === 1 ? accent + 'd8' : '#1a2230c8', radius:unit, width:.76, from:1.15}));
    if (style === 'serif-line') { ctx.font = fontOf.serif(unit * .11 * size); const rows = wrap(ctx, a, w * .8, 2); rows.forEach((label, i) => row(label, fontOf.serif, low + (i - (rows.length - 1) / 2) * unit * .11 * size, unit * .11, '#fff', i * .15, {from:1.04})); }
    if (style === 'caps-stack') [a, b, c].forEach((label, i) => row(label.toUpperCase(), fontOf.caps, low + (i - 1) * unit * .165, unit * .16, i === 1 ? accent : '#fff', i * .2, {from:1.7}));
    if (style === 'chat') {
      const p = back(t / .3), bw = w * .74, s = unit * .058 * size; ctx.font = fontOf.text(s, 500); const rows = wrap(ctx, a, bw - s * 1.6, 3), bh = s * (1.3 * rows.length + 1.1); ctx.textAlign = 'left';
      ctx.translate(w * .1, low - bh * .7); ctx.scale(p, p); ctx.fillStyle = '#ffffff'; rounded(ctx, 0, 0, bw, bh, s * .9); ctx.fill(); ctx.fillStyle = '#14161a'; rows.forEach((label, i) => ctx.fillText(label, s * .8, s * (1.2 + i * 1.3)));
      if (t > .7) { const q = back((t - .7) / .3), rw = s * 4; ctx.translate(w * .8 - rw, bh + s * .5); ctx.scale(q, q); ctx.fillStyle = accent === '#ffffff' ? '#2f7bff' : accent; rounded(ctx, 0, 0, rw, s * 1.9, s * .9); ctx.fill(); ctx.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(rw / 2 + (i - 1) * s * .7, s * .95 - Math.max(0, Math.sin(t * 9 - i)) * s * .2, s * .18, 0, 7); ctx.fill(); } }
    }
  }
  ctx.restore();
}
function hookExtra(ctx, extra, {w, h, unit, t, length, look, accent, head, plate, words, handle, title, layer}) {
  if (!extra || extra === 'count') return;
  const leave = clamp((length - t) / .22), keys = keywords(words, 4).map(item => item.text), number = words.map(word => word.text.match(/[₹$€£]?\d[\d.,]*[%xk+]?/)?.[0]).find(Boolean) || '';
  const top = Math.max(unit * .1, head.y - head.height * 1.05), chin = Math.min(h * .82, head.y + head.height * .85);
  ctx.save(); ctx.globalAlpha *= leave; ctx.textBaseline = 'middle';
  if (extra === 'brackets' && layer === 'front') {
    const p = out(t / .3), s = mix(unit * .9, head.height * 1.5, p), l = s * .22; ctx.strokeStyle = accent; ctx.lineWidth = unit * .009; ctx.lineCap = 'round'; ctx.translate(head.x, head.y);
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.beginPath(); ctx.moveTo(sx * s / 2, sy * (s / 2 - l)); ctx.lineTo(sx * s / 2, sy * s / 2); ctx.lineTo(sx * (s / 2 - l), sy * s / 2); ctx.stroke(); }
    if (t > .3) { ctx.fillStyle = accent; ctx.font = fontOf.mono(unit * .03); ctx.textAlign = 'left'; ctx.fillText('LOCKED ON' + (Math.floor(t * 3) % 2 ? ' ●' : ''), -s / 2, -s / 2 - unit * .035); }
  }
  if (extra === 'collage' && layer === 'back') { ctx.globalAlpha *= clamp(t / .1); const word = (keys[0] || 'STOP').toUpperCase(), s = fit(ctx, word, fontOf.caps, w * .98, h * .34); ctx.translate(w / 2, Math.max(s * .5, head.y - head.height * .3)); const k = mix(1.4, 1, out(t / .22)); ctx.scale(k, k * Math.min(1.8, Math.max(1, h * .24 / s))); ctx.textAlign = 'center'; ctx.fillStyle = '#e5202e'; ctx.font = fontOf.caps(s); ctx.fillText(word, 0, 0); }
  if (extra === 'widgets') {
    const labels = keys.length ? keys : ['Watch']; const spots = [[.05, top, 'front'], [.6, top + unit * .1, 'back'], [.04, head.y + head.height * .3, 'back'], [.62, chin, 'front']];
    labels.slice(0, 4).forEach((label, i) => {
      const at = i * .16, p = back((t - at) / .34); if (t < at || spots[i][2] !== layer) return;
      const bw = w * .33, bh = unit * .16, x = spots[i][0] * w, y = clamp(spots[i][1] + Math.sin(t * 2 + i) * unit * .008, unit * .04, h * .84);
      ctx.save(); ctx.translate(x + bw / 2, y + bh / 2); ctx.scale(p, p); ctx.translate(-bw / 2, -bh / 2); panel(ctx, look, 0, 0, bw, bh, unit * .035, {kind:'glass', plate});
      tick(ctx, unit * .06, bh / 2, unit * .025, 1, accent === '#ffffff' ? '#38d39f' : accent, '#fff'); ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = fontOf.text(fit(ctx, label, fontOf.text, bw - unit * .13, unit * .05)); ctx.fillText(label, unit * .105, bh / 2); ctx.restore();
    });
    if (layer === 'front' && handle && t > .5) { const s = unit * .042; ctx.font = fontOf.text(s); const tw = ctx.measureText(handle).width; panel(ctx, look, w / 2 - tw / 2 - s, chin + unit * .2, tw + s * 2, s * 2, s, {kind:'glass', plate}); ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(handle, w / 2, chin + unit * .2 + s); }
  }
  if (layer === 'front' && ['graph', 'checklist', 'notify', 'search', 'ticker', 'name'].includes(extra)) {
    if (extra === 'graph') {
      const bw = w * .82, bh = unit * .36, x = (w - bw) / 2, y = Math.min(h - bh - unit * .16, chin), p = out(t / Math.min(1.6, length * .6)); panel(ctx, look, x, y, bw, bh, unit * .05, {kind:'glass', plate});
      ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = fontOf.heavy(unit * .11); ctx.fillText(number ? countText(number, p) : keys[0] || '', x + unit * .05, y + unit * .09); if (number) { ctx.fillStyle = '#c3cad8'; ctx.font = fontOf.text(unit * .036, 500); ctx.fillText(keys.find(key => key !== number) || '', x + unit * .05, y + unit * .16); }
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, bw * p, bh); ctx.clip(); ctx.beginPath(); const px = i => x + unit * .05 + (bw - unit * .1) * i / 8, py = i => y + bh - unit * .05 - unit * .15 * [0, .12, .08, .3, .26, .5, .62, .8, 1][i]; for (let i = 0; i <= 8; i++) i ? ctx.lineTo(px(i), py(i)) : ctx.moveTo(px(i), py(i)); ctx.strokeStyle = accent; ctx.lineWidth = unit * .011; ctx.lineJoin = 'round'; ctx.stroke(); ctx.lineTo(px(8), y + bh); ctx.lineTo(px(0), y + bh); ctx.fillStyle = accent + '33'; ctx.fill(); ctx.restore();
    }
    if (extra === 'checklist') { const bh = unit * .46, y = Math.min(h - bh - unit * .14, chin); paintCard(ctx, {type:'checklist', text:title, items:keys.slice(0, 4)}, {x:w * .1, y, w:w * .8, h:bh}, {look:{...look, card:'glass'}, accent, t, length:length * .9, unit, plate}); }
    if (extra === 'notify') keys.slice(0, 3).forEach((label, i) => { const p = back((t - i * .35) / .32); if (t < i * .35) return; const bw = w * .84, bh = unit * .13, y = unit * .1 + i * (bh + unit * .025); ctx.save(); ctx.translate(w / 2, y + bh / 2 - (1 - out((t - i * .35) / .3)) * unit * .12); ctx.scale(mix(.92, 1, p), mix(.92, 1, p)); ctx.translate(-bw / 2, -bh / 2); panel(ctx, look, 0, 0, bw, bh, unit * .035, {kind:'glass', plate}); ctx.fillStyle = accent; rounded(ctx, bh * .2, bh * .2, bh * .6, bh * .6, bh * .16); ctx.fill(); ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = fontOf.text(unit * .046); ctx.fillText(label, bh, bh / 2); ctx.textAlign = 'right'; ctx.fillStyle = '#c3cad8'; ctx.font = fontOf.text(unit * .03, 500); ctx.fillText('now', bw - bh * .25, bh / 2); ctx.restore(); });
    if (extra === 'search') { const query = title.toLowerCase(), bh = unit * .13, y = Math.max(unit * .1, top - bh * .4); panel(ctx, look, w * .07, y, w * .86, bh, bh / 2, {kind:'light'}); ctx.strokeStyle = '#6b6f78'; ctx.lineWidth = unit * .008; ctx.beginPath(); ctx.arc(w * .07 + bh * .5, y + bh * .46, bh * .17, 0, 7); ctx.moveTo(w * .07 + bh * .63, y + bh * .6); ctx.lineTo(w * .07 + bh * .76, y + bh * .73); ctx.stroke(); ctx.textAlign = 'left'; ctx.fillStyle = '#14161a'; ctx.font = fontOf.text(fit(ctx, query, fontOf.text, w * .86 - bh * 1.5, unit * .055), 500); const shown = query.slice(0, Math.ceil(query.length * clamp(t / 1.1))); ctx.fillText(shown + (Math.floor(t * 3) % 2 ? '|' : ''), w * .07 + bh * .95, y + bh / 2); }
    if (extra === 'ticker') { const bh = unit * .15, y = Math.min(h * .74, chin + unit * .1), p = out(t / .3), line = words.map(word => word.text).join(' ').toUpperCase(); ctx.save(); ctx.translate((p - 1) * w, 0); ctx.fillStyle = '#e5202e'; ctx.fillRect(0, y - unit * .075, w * .42, unit * .075); ctx.fillStyle = '#ffffff'; ctx.font = fontOf.caps(unit * .046); ctx.textAlign = 'left'; ctx.fillText('BREAKING', unit * .04, y - unit * .036); ctx.fillStyle = '#0b0c10ee'; ctx.fillRect(0, y, w, bh); ctx.fillStyle = '#fff'; ctx.font = fontOf.caps(unit * .078); ctx.fillText(line, unit * .04 - Math.max(0, t - .5) * unit * .32, y + bh * .52); ctx.restore(); }
    if (extra === 'name') { const p = out(t / .35), bh = unit * .16, y = Math.min(h * .72, chin + unit * .08), name = handle || title; ctx.save(); ctx.translate((p - 1) * w * .8, 0); ctx.fillStyle = accent; ctx.fillRect(w * .07, y, unit * .012, bh); ctx.fillStyle = '#fff'; ctx.shadowColor = '#000a'; ctx.shadowBlur = unit * .02; ctx.textAlign = 'left'; ctx.font = fontOf.heavy(fit(ctx, name, fontOf.heavy, w * .75, unit * .1)); ctx.fillText(name, w * .07 + unit * .04, y + bh * .36); if (handle) { ctx.font = fontOf.serif(unit * .055); ctx.fillText(title, w * .07 + unit * .04, y + bh * .82, w * .75); } ctx.restore(); }
  }
  ctx.restore();
}

/**
 * Repaint the frame for the storyboard line. `plate` is the graded footage at full frame, `subject` the cut-out person or null.
 * Returns where captions go: {y} as a fraction of the height.
 */
export function paintFlow(ctx, {project, position, plate, subject, head, screen, words, bare}) {
  const {width:w, height:h} = ctx.canvas, unit = Math.min(w, h), needs = flowNeeds(project, position); if (!needs) return null;
  const {studio, line, hook} = needs, look = {...looks[studio.look] || looks['behind-you'], neon:Boolean(studio.hook.neon)}, accent = studio.accent || look.accent;
  const face = head?.height ? head : defaultHead(w, h), t = position - line.start, fx = face.x / w, fy = face.y / h, tall = h >= w;
  const cam = cameraAt(line, studio.zooms, studio.zoom, position), card = {look, accent, length:line.length, unit};
  const captionY = clamp(studio.captions.y ?? .7, .08, .92); let y = captionY;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  const drawFull = image => { const s = cam.scale, x = clamp(face.x - face.x * s, w - w * s, 0), yy = clamp(face.y - face.y * s, h - h * s, 0); ctx.drawImage(image, x + cam.dx * w, yy, w * s, h * s); };
  const inset = (p = 1) => { // you, bottom left, over the screen
    const bw = w * (tall ? .44 : .26), bh = bw * 1.22, x = w * .05, yy = h - bh - h * (tall ? .07 : .05);
    ctx.save(); ctx.translate(x + bw / 2, yy + bh / 2 + (1 - p) * bh * .6); ctx.globalAlpha *= p;
    if (line.cutout && subject) { const k = bw * 1.7 / w, cx = face.x; ctx.shadowColor = '#000a'; ctx.shadowBlur = unit * .04; ctx.drawImage(subject, -cx * k, h - (yy + bh / 2) - (h - Math.max(0, face.y - face.height)) * k, w * k, h * k); }
    else { ctx.shadowColor = '#000a'; ctx.shadowBlur = unit * .04; rounded(ctx, -bw / 2, -bh / 2, bw, bh, unit * .045); ctx.fillStyle = '#000'; ctx.fill(); ctx.shadowBlur = 0; ctx.clip(); cover(ctx, plate, -bw / 2, -bh / 2, bw, bh, fx, fy + .04, Math.max(1, Math.min(1.9, h * .3 / face.height * .62)) * cam.scale); ctx.restore(); ctx.save(); ctx.translate(x + bw / 2, yy + bh / 2 + (1 - p) * bh * .6); rounded(ctx, -bw / 2, -bh / 2, bw, bh, unit * .045); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = unit * .006; ctx.stroke(); }
    ctx.restore();
  };
  const screenArea = (x, yy, sw, sh, drift = 0) => { if (screen) { cover(ctx, screen, x, yy, sw, sh, .5, .3 + drift, 1 + .04 * clamp(t / line.length)); return true; } return false; };
  const enter = line.start < .05 ? 1 : out(t / .28);
  switch (line.framing) {
    case 'B':
      if (!screenArea(0, 0, w, h)) { backdrop(ctx, look, w, h, t); paintCard(ctx, line.card.type === 'none' ? {type:'title', text:line.title} : line.card, {x:w * .06, y:h * .14, w:w * .88, h:h * .56}, {...card, t, big:true}); }
      y = Math.max(captionY, .8); break;
    case 'C': {
      const split = tall ? h * .5 : h, half = tall ? w : w / 2, slide = (1 - enter) * (tall ? split : half);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, half, split); ctx.clip(); ctx.translate(tall ? 0 : -slide, tall ? -slide : 0);
      if (!screenArea(0, 0, half, split)) { backdrop(ctx, look, half, split, t); paintCard(ctx, line.card.type === 'none' ? {type:'title', text:line.title} : line.card, {x:half * .07, y:split * .1, w:half * .86, h:split * .7}, {...card, t, big:true}); }
      ctx.restore();
      if (tall) { cover(ctx, plate, 0, split - slide * .0, w, h - split, fx, fy + face.height / h * .35, Math.max(1, Math.min(1.35, (h - split) * .5 / face.height)) * cam.scale); ctx.fillStyle = accent; ctx.fillRect(0, split - unit * .004, w * enter, unit * .008); }
      else { cover(ctx, plate, half, 0, w - half, h, fx, .5, cam.scale); ctx.fillStyle = accent; ctx.fillRect(half - unit * .004, 0, unit * .008, h * enter); }
      y = tall ? .5 : Math.max(captionY, .84); break;
    }
    case 'D':
      if (!screenArea(0, 0, w, h)) { backdrop(ctx, look, w, h, t); paintCard(ctx, line.card.type === 'none' ? {type:'title', text:line.title} : line.card, {x:w * .06, y:h * .08, w:w * .88, h:h * (tall ? .42 : .6)}, {...card, t, big:true}); }
      inset(enter); y = tall ? .6 : .88; break;
    case 'E':
      backdrop(ctx, look, w, h, t); paintCard(ctx, line.card.type === 'none' ? {type:'title', text:line.title} : line.card, {x:w * .06, y:h * .16, w:w * .88, h:h * .54}, {...card, t, big:true});
      if (enter < 1) { ctx.globalAlpha = 1 - enter; drawFull(plate); ctx.globalAlpha = 1; }
      y = Math.max(captionY, .8); break;
    default: {
      const gray = hook && studio.hook.extra === 'collage';
      if (gray) ctx.filter = 'grayscale(1) contrast(1.25)';
      drawFull(plate); ctx.filter = 'none';
      if (hook && !bare) {
        const env = {w, h, unit, t:position, length:studio.hook.length, look, accent, head:face, plate, words:words || [], handle:project.brand?.handle || '', title:keywords(words || [], 2).map(item => item.text).join(' ') || line.title, size:studio.hook.size || 1};
        hookExtra(ctx, studio.hook.extra, {...env, layer:'back'}); hookText(ctx, studio.hook.style, studio.hook.text, {...env, layer:'back'});
        if (subject) { if (gray) ctx.filter = 'grayscale(1) contrast(1.25)'; drawFull(subject); ctx.filter = 'none'; }
        hookExtra(ctx, studio.hook.extra, {...env, layer:'front'}); hookText(ctx, studio.hook.style, studio.hook.text, {...env, layer:'front'});
        y = Math.max(captionY, .84);
      }
      if (line.framing === 'F' && line.card.type !== 'none' && !(hook && position < studio.hook.length)) {
        const at = t - (line.start < studio.hook.length && studio.hook.id ? Math.max(0, studio.hook.length - line.start) : .25);
        if (at >= 0) { const bw = w * (tall ? .8 : .4), bh = line.card.type === 'checklist' ? unit * .44 : unit * .3, top = tall ? Math.min(h * .66, Math.max(h * .5, face.y + face.height * .95)) : h * .3; paintCard(ctx, line.card, {x:tall ? (w - bw) / 2 : fx > .5 ? w * .05 : w * .55, y:top, w:bw, h:bh}, {...card, t:at, plate}); y = tall ? Math.min(.9, (top + bh) / h + .07) : Math.max(captionY, .85); }
      }
    }
  }
  if (cam.flash > 0) { ctx.globalAlpha = cam.flash; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); }
  ctx.restore();
  return {y, line};
}

/** Caption look for the whole edit: style, motion, size, colours and the brand accent on key words. */
export function flowCaption(studio, y) {
  const c = studio.captions; if (!c.on) return null;
  const item = captionStyles.find(style => style.id === c.style) || captionStyles[0], accent = c.accent || studio.accent;
  const kit = {...item.style, size:item.style.size * (c.size || 1), color:c.color || '#ffffff', accentColor:accent, decorationColor:item.style.decoration === 'pill' ? accent : item.style.decorationColor, y:item.y && y === (c.y ?? .7) ? item.y : y, x:.5};
  if (item.id === 'glow') { kit.shadow = accent; }
  const motion = {cut:['none', 'all'], words:['rise', 'build'], fade:['fade', 'all'], pop:['pop', 'build']}[c.motion] || ['rise', 'build'];
  kit.animation = motion[0]; kit.reveal = item.reveal || (item.style.groupSize === 1 ? 'single' : motion[1]);
  if (kit.decoration === 'pill') kit.accentColor = '#ffffff';
  return kit;
}
/** Mark the strongest word in a cue so the accent colour lands on it. */
export function emphasise(words) {
  const key = keywords(words, 2).map(item => item.key), clean = text => String(text).toLowerCase().replace(/^[^\p{L}\p{N}₹$€£]+|[^\p{L}\p{N}%+]+$/gu, '');
  return words.map(word => ({...word, emphasis:key.includes(clean(word.text))}));
}
