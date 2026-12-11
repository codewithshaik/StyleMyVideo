// Kinetic text engine: rich per-word styling, per-word animation, decorations and text on a path.
// Used by graphic text layers and by captions with a subtitle style.
import {fontString} from './fonts.js';
import {easings, popScale} from './keyframes.js';

const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
const emphasisPattern = /^(?:\d[\d.,:%x/]*|never|always|only|first|best|worst|secret|truth|stop|start|why|how|now|every|nothing|everything|one|free|new|fast|insane|crazy|real|perfect|mistake|wrong|right|money|viral|hook|secret)$/i;

export const wordAnimations = [
  ['none','None'],['pop','Pop with overshoot'],['blur','Blur in'],['rise','Rise'],['drop','Drop'],['slide','Slide in'],
  ['scale','Scale up'],['fade','Fade'],['typewriter','Typewriter'],['wave','Wave'],['flip','Flip'],['glitch','Glitch'],
];
export const revealModes = [['build','Build word by word'],['all','Whole line'],['single','One word at a time'],['highlight','Highlight active word']];
export const decorations = [
  ['none','None'],['pill','Pill behind active word'],['pill-emphasis','Pill behind keywords'],['underline','Underline keywords'],
  ['box','Box around caption'],['dashed-box','Dashed box (safe zone)'],['glow-sweep','Glow sweep'],['highlight','Marker highlight'],['bar','Bar behind line'],
];
export const textPaths = [['none','Straight'],['arc','Arc'],['arc-down','Arc down'],['wave','Wave'],['circle','Circle']];

export const defaultTextStyle = Object.freeze({
  font:'inter', weight:900, italic:false, size:.075, color:'#ffffff', uppercase:false, letterSpacing:0, lineHeight:1.12,
  stroke:'#000000', strokeWidth:0, shadow:'#000000aa', shadowBlur:.18, align:'center', maxWidth:.86,
  accentColor:'#ffd84a', accentFont:'', accentWeight:0, accentItalic:false, accentScale:1, autoEmphasis:true,
  animation:'pop', reveal:'build', wordDuration:.22, stagger:.08, decoration:'none', decorationColor:'#ffd84a',
  background:'', backgroundPadding:.35, path:'none', bend:.35, cursor:false, groupSize:6,
});

// Subtitle and title style presets. Users can start from one and change every field.
export const textPresets = [
  {id:'bold-pop', name:'Bold pop · yellow keyword', style:{font:'inter',weight:900,size:.074,animation:'pop',accentColor:'#ffd84a',strokeWidth:.06,stroke:'#0b0b0f',shadowBlur:.12}},
  {id:'blur-serif', name:'Blur-in grotesk + italic serif', style:{font:'inter',weight:800,size:.068,animation:'blur',accentFont:'instrument-serif',accentItalic:true,accentWeight:400,accentScale:1.18,accentColor:'#ffffff'}},
  {id:'karaoke-pill', name:'Karaoke pill', style:{font:'inter',weight:800,size:.062,reveal:'highlight',animation:'none',decoration:'pill',decorationColor:'#7b5cff',accentColor:'#ffffff',autoEmphasis:false}},
  {id:'typewriter', name:'Typewriter mono + cursor', style:{font:'jetbrains-mono',weight:700,size:.052,animation:'typewriter',cursor:true,accentColor:'#ffd84a',shadowBlur:.1}},
  {id:'condensed-red', name:'Condensed caps · red', style:{font:'anton',weight:400,size:.095,uppercase:true,animation:'slide',accentColor:'#ff2d3d',letterSpacing:.01,lineHeight:1}},
  {id:'curved-italic', name:'Curved italic serif', style:{font:'instrument-serif',weight:400,italic:true,size:.08,path:'arc',bend:.5,animation:'rise',accentColor:'#ffe6b0',shadowBlur:.2}},
  {id:'safe-box', name:'Dashed safe-zone box', style:{font:'inter',weight:600,size:.05,decoration:'dashed-box',decorationColor:'#ffffff',animation:'fade',accentItalic:true,accentFont:'instrument-serif',accentWeight:400}},
  {id:'brush-accent', name:'Brush script accent', style:{font:'inter',weight:800,size:.07,accentFont:'caveat-brush',accentWeight:400,accentColor:'#ff8a1f',accentScale:1.35,animation:'pop'}},
  {id:'neon', name:'Neon glow', style:{font:'space-grotesk',weight:700,size:.07,color:'#e9fbff',shadow:'#33d6ff',shadowBlur:.5,accentColor:'#9dff6b',animation:'scale'}},
  {id:'lower-third', name:'Minimal lower third', style:{font:'inter',weight:600,size:.042,animation:'fade',reveal:'all',background:'#000000b3',backgroundPadding:.45,shadowBlur:0,autoEmphasis:false}},
  {id:'one-word', name:'One giant word at a time', style:{font:'archivo-black',weight:400,size:.15,uppercase:true,reveal:'single',animation:'pop',accentColor:'#ffd84a'}},
  {id:'outline', name:'Outline stroke caps', style:{font:'bebas-neue',weight:400,size:.12,uppercase:true,color:'#ffffff00',stroke:'#ffffff',strokeWidth:.035,accentColor:'#ff2d3d',animation:'drop',shadowBlur:0}},
  {id:'marker', name:'Marker highlight', style:{font:'inter',weight:800,size:.064,decoration:'highlight',decorationColor:'#ffe14acc',color:'#111111',accentColor:'#111111',shadowBlur:0,animation:'rise'}},
  {id:'wave', name:'Wave serif', style:{font:'playfair-display',weight:700,italic:true,size:.07,path:'wave',bend:.4,animation:'wave',accentColor:'#ffd1a1'}},
  {id:'glitch', name:'Glitch caps', style:{font:'oswald',weight:700,size:.08,uppercase:true,animation:'glitch',accentColor:'#28f0ff',shadowBlur:0}},
];
export function presetStyle(id) {
  const preset = textPresets.find(item => item.id === id) || textPresets[0];
  return {...defaultTextStyle, ...preset.style};
}

export function splitWords(text, length = 2, stagger) {
  const parts = String(text || '').split(/\s+/).filter(Boolean);
  const step = stagger ?? (parts.length ? Math.min(.35, length / Math.max(1, parts.length)) : 0);
  return parts.map((value, index) => ({text:value, start:index * step}));
}

export function isEmphasis(word, style) {
  if (word.emphasis !== undefined) return Boolean(word.emphasis);
  return style.autoEmphasis !== false && emphasisPattern.test(String(word.text).replace(/[^\p{L}\p{N}.,:%x/]/gu, ''));
}

// Per-word animation state at local word time t (seconds since that word started).
export function wordState(animation, t, duration = .22, index = 0) {
  const d = Math.max(.02, duration), p = clamp(t / d), out = easings.easeOut(p), n = 1 - out;
  switch (animation) {
    case 'pop': return {alpha:clamp(t / (d * .35)), scale:popScale(t, {duration:d})};
    case 'blur': return {alpha:out, blur:20 * n, scale:1 + .06 * n};
    case 'rise': return {alpha:out, dy:.55 * n};
    case 'drop': return {alpha:clamp(p * 2), dy:-.7 * (1 - easings.bounce(p))};
    case 'slide': return {alpha:out, dx:.9 * n};
    case 'scale': return {alpha:out, scale:.35 + .65 * easings.backOut(p)};
    case 'fade': return {alpha:out};
    case 'typewriter': return {alpha:1, chars:p};
    case 'wave': return {alpha:out, dy:.18 * Math.sin(t * 6 + index * .9) * (1 - .4 * out) - .4 * n};
    case 'flip': return {alpha:out, scaleY:Math.max(.02, out), rotate:.3 * n};
    case 'glitch': {
      const jitter = p < 1 ? Math.sin(t * 91 + index * 7) * .18 * n : 0;
      return {alpha:p < 1 ? (Math.sin(t * 60) > -.4 ? 1 : .35) : 1, dx:jitter, split:n};
    }
    default: return {alpha:1};
  }
}

function metrics(ctx, text, size) {
  const measured = ctx.measureText?.(text);
  return Number.isFinite(measured?.width) ? measured.width : String(text).length * size * .55;
}

function wordFont(style, word, unit, emphasis) {
  const scale = (word.scale || 1) * (emphasis ? style.accentScale || 1 : 1);
  const size = style.size * unit * scale;
  const font = word.font || (emphasis && style.accentFont) || style.font;
  const weight = word.weight || (emphasis && style.accentWeight) || style.weight;
  const italic = word.italic ?? (emphasis && style.accentItalic ? true : style.italic);
  return {size, css:fontString(font, size, weight, italic ? 'italic' : 'normal')};
}

// Lays words into centred lines. Returns per-word boxes relative to the block centre.
export function layoutWords(ctx, words, style, unit, width) {
  const max = (style.maxWidth || .86) * width;
  const boxes = words.map(word => {
    const emphasis = isEmphasis(word, style);
    const label = style.uppercase ? String(word.text).toUpperCase() : String(word.text);
    const {size, css} = wordFont(style, word, unit, emphasis);
    ctx.font = css;
    const spacing = (style.letterSpacing || 0) * size * label.length;
    return {word, label, emphasis, size, css, width:metrics(ctx, label, size) + spacing, space:size * .28};
  });
  const lines = [];
  let line = [], used = 0;
  for (const box of boxes) {
    const extra = line.length ? box.space : 0;
    if (line.length && used + extra + box.width > max) { lines.push(line); line = []; used = 0; }
    used += (line.length ? box.space : 0) + box.width;
    line.push(box);
  }
  if (line.length) lines.push(line);
  const heights = lines.map(row => Math.max(...row.map(box => box.size)) * (style.lineHeight || 1.12));
  const total = heights.reduce((a, b) => a + b, 0);
  let y = -total / 2;
  lines.forEach((row, index) => {
    const rowWidth = row.reduce((sum, box, i) => sum + box.width + (i ? box.space : 0), 0);
    let x = style.align === 'left' ? -max / 2 : style.align === 'right' ? max / 2 - rowWidth : -rowWidth / 2;
    const mid = y + heights[index] / 2;
    for (const box of row) { box.x = x + box.width / 2; box.y = mid; box.line = index; x += box.width + box.space; }
    y += heights[index];
  });
  const blockWidth = Math.max(0, ...lines.map(row => row.reduce((sum, box, i) => sum + box.width + (i ? box.space : 0), 0)));
  return {boxes, lines, width:blockWidth, height:total};
}

// Moves laid-out words onto a path. Returns {x, y, angle} per box.
export function pathPlacement(boxes, style, layoutWidth, unit) {
  const path = style.path || 'none';
  if (path === 'none' || !boxes.length) return boxes.map(box => ({x:box.x, y:box.y, angle:0}));
  const total = boxes.reduce((sum, box, i) => sum + box.width + (i ? box.space : 0), 0);
  let cursor = -total / 2;
  const bend = clamp(style.bend ?? .35, 0, 1.5);
  return boxes.map((box, i) => {
    if (i) cursor += box.space;
    const along = cursor + box.width / 2;
    cursor += box.width;
    if (path === 'wave') {
      const k = Math.PI * 2 / Math.max(unit * .6, total * .5);
      const amp = unit * .06 * bend;
      return {x:along, y:Math.sin(along * k) * amp, angle:Math.atan(Math.cos(along * k) * amp * k)};
    }
    if (path === 'circle') {
      const radius = Math.max(unit * .18, total / (Math.PI * 2));
      const a = along / radius - Math.PI / 2;
      return {x:Math.cos(a) * radius, y:Math.sin(a) * radius, angle:a + Math.PI / 2};
    }
    const sign = path === 'arc-down' ? -1 : 1;
    const radius = Math.max(total * .6, unit * .4) / Math.max(.05, bend);
    const a = along / radius;
    return {x:Math.sin(a) * radius, y:sign * (radius - Math.cos(a) * radius), angle:sign * a};
  });
}

function wordVisible(mode, index, active, started) {
  if (mode === 'single') return index === active;
  if (mode === 'all' || mode === 'highlight') return true;
  return started;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  else ctx.rect(x, y, w, h);
}

// Paints a block of words centred at the current origin. time = seconds since the block started.
// words: [{text, start, end?, emphasis?, color?, font?, weight?, italic?, scale?}] with start relative to the block.
export function paintWords(ctx, words, style, time, {unit, width, opacityScale = 1} = {}) {
  const s = {...defaultTextStyle, ...style};
  if (!words?.length) return {width:0, height:0};
  // Group long captions so only the current phrase shows.
  let list = words;
  const group = Math.max(1, Math.round(s.groupSize || 0));
  const activeIndex = Math.max(0, words.findLastIndex(word => (word.start || 0) <= time));
  if (group && words.length > group && s.reveal !== 'all') {
    const first = Math.floor(activeIndex / group) * group;
    list = words.slice(first, first + group);
  }
  const layout = layoutWords(ctx, list, s, unit, width);
  const places = pathPlacement(layout.boxes, s, layout.width, unit);
  const active = list.findLastIndex(word => (word.start || 0) <= time);
  const padding = s.backgroundPadding * s.size * unit;

  // Block-level decorations behind the words.
  const blockAlpha = clamp(time / .2);
  if (s.background) {
    ctx.save(); ctx.globalAlpha *= blockAlpha * opacityScale; ctx.fillStyle = s.background;
    roundRect(ctx, -layout.width / 2 - padding, -layout.height / 2 - padding * .6, layout.width + padding * 2, layout.height + padding * 1.2, padding);
    ctx.fill(); ctx.restore();
  }
  if (s.decoration === 'glow-sweep') {
    const sweep = (time * .9) % 1.6 - .3;
    ctx.save(); ctx.globalAlpha *= .75 * opacityScale; ctx.globalCompositeOperation = 'screen';
    const gx = -layout.width / 2 + sweep * layout.width;
    const glow = ctx.createRadialGradient?.(gx, 0, 0, gx, 0, layout.width * .35);
    if (glow) { glow.addColorStop(0, s.decorationColor); glow.addColorStop(1, '#00000000'); ctx.fillStyle = glow; }
    ctx.fillRect(-layout.width, -layout.height, layout.width * 2, layout.height * 2); ctx.restore();
  }
  if (s.decoration === 'box' || s.decoration === 'dashed-box') {
    const w = layout.width + padding * 2, h = layout.height + padding * 1.4;
    const draw = clamp(time / .45);
    ctx.save(); ctx.globalAlpha *= opacityScale; ctx.strokeStyle = s.decorationColor; ctx.lineWidth = Math.max(1, unit * .004);
    if (s.decoration === 'dashed-box') ctx.setLineDash?.([unit * .014, unit * .01]);
    const perimeter = 2 * (w + h);
    ctx.lineDashOffset = 0;
    ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h);
    if (draw < 1 && s.decoration === 'box') { ctx.setLineDash?.([perimeter * draw, perimeter]); }
    ctx.globalAlpha *= s.decoration === 'dashed-box' ? draw : 1;
    ctx.stroke(); ctx.restore();
  }
  if (s.decoration === 'bar') {
    for (const row of layout.lines) {
      const first = row[0], last = row.at(-1);
      const x0 = first.x - first.width / 2 - padding, x1 = last.x + last.width / 2 + padding;
      const grow = easings.easeOut(clamp(time / .3));
      ctx.save(); ctx.globalAlpha *= opacityScale; ctx.fillStyle = s.decorationColor;
      ctx.fillRect(x0, first.y - first.size * .55, (x1 - x0) * grow, first.size * 1.1); ctx.restore();
    }
  }

  layout.boxes.forEach((box, index) => {
    const word = box.word;
    const start = word.start || 0;
    const started = start <= time;
    if (!wordVisible(s.reveal, index, active, started)) return;
    const local = time - start;
    const state = s.reveal === 'highlight' || s.reveal === 'all' ? (s.reveal === 'all' ? wordState(s.animation, time, s.wordDuration, index) : {alpha:1}) : wordState(s.animation, local, s.wordDuration, index);
    const place = places[index];
    const size = box.size;
    const isActive = index === active;
    let label = box.label;
    if (state.chars !== undefined) label = Array.from(label).slice(0, Math.ceil(Array.from(label).length * state.chars)).join('');
    ctx.save();
    ctx.translate(place.x + (state.dx || 0) * size, place.y + (state.dy || 0) * size);
    if (place.angle) ctx.rotate(place.angle);
    if (state.rotate) ctx.rotate(state.rotate);
    const scale = state.scale ?? 1;
    ctx.scale(scale, scale * (state.scaleY ?? 1));
    ctx.globalAlpha *= clamp(state.alpha ?? 1) * opacityScale;
    if (state.blur > .3 && 'filter' in ctx) ctx.filter = `blur(${(state.blur * unit / 1080).toFixed(2)}px)`;
    ctx.font = box.css;
    const typing = state.chars !== undefined;
    ctx.textAlign = typing ? 'left' : 'center'; ctx.textBaseline = 'middle';
    const textX = typing ? -box.width / 2 : 0;
    const pill = (s.decoration === 'pill' && isActive) || (s.decoration === 'pill-emphasis' && box.emphasis);
    if (pill || (s.decoration === 'highlight' && (box.emphasis || isActive))) {
      ctx.save(); ctx.fillStyle = s.decorationColor;
      if (s.decoration === 'highlight') { const grow = easings.easeOut(clamp(local / .25)); ctx.fillRect(-box.width / 2 - size * .08, -size * .05, (box.width + size * .16) * grow, size * .5); }
      else { roundRect(ctx, -box.width / 2 - size * .22, -size * .62, box.width + size * .44, size * 1.24, size * .3); ctx.fill(); }
      ctx.restore();
    }
    if (s.decoration === 'underline' && box.emphasis) {
      ctx.save(); ctx.fillStyle = s.decorationColor;
      ctx.fillRect(-box.width / 2, size * .48, box.width * easings.easeOut(clamp(local / .3)), size * .09); ctx.restore();
    }
    const color = word.color || (box.emphasis || (s.reveal === 'highlight' && isActive && s.decoration !== 'pill') ? s.accentColor : s.color);
    if (s.shadowBlur > 0) { ctx.shadowColor = s.shadow; ctx.shadowBlur = s.shadowBlur * size; }
    if (state.split > .05) {
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha *= .8;
      ctx.fillStyle = '#ff2050'; ctx.fillText(label, textX - state.split * size * .12, 0);
      ctx.fillStyle = '#20f0ff'; ctx.fillText(label, textX + state.split * size * .12, 0);
      ctx.restore();
    }
    if (s.strokeWidth > 0) { ctx.lineJoin = 'round'; ctx.lineWidth = s.strokeWidth * size; ctx.strokeStyle = s.stroke; ctx.strokeText(label, textX, 0); ctx.shadowBlur = 0; }
    ctx.fillStyle = color;
    ctx.fillText(label, textX, 0);
    if (s.cursor && isActive && Math.floor(time * 2.4) % 2 === 0) {
      ctx.shadowBlur = 0;
      const typed = metrics(ctx, label, size);
      ctx.fillStyle = color === '#ffffff00' ? s.stroke : color;
      ctx.fillRect(typing ? textX + typed + size * .06 : box.width / 2 + size * .06, -size * .42, size * .09, size * .84);
    }
    ctx.restore();
  });
  return {width:layout.width, height:layout.height};
}
