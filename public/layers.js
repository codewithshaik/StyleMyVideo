// Free graphic layers composited over, under and around the main clip.
// Every layer has a time range, a placement band (z), a transform that can be keyframed,
// entry/exit animations and an optional attachment to the tracked face.
import {animateProperties, easings, popScale, easingFunction} from './keyframes.js';
import {paintWords, splitWords, presetStyle, defaultTextStyle} from './kinetic.js';
import {fontString} from './fonts.js';
import {maskPath, depthSplitY} from './masks.js';

const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
export const layerBands = [['back','Behind everything (over the clip)'],['behind','Behind the person'],['split','Behind the head, in front of the body'],['front','In front of the person'],['top','Top overlay']];
export const enterPresets = [['none','None'],['fade','Fade'],['pop','Pop'],['slide-up','Slide up'],['slide-down','Slide down'],['slide-left','Slide from right'],['slide-right','Slide from left'],['blur','Blur in'],['zoom','Zoom in'],['wipe','Wipe'],['spin','Spin in'],['drop','Drop + bounce']];
export const exitPresets = [['none','None'],['fade','Fade'],['pop','Pop out'],['slide-up','Slide up'],['slide-down','Slide down'],['blur','Blur out'],['zoom','Zoom out'],['wipe','Wipe']];
export const shapeKinds = [['rect','Rectangle'],['round','Rounded rectangle'],['ellipse','Ellipse'],['star','Star'],['burst','Star burst'],['cross','Cross'],['line','Bar'],['arrow','Arrow'],['bang','Exclamation marks'],['ring','Ring'],['scribble-circle','Hand-drawn circle'],['squiggle','Squiggle underline'],['doodle-arrow','Hand-drawn arrow'],['sparkle','Sparkle'],['heart','Heart'],['speed-lines','Speed lines']];
export const hudStyles = [['brackets','Corner brackets'],['box-handles','Box + corner handles'],['crosshair','Crosshair'],['circle','Focus circle']];
export const fxKinds = [['dim','Dim'],['vignette','Vignette'],['grain','Film grain'],['flash','Flash'],['tint','Colour tint'],['letterbox','Letterbox bars'],['scanlines','Scanlines'],['light-leak','Light leak'],['rgb-split','RGB split (over footage)'],['glow-sweep','Glow sweep'],['halftone','Halftone dots'],['solid','Solid colour']];
export const deviceFrames = [['none','No frame'],['phone','Phone'],['card','Rounded card'],['browser','Browser window'],['polaroid','Polaroid']];

export const layerTypes = [
  ['text','Text'],['shape','Shape'],['image','Image / sticker'],['video','Picture-in-picture video'],['hud','Face tracking HUD'],
  ['list','List with stepping highlight'],['card','Social card'],['outro','Outro end card'],['fx','Overlay effect'],
];

export function createLayer(type, start = 0, overrides = {}) {
  const base = {id:globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2), type, start, length:3, z:'front',
    x:.5, y:.5, scale:1, rotation:0, opacity:1, blur:0, tracks:{}, enter:{preset:'fade', duration:.3}, exit:{preset:'fade', duration:.25}, attach:'none'};
  const kinds = {
    text:{name:'Text', text:'YOUR TEXT HERE', style:presetStyle('bold-pop'), enter:{preset:'none', duration:.2}, y:.5},
    shape:{name:'Shape', shape:'round', w:.4, h:.12, fill:'#ffd84a', stroke:'', strokeWidth:0, radius:.3, points:5, enter:{preset:'pop', duration:.3}},
    image:{name:'Sticker', asset:'', w:.35, radius:.04, border:0, borderColor:'#ffffff', shadow:.5, greyscale:false, frame:'none', enter:{preset:'pop', duration:.3}},
    video:{name:'Picture in picture', asset:'', offset:0, w:.5, h:.5, frame:'phone', radius:.06, greyscale:false, loop:true, enter:{preset:'slide-up', duration:.35}},
    hud:{name:'Tracking HUD', z:'top', style:'brackets', color:'#ffd84a', size:1, readout:true, label:'FACE', attach:'face', enter:{preset:'fade', duration:.2}},
    list:{name:'List', items:'Type wall|The stack|Depth scatter|Rack focus|Spatial glass|Spotlight', step:1, color:'#ffffff', highlightColor:'#ffd84a', font:'inter', size:.034, columns:2, x:.5, y:.2, enter:{preset:'fade', duration:.3}},
    card:{name:'Social card', handle:'@yourhandle', displayName:'Your Name', comment:'Comment "STYLE" and I\'ll send you the link', avatar:'', accent:'#ffd84a', y:.62, enter:{preset:'slide-up', duration:.4}},
    outro:{name:'Outro', z:'top', handle:'@YOURHANDLE', logo:'', dim:.7, cta:'', colors:['#feda75','#fa7e1e','#d62976','#962fbf','#4f5bd5'], length:4, enter:{preset:'none', duration:.2}, exit:{preset:'none', duration:.2}},
    fx:{name:'Overlay effect', z:'top', fx:'vignette', amount:.6, color:'#000000', enter:{preset:'fade', duration:.3}},
  };
  return {...base, ...(kinds[type] || {}), ...overrides};
}

// Entry/exit envelope: returns {alpha, scale, dx, dy, blur, rotate, wipe} for the layer at local time t.
export function envelope(layer, t) {
  const result = {alpha:1, scale:1, dx:0, dy:0, blur:0, rotate:0, wipe:1};
  const apply = (preset, p, exiting) => {
    const n = 1 - p;
    switch (preset) {
      case 'fade': result.alpha *= p; break;
      case 'pop': result.scale *= exiting ? .6 + .4 * p : popScale(p * .25, {duration:.25}); result.alpha *= clamp(p * 3); break;
      case 'slide-up': result.dy += (exiting ? -1 : 1) * .12 * easings.easeOut(n) ; result.alpha *= p; break;
      case 'slide-down': result.dy -= (exiting ? -1 : 1) * .12 * easings.easeOut(n); result.alpha *= p; break;
      case 'slide-left': result.dx += .6 * n * n; result.alpha *= clamp(p * 2); break;
      case 'slide-right': result.dx -= .6 * n * n; result.alpha *= clamp(p * 2); break;
      case 'blur': result.blur += 24 * n; result.alpha *= p; break;
      case 'zoom': result.scale *= exiting ? 1 + .4 * n : .4 + .6 * easings.backOut(p); result.alpha *= clamp(p * 2); break;
      case 'wipe': result.wipe *= easings.easeInOut(p); break;
      case 'spin': result.rotate += -Math.PI * .5 * n * n; result.scale *= .5 + .5 * p; result.alpha *= p; break;
      case 'drop': result.dy -= .25 * (1 - easings.bounce(p)); result.alpha *= clamp(p * 4); break;
    }
  };
  const enter = layer.enter || {}, exit = layer.exit || {};
  const inDuration = Math.max(.01, enter.duration ?? .3), outDuration = Math.max(.01, exit.duration ?? .25);
  if (enter.preset && enter.preset !== 'none' && t < inDuration) apply(enter.preset, easingFunction(enter.ease || 'easeOut')(t / inDuration), false);
  const remaining = layer.length - t;
  if (exit.preset && exit.preset !== 'none' && remaining < outDuration) apply(exit.preset, clamp(remaining / outDuration), true);
  return result;
}

export function activeLayers(layers, position) {
  return (layers || []).filter(layer => !layer.hidden && position >= layer.start && position < layer.start + layer.length);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)));
  else ctx.rect(x, y, w, h);
}
function drawCover(ctx, source, x, y, w, h, contain = false) {
  const sw = source?.videoWidth || source?.naturalWidth || source?.width, sh = source?.videoHeight || source?.naturalHeight || source?.height;
  if (!sw || !sh) return false;
  const scale = contain ? Math.min(w / sw, h / sh) : Math.max(w / sw, h / sh);
  ctx.drawImage(source, x + (w - sw * scale) / 2, y + (h - sh * scale) / 2, sw * scale, sh * scale);
  return true;
}
function starPath(ctx, points, outer, inner) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer, a = i * Math.PI / points - Math.PI / 2;
    if (i) ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}
function fillStroke(ctx, layer, unit) {
  if (layer.fill) { ctx.fillStyle = layer.fill; ctx.fill(); }
  if (layer.stroke && layer.strokeWidth > 0) { ctx.lineWidth = layer.strokeWidth * unit; ctx.strokeStyle = layer.stroke; ctx.stroke(); }
}

// Hand-drawn shapes as polylines, with a little deterministic wobble so they read as drawn.
export function doodlePoints(kind, w, h, seed = 3) {
  let state = seed * 2654435761 | 0;
  const jitter = amount => { state = (Math.imul(state, 1664525) + 1013904223) | 0; return ((state >>> 8) / 16777216 - .5) * amount; };
  const main = [];
  if (kind === 'scribble-circle') {
    for (let i = 0; i <= 64; i++) { const a = -Math.PI * .6 + i / 64 * Math.PI * 2.15, wob = 1 + jitter(.06); main.push([Math.cos(a) * w / 2 * wob, Math.sin(a) * h / 2 * wob]); }
    return {main};
  }
  if (kind === 'squiggle') {
    for (let i = 0; i <= 48; i++) { const x = -w / 2 + i / 48 * w; main.push([x, Math.sin(i / 48 * Math.PI * 6) * h * .3 + jitter(h * .05)]); }
    return {main};
  }
  for (let i = 0; i <= 40; i++) { const p = i / 40; main.push([-w / 2 + p * w, Math.sin(p * Math.PI) * -h * .45 + jitter(h * .03)]); }
  const [ex, ey] = main[main.length - 1], [px, py] = main[main.length - 4];
  const a = Math.atan2(ey - py, ex - px), len = Math.min(w, h) * .35 + w * .05;
  return {main, head: [[ex + Math.cos(a + 2.5) * len, ey + Math.sin(a + 2.5) * len], [ex, ey], [ex + Math.cos(a - 2.5) * len, ey + Math.sin(a - 2.5) * len]]};
}
function strokePartial(ctx, points, progress) {
  if (progress <= 0 || points.length < 2) return;
  const count = (points.length - 1) * clamp(progress), whole = Math.floor(count);
  ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i <= whole; i++) ctx.lineTo(points[i][0], points[i][1]);
  if (whole < points.length - 1) { const f = count - whole, [ax, ay] = points[whole], [bx, by] = points[whole + 1]; ctx.lineTo(ax + (bx - ax) * f, ay + (by - ay) * f); }
  ctx.stroke();
}

const painters = {
  text(ctx, layer, t, env) {
    const words = layer.words?.length ? layer.words : splitWords(layer.text, Math.min(layer.length * .6, 1.6), layer.style?.stagger);
    paintWords(ctx, words, {...defaultTextStyle, ...layer.style}, t, {unit:env.unit, width:env.w});
  },
  shape(ctx, layer, t, env) {
    const w = (layer.w ?? .3) * env.w, h = (layer.h ?? .1) * env.w, u = env.unit;
    switch (layer.shape) {
      case 'rect': ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); fillStroke(ctx, layer, u); break;
      case 'round': roundRect(ctx, -w / 2, -h / 2, w, h, (layer.radius ?? .3) * Math.min(w, h)); fillStroke(ctx, layer, u); break;
      case 'ellipse': ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); fillStroke(ctx, layer, u); break;
      case 'ring': ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, (layer.strokeWidth || .01) * u); ctx.strokeStyle = layer.stroke || layer.fill || '#fff'; ctx.stroke(); break;
      case 'star': starPath(ctx, Math.max(3, layer.points || 5), w / 2, w / 4.6); fillStroke(ctx, layer, u); break;
      case 'burst': ctx.rotate(t * .4); starPath(ctx, Math.max(6, layer.points || 14), w / 2, w * .36); fillStroke(ctx, layer, u); break;
      case 'cross': {
        const c = Math.min(w, h) / 3;
        ctx.beginPath(); ctx.rect(-c / 2, -h / 2, c, h); ctx.rect(-w / 2, -c / 2, w, c); fillStroke(ctx, layer, u); break;
      }
      case 'line': { const grow = easings.easeOut(clamp(t / .35)); ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w * grow, h); fillStroke(ctx, layer, u); break; }
      case 'arrow': {
        ctx.beginPath(); ctx.moveTo(-w / 2, -h * .18); ctx.lineTo(w * .15, -h * .18); ctx.lineTo(w * .15, -h / 2); ctx.lineTo(w / 2, 0);
        ctx.lineTo(w * .15, h / 2); ctx.lineTo(w * .15, h * .18); ctx.lineTo(-w / 2, h * .18); ctx.closePath(); fillStroke(ctx, layer, u); break;
      }
      case 'scribble-circle': case 'squiggle': case 'doodle-arrow': {
        const draw = easings.easeOut(clamp(t / Math.max(.1, layer.drawTime ?? .45)));
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(1, (layer.strokeWidth || .012) * u); ctx.strokeStyle = layer.stroke || layer.fill || '#ff2d3d';
        const pts = doodlePoints(layer.shape, w, h, layer.seed ?? 3);
        strokePartial(ctx, pts.main, draw);
        if (pts.head && draw >= 1) strokePartial(ctx, pts.head, clamp((t - (layer.drawTime ?? .45)) / .12));
        break;
      }
      case 'sparkle': {
        const pulse = .75 + .25 * Math.sin(t * 8), r = w / 2 * pulse;
        ctx.rotate(t * .8); ctx.beginPath();
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * .22 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        ctx.closePath(); fillStroke(ctx, layer, u); break;
      }
      case 'heart': {
        const beat = 1 + .08 * Math.max(0, Math.sin(t * 7)), s = w / 2 * beat;
        ctx.beginPath(); ctx.moveTo(0, s * .35);
        ctx.bezierCurveTo(-s * 1.1, -s * .35, -s * .45, -s * 1.05, 0, -s * .45);
        ctx.bezierCurveTo(s * .45, -s * 1.05, s * 1.1, -s * .35, 0, s * .35);
        ctx.closePath(); fillStroke(ctx, layer, u); break;
      }
      case 'speed-lines': {
        ctx.strokeStyle = layer.stroke || layer.fill || '#ffffff'; ctx.lineCap = 'round';
        let seed = (layer.seed ?? 5) * 7919;
        for (let i = 0; i < 18; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
          const y = ((seed >>> 8) % 1000 / 1000 - .5) * h, len = w * (.25 + ((seed >>> 4) % 100) / 200), x = ((t * 2.4 + i * .37) % 1.4 - .7) * w * 1.4;
          ctx.globalAlpha *= 1; ctx.lineWidth = Math.max(1, u * .004 * (1 + i % 3));
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len, y); ctx.stroke();
        }
        break;
      }
      case 'bang': {
        for (let i = 0; i < 2; i++) {
          const x = (i - .5) * w * .45, wobble = Math.sin(t * 9 + i) * .08;
          ctx.save(); ctx.translate(x, 0); ctx.rotate(-.15 + wobble);
          roundRect(ctx, -w * .09, -h / 2, w * .18, h * .66, w * .09); fillStroke(ctx, layer, u);
          ctx.beginPath(); ctx.arc(0, h * .38, w * .1, 0, Math.PI * 2); fillStroke(ctx, layer, u); ctx.restore();
        }
        break;
      }
    }
  },
  image(ctx, layer, t, env) {
    const source = env.source?.(layer.asset);
    const w = (layer.w ?? .35) * env.w;
    const sw = source?.naturalWidth || source?.videoWidth || source?.width || 4, sh = source?.naturalHeight || source?.videoHeight || source?.height || 3;
    const h = layer.h ? layer.h * env.w : w * sh / sw;
    framedMedia(ctx, layer, source, w, h, env, t);
  },
  video(ctx, layer, t, env) {
    const source = env.video?.(layer, t);
    const w = (layer.w ?? .5) * env.w, h = (layer.h ?? .5) * env.h;
    framedMedia(ctx, layer, source, w, h, env, t);
  },
  hud(ctx, layer, t, env) {
    const face = env.face;
    const size = (face?.height || env.unit * .22) * 1.25 * (layer.size || 1);
    const half = size / 2, arm = size * .22, u = env.unit;
    ctx.strokeStyle = layer.color || '#ffd84a'; ctx.fillStyle = layer.color || '#ffd84a';
    ctx.lineWidth = Math.max(1.5, u * .005); ctx.lineCap = 'square';
    if (layer.style === 'crosshair') {
      ctx.beginPath(); ctx.arc(0, 0, half * .7, 0, Math.PI * 2);
      for (const [a, b] of [[-half, -half * .3], [half * .3, half]]) { ctx.moveTo(a, 0); ctx.lineTo(b, 0); ctx.moveTo(0, a); ctx.lineTo(0, b); }
      ctx.stroke();
    } else if (layer.style === 'circle') {
      ctx.beginPath(); ctx.arc(0, 0, half * (1 + .04 * Math.sin(t * 6)), 0, Math.PI * 2); ctx.stroke();
    } else {
      if (layer.style === 'box-handles') { ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, u * .003); ctx.strokeRect(-half, -half, size, size); ctx.restore(); }
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        if (layer.style === 'box-handles') { ctx.save(); ctx.fillStyle = '#ff2d3d'; const k = u * .016; ctx.fillRect(sx * half - k / 2, sy * half - k / 2, k, k); ctx.restore(); continue; }
        ctx.beginPath(); ctx.moveTo(sx * half, sy * half - sy * arm); ctx.lineTo(sx * half, sy * half); ctx.lineTo(sx * half - sx * arm, sy * half); ctx.stroke();
      }
    }
    if (layer.readout) {
      const fs = Math.max(9, u * .022);
      ctx.font = fontString('jetbrains-mono', fs, 400); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      const confidence = face?.confidence ?? (face ? .92 : 0);
      const fx = face ? Math.round(face.x) : 0, fy = face ? Math.round(face.y) : 0;
      ctx.fillText(`${layer.label || 'FACE'} ${confidence.toFixed(3)}`, -half, half + fs * .5);
      ctx.fillText(`X ${String(fx).padStart(4, '0')}  Y ${String(fy).padStart(4, '0')}`, -half, half + fs * 1.7);
    }
  },
  list(ctx, layer, t, env) {
    const items = String(layer.items || '').split('|').map(item => item.trim()).filter(Boolean);
    if (!items.length) return;
    const columns = Math.max(1, Math.min(3, layer.columns || 1));
    const rows = Math.ceil(items.length / columns);
    const fs = (layer.size || .034) * env.unit;
    const colWidth = env.w * .8 / columns;
    const current = Math.min(items.length - 1, Math.floor(t / Math.max(.1, layer.step || 1)));
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    items.forEach((item, index) => {
      const col = Math.floor(index / rows), row = index % rows;
      const x = -env.w * .4 + col * colWidth, y = (row - (rows - 1) / 2) * fs * 1.45;
      const on = index === current;
      ctx.font = fontString(layer.font || 'inter', fs, on ? 800 : 500);
      ctx.fillStyle = on ? layer.highlightColor || '#ffd84a' : layer.color || '#ffffff';
      ctx.globalAlpha = on ? 1 : .82;
      ctx.fillText(`${String(index + 1).padStart(2, '0')}  ${item}`, x, y, colWidth * .92);
    });
    ctx.globalAlpha = 1;
  },
  card(ctx, layer, t, env) {
    const w = env.w * .78, h = env.unit * .3, u = env.unit;
    ctx.shadowColor = '#0007'; ctx.shadowBlur = u * .05; ctx.shadowOffsetY = u * .015;
    roundRect(ctx, -w / 2, -h / 2, w, h, u * .03); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.shadowColor = 'transparent';
    const avatar = env.source?.(layer.avatar), r = u * .045, ax = -w / 2 + u * .07, ay = -h / 2 + u * .07;
    ctx.save(); ctx.beginPath(); ctx.arc(ax, ay, r, 0, Math.PI * 2); ctx.clip();
    if (!avatar || !drawCover(ctx, avatar, ax - r, ay - r, r * 2, r * 2)) { const g = ctx.createLinearGradient?.(ax - r, ay - r, ax + r, ay + r); if (g) { g.addColorStop(0, layer.accent || '#ffd84a'); g.addColorStop(1, '#ff4f8b'); ctx.fillStyle = g; } ctx.fillRect(ax - r, ay - r, r * 2, r * 2); }
    ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#111111';
    ctx.font = fontString('inter', u * .03, 800); ctx.fillText(layer.displayName || '', ax + r * 1.5, ay - u * .012);
    ctx.font = fontString('inter', u * .024, 500); ctx.fillStyle = '#6b6b75'; ctx.fillText(layer.handle || '', ax + r * 1.5, ay + u * .022);
    const reveal = Math.ceil(Array.from(layer.comment || '').length * clamp((t - .35) / .9));
    ctx.font = fontString('inter', u * .03, 600); ctx.fillStyle = '#111111';
    ctx.fillText(Array.from(layer.comment || '').slice(0, reveal).join(''), -w / 2 + u * .05, h * .18, w - u * .1);
    roundRect(ctx, w / 2 - u * .2, -h / 2 + u * .04, u * .16, u * .055, u * .02); ctx.fillStyle = layer.accent || '#ffd84a'; ctx.fill();
    ctx.fillStyle = '#111111'; ctx.font = fontString('inter', u * .024, 800); ctx.textAlign = 'center'; ctx.fillText('Follow', w / 2 - u * .12, -h / 2 + u * .068);
  },
  outro(ctx, layer, t, env) {
    // Painted in canvas coordinates (no transform) because it covers the frame.
  },
  fx(ctx, layer, t, env) {},
};

function framedMedia(ctx, layer, source, w, h, env, t) {
  const u = env.unit, frame = layer.frame || 'none';
  let x = -w / 2, y = -h / 2, iw = w, ih = h, r = (layer.radius ?? .04) * u;
  ctx.save();
  if (layer.shadow > 0 || frame !== 'none') { ctx.shadowColor = '#000a'; ctx.shadowBlur = u * .06 * (layer.shadow ?? .6); ctx.shadowOffsetY = u * .02 * (layer.shadow ?? .6); }
  if (frame === 'phone') {
    const bezel = u * .018; roundRect(ctx, x - bezel, y - bezel, w + bezel * 2, h + bezel * 2, r + bezel); ctx.fillStyle = '#0d0e12'; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.lineWidth = u * .004; ctx.strokeStyle = '#d7daf1'; ctx.stroke();
  } else if (frame === 'card') {
    const pad = u * .012; roundRect(ctx, x - pad, y - pad, w + pad * 2, h + pad * 2, r + pad); ctx.fillStyle = '#ffffff'; ctx.fill();
  } else if (frame === 'browser') {
    const bar = u * .045; roundRect(ctx, x, y - bar, w, h + bar, r); ctx.fillStyle = '#1d1f27'; ctx.fill(); ctx.shadowColor = 'transparent';
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.beginPath(); ctx.arc(x + u * .03 + i * u * .028, y - bar / 2, u * .009, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); });
    r = 0;
  } else if (frame === 'polaroid') {
    const pad = u * .02; ctx.fillStyle = '#fbfaf6'; ctx.fillRect(x - pad, y - pad, w + pad * 2, h + pad * 4.2); r = 0;
  }
  ctx.restore();
  ctx.save();
  roundRect(ctx, x, y, iw, ih, r); ctx.clip();
  if (layer.greyscale && 'filter' in ctx) ctx.filter = 'grayscale(1)';
  if (!source || !drawCover(ctx, source, x, y, iw, ih, layer.fit === 'contain')) { ctx.fillStyle = '#262833'; ctx.fillRect(x, y, iw, ih); }
  ctx.restore();
  if (layer.border > 0) { roundRect(ctx, x, y, iw, ih, r); ctx.lineWidth = layer.border * u; ctx.strokeStyle = layer.borderColor || '#ffffff'; ctx.stroke(); }
  if (frame === 'phone') { roundRect(ctx, -w * .12, y + u * .012, w * .24, u * .022, u * .011); ctx.fillStyle = '#06070a'; ctx.fill(); }
}

let grainCanvas;
function paintFx(ctx, layer, t, env, alpha) {
  const {w, h} = env, amount = clamp(layer.amount ?? .6, 0, 1) * alpha;
  ctx.save();
  switch (layer.fx) {
    case 'dim': ctx.fillStyle = layer.color || '#000000'; ctx.globalAlpha = amount; ctx.fillRect(0, 0, w, h); break;
    case 'flash': ctx.fillStyle = layer.color || '#ffffff'; ctx.globalAlpha = amount * (1 - easings.easeOut(clamp(t / Math.max(.05, layer.length)))); ctx.fillRect(0, 0, w, h); break;
    case 'tint': ctx.globalCompositeOperation = 'color'; ctx.fillStyle = layer.color || '#ff8a3d'; ctx.globalAlpha = amount; ctx.fillRect(0, 0, w, h); break;
    case 'vignette': {
      const g = ctx.createRadialGradient?.(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.hypot(w, h) * .6);
      if (g) { g.addColorStop(0, '#00000000'); g.addColorStop(1, layer.color || '#000000'); ctx.fillStyle = g; }
      ctx.globalAlpha = amount; ctx.fillRect(0, 0, w, h); break;
    }
    case 'letterbox': { const bar = h * .12 * amount; ctx.fillStyle = layer.color || '#000000'; ctx.fillRect(0, 0, w, bar); ctx.fillRect(0, h - bar, w, bar); break; }
    case 'scanlines': { ctx.fillStyle = '#000000'; ctx.globalAlpha = amount * .35; for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2); break; }
    case 'light-leak': {
      ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = amount;
      const x = w * (.2 + .6 * (.5 + .5 * Math.sin(t * .9)));
      const g = ctx.createRadialGradient?.(x, h * .3, 0, x, h * .3, Math.max(w, h) * .7);
      if (g) { g.addColorStop(0, layer.color && layer.color !== '#000000' ? layer.color : '#ff7a3d'); g.addColorStop(.4, '#ff2d5544'); g.addColorStop(1, '#00000000'); ctx.fillStyle = g; }
      ctx.fillRect(0, 0, w, h); break;
    }
    case 'grain': {
      const size = 160;
      grainCanvas ||= env.createCanvas?.(size, size);
      if (!grainCanvas) break;
      const g = grainCanvas.getContext('2d', {willReadFrequently:true});
      const image = g.createImageData?.(size, size);
      if (image) {
        let seed = Math.floor(t * 24) * 7919 + 17;
        for (let i = 0; i < image.data.length; i += 4) { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; const v = 128 + (seed >> 24); image.data[i] = image.data[i + 1] = image.data[i + 2] = v; image.data[i + 3] = 255; }
        g.putImageData(image, 0, 0);
      }
      ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = amount * .5;
      const pattern = ctx.createPattern?.(grainCanvas, 'repeat'); if (pattern) { ctx.fillStyle = pattern; ctx.fillRect(0, 0, w, h); }
      break;
    }
    case 'solid': ctx.fillStyle = layer.color || '#ffd84a'; ctx.globalAlpha = amount; ctx.fillRect(0, 0, w, h); break;
    case 'glow-sweep': {
      const span = Math.max(.2, layer.length || 1), p = clamp(t / Math.min(span, layer.sweepTime ?? 1.1));
      const x = -w * .4 + p * w * 1.8, band = w * .22;
      const g = ctx.createLinearGradient?.(x - band, 0, x + band, h * .25);
      if (g) { g.addColorStop(0, '#ffffff00'); g.addColorStop(.5, layer.color && layer.color !== '#000000' ? layer.color : '#ffffff'); g.addColorStop(1, '#ffffff00'); ctx.fillStyle = g; }
      ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = amount * .85; ctx.fillRect(0, 0, w, h); break;
    }
    case 'halftone': {
      const step = Math.max(4, env.unit * (layer.dotSize ?? .018));
      ctx.fillStyle = layer.color || '#000000'; ctx.globalAlpha = amount * .55;
      for (let y = 0, row = 0; y < h + step; y += step, row++) for (let x = row % 2 ? step / 2 : 0; x < w + step; x += step) {
        const r = step * .48 * (.25 + .75 * (y / h));
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'rgb-split': {
      const shift = Math.round(env.unit * .012 * amount * (1 + Math.sin(t * 23)));
      const copy = env.snapshot?.();
      if (!copy || !shift) break;
      ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .55;
      ctx.drawImage(copy, shift, 0, w, h); ctx.drawImage(copy, -shift, 0, w, h);
      break;
    }
  }
  ctx.restore();
}

function paintOutro(ctx, layer, t, env, alpha) {
  const {w, h, unit} = env;
  ctx.save();
  const dimIn = clamp(t / .3);
  ctx.globalAlpha = clamp(layer.dim ?? .7) * dimIn * alpha;
  ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, w, h);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = alpha * clamp((t - .15) / .3);
  const size = unit * .16, cx = w / 2, cy = h * .46;
  const logo = env.source?.(layer.logo);
  // Gradient sweeps across the glyph between 0.4 s and 2.2 s, then returns to white.
  const sweep = clamp((t - .4) / 1.8);
  const colored = sweep > 0 && sweep < 1 ? Math.sin(sweep * Math.PI) : 0;
  if (logo && (logo.naturalWidth || logo.width)) {
    drawCover(ctx, logo, cx - size / 2, cy - size / 2, size, size, true);
  } else {
    const colors = layer.colors?.length ? layer.colors : ['#feda75', '#d62976', '#4f5bd5'];
    const g = ctx.createLinearGradient?.(cx - size / 2, cy + size / 2, cx + size / 2, cy - size / 2);
    if (g) colors.forEach((c, i) => g.addColorStop(i / Math.max(1, colors.length - 1), c));
    // Generic play-badge glyph (no platform logo): circle outline with a play triangle.
    ctx.lineWidth = size * .08;
    for (const pass of ['white', 'color']) {
      ctx.save();
      ctx.globalAlpha *= pass === 'white' ? 1 - colored : colored;
      if (ctx.globalAlpha <= .001) { ctx.restore(); continue; }
      ctx.strokeStyle = pass === 'white' ? '#ffffff' : g || '#ffffff'; ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath(); ctx.arc(cx, cy, size * .46, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - size * .13, cy - size * .19); ctx.lineTo(cx + size * .2, cy); ctx.lineTo(cx - size * .13, cy + size * .19); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = fontString('inter', unit * .05, 800);
  ctx.fillText(layer.handle || '', cx, cy + size * .85, w * .9);
  if (layer.cta) { ctx.font = fontString('inter', unit * .032, 600); ctx.globalAlpha *= .85; ctx.fillText(layer.cta, cx, cy + size * 1.3, w * .9); }
  ctx.restore();
}

// Paints one layer. env: {w, h, unit, face?, source(id), video(layer,t), createCanvas(w,h), snapshot()}
export function paintLayer(ctx, layer, position, env) {
  const t = position - layer.start;
  if (t < 0 || t >= layer.length) return false;
  const props = animateProperties({x:layer.x, y:layer.y, scale:layer.scale, rotation:layer.rotation, opacity:layer.opacity, blur:layer.blur}, layer.tracks, t);
  const motion = envelope(layer, t);
  const alpha = clamp(props.opacity ?? 1) * motion.alpha;
  if (alpha <= .001) return true;
  if (layer.type === 'outro') { paintOutro(ctx, layer, t, env, alpha); return true; }
  if (layer.type === 'fx') { paintFx(ctx, layer, t, env, alpha); return true; }
  let x = (props.x ?? .5) * env.w, y = (props.y ?? .5) * env.h;
  if (layer.attach === 'face' && env.face) { x = env.face.x + ((props.x ?? .5) - .5) * env.w; y = env.face.y + ((props.y ?? .5) - .5) * env.h; }
  if (layer.type === 'hud' && !env.face && layer.attach === 'face') return true;
  ctx.save();
  ctx.translate(x + motion.dx * env.w, y + motion.dy * env.h);
  ctx.rotate(((props.rotation || 0) * Math.PI / 180) + motion.rotate);
  const scale = (props.scale ?? 1) * motion.scale;
  ctx.scale(scale, scale);
  ctx.globalAlpha *= alpha;
  if (layer.blend && layer.blend !== 'source-over') ctx.globalCompositeOperation = layer.blend;
  const blur = (props.blur || 0) + motion.blur;
  if (blur > .3 && 'filter' in ctx) ctx.filter = `blur(${(blur * env.unit / 1080).toFixed(2)}px)`;
  if (motion.wipe < 1) { ctx.beginPath(); ctx.rect(-env.w, -env.h, env.w * 2 * motion.wipe, env.h * 2); ctx.clip(); }
  if (layer.mask?.shape && layer.mask.shape !== 'none' && layer.mask.shape !== 'text') {
    maskPath(ctx, layer.mask, ((layer.mask.x ?? .5) - .5) * env.w, ((layer.mask.y ?? .5) - .5) * env.h, (layer.mask.w ?? .5) * env.w, (layer.mask.h ?? .5) * env.w, env.unit);
    ctx.clip();
  }
  painters[layer.type]?.(ctx, layer, t, env);
  ctx.restore();
  return true;
}

export function paintBand(ctx, layers, band, position, env) {
  let painted = 0;
  const splitY = depthSplitY(env.face, env.h);
  for (const layer of layers) {
    const z = layer.z || 'front';
    if (z === 'split' && (band === 'behind' || band === 'front')) {
      // Upper part behind the person (behind the head), lower part in front (in front of the body).
      ctx.save(); ctx.beginPath();
      if (band === 'behind') ctx.rect(0, 0, env.w, splitY); else ctx.rect(0, splitY, env.w, env.h - splitY);
      ctx.clip();
      if (paintLayer(ctx, layer, position, env)) painted++;
      ctx.restore();
      continue;
    }
    if (z === band && paintLayer(ctx, layer, position, env)) painted++;
  }
  return painted;
}

// Layouts present the finished edit inside a designed frame, e.g. before/after cards.
export const layoutKinds = [['none','Full frame'],['before-after','Before / after cards'],['split','Raw vs edited, side by side'],['phone-center','Edit inside a phone'],['card-stack','Card on gradient']];
export const defaultLayout = Object.freeze({type:'none', background:'#f4f4f6', background2:'#c9c9cb', rawLabel:'NO EDIT', editLabel:'FINAL', editTabColor:'#111111', rawTabColor:'#111111',
  title:'', subtitle:'', cta:'', ctaSmall:'', watermark:'', textColor:'#151515', titleFont:'inter', ctaFont:'anton', grain:0, tilt:-8});

function tab(ctx, x, y, text, color, unit, textColor = '#ffffff') {
  if (!text) return;
  ctx.save();
  ctx.font = fontString('inter', unit * .026, 800, 'italic');
  const w = (ctx.measureText?.(text)?.width ?? text.length * unit * .016) + unit * .04, h = unit * .045;
  roundRect(ctx, x, y - h, w, h, unit * .008); ctx.fillStyle = color; ctx.fill();
  ctx.fillStyle = textColor; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + unit * .02, y - h / 2);
  ctx.restore();
}
function card(ctx, source, cx, cy, w, h, angle, radius, {grey = false, label, tabColor, tabText = '#ffffff', unit, watermark}) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle * Math.PI / 180);
  ctx.save(); ctx.shadowColor = '#00000059'; ctx.shadowBlur = unit * .07; ctx.shadowOffsetY = unit * .02;
  roundRect(ctx, -w / 2, -h / 2, w, h, radius); ctx.fillStyle = '#111'; ctx.fill(); ctx.restore();
  ctx.save(); roundRect(ctx, -w / 2, -h / 2, w, h, radius); ctx.clip();
  if (grey && 'filter' in ctx) ctx.filter = 'grayscale(1) contrast(1.05)';
  if (source) drawCover(ctx, source, -w / 2, -h / 2, w, h);
  ctx.restore();
  if (watermark) { ctx.save(); ctx.globalAlpha = .5; ctx.fillStyle = '#ffffff'; ctx.font = fontString('inter', unit * .03, 800, 'italic'); ctx.textAlign = 'center'; ctx.fillText(watermark, 0, h / 2 - unit * .04); ctx.restore(); }
  tab(ctx, -w / 2 + unit * .015, -h / 2 + unit * .002, label, tabColor, unit, tabText);
  ctx.restore();
}

// edited: canvas holding the finished frame; raw: the clip's untouched source (video or image), or null.
export function paintLayout(ctx, layout, edited, raw, position, env) {
  const l = {...defaultLayout, ...layout};
  if (!l.type || l.type === 'none') return false;
  const {w, h} = env, unit = Math.min(w, h);
  const intro = easings.easeOut(clamp(position / .5));
  const g = ctx.createRadialGradient?.(w * .15, h * .1, 0, w * .5, h * .55, Math.hypot(w, h) * .75);
  if (g) { g.addColorStop(0, l.background); g.addColorStop(1, l.background2); ctx.fillStyle = g; } else ctx.fillStyle = l.background;
  ctx.fillRect(0, 0, w, h);
  const portrait = h >= w;
  const tabText = color => /^#(?:f|e|d)/i.test(color) ? '#111111' : '#ffffff';
  ctx.save();
  if (intro < 1 && 'filter' in ctx) ctx.filter = `blur(${((1 - intro) * 12).toFixed(1)}px)`;
  if (l.type === 'before-after') {
    const ch = h * (portrait ? .62 : .72), cw = ch * (edited.width / edited.height);
    card(ctx, raw || edited, w * (portrait ? .4 : .42), h * .44, cw * .85, ch * .85, l.tilt, unit * .02, {grey:true, label:l.rawLabel, tabColor:l.rawTabColor, tabText:tabText(l.rawTabColor), unit});
    card(ctx, edited, w * (portrait ? .58 : .56), h * .45, cw, ch, 0, unit * .02, {label:l.editLabel, tabColor:l.editTabColor, tabText:tabText(l.editTabColor), unit, watermark:l.watermark});
  } else if (l.type === 'split') {
    const gap = unit * .03, top = l.title ? h * .26 : h * .1;
    const cw = (w - gap * 3) / 2, ch = Math.min(h - top - h * .08, cw * edited.height / edited.width);
    card(ctx, raw || edited, gap + cw / 2, top + ch / 2, cw, ch, 0, unit * .012, {label:l.rawLabel, tabColor:l.rawTabColor, tabText:tabText(l.rawTabColor), unit});
    card(ctx, edited, gap * 2 + cw * 1.5, top + ch / 2, cw, ch, 0, unit * .012, {label:l.editLabel, tabColor:l.editTabColor, tabText:tabText(l.editTabColor), unit, watermark:l.watermark});
  } else if (l.type === 'phone-center') {
    const ph = h * .8, pw = ph * (edited.width / edited.height) * .98;
    ctx.translate(w / 2, h * .47);
    framedMedia(ctx, {frame:'phone', radius:.05, shadow:.8}, edited, Math.min(pw, w * .8), ph, {unit}, position);
  } else if (l.type === 'card-stack') {
    const ch = h * .78, cw = ch * edited.width / edited.height;
    card(ctx, edited, w / 2, h * .47, Math.min(cw, w * .86), ch, 0, unit * .03, {label:l.editLabel, tabColor:l.editTabColor, tabText:tabText(l.editTabColor), unit, watermark:l.watermark});
  }
  ctx.restore();
  ctx.save();
  ctx.fillStyle = l.textColor; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (l.title) { ctx.font = fontString(l.titleFont, unit * .05, 400); ctx.fillText(l.title, w / 2, h * .1, w * .9); }
  if (l.subtitle) { ctx.font = fontString(l.titleFont, unit * .06, 900); ctx.fillText(l.subtitle, w / 2, h * .16, w * .9); }
  if (l.ctaSmall) { ctx.font = fontString(l.ctaFont, unit * .03, 400); ctx.globalAlpha = .8; ctx.fillText(l.ctaSmall.toUpperCase(), w / 2, h * .85, w * .9); ctx.globalAlpha = 1; }
  if (l.cta) { ctx.font = fontString(l.ctaFont, unit * .075, 400); ctx.fillText(l.cta.toUpperCase(), w / 2, h * .91, w * .92); }
  ctx.restore();
  return true;
}
