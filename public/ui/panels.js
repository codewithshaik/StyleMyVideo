// Signal workspace docks: Color (nodes, trackball wheels, curves), Motion (keyframe graph),
// Sound (mixer strips), Deliver (render queue with frame-by-frame QA) and the Swarm rail (every
// change to the project, who made it, and one-click revert). All edits go through
// window.styleMyVideo, the editor's own scripting surface, so undo, autosave and render still apply.
import {curveFunction, curvePoints, curveChannels} from '../curves.js';
import {qaLoop, inspect, inventory, timecode} from '../qa.js';

const api = () => window.styleMyVideo;
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children.filter(Boolean)); return node; };
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const position = () => api().position?.() ?? 0;
const clipAt = (project, time) => project.clips.find(clip => time >= clip.start && time < clip.start + clip.length) || project.clips[0];
function fit(canvas) {
  const dpr = devicePixelRatio || 1, rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width * dpr)), h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return {w, h, dpr};
}

// ---------- the dock that hosts one workspace panel ----------
const dock = el('section', {className:'sig-dock', ariaLabel:'Workspace tools'});
const lower = el('div', {className:'sig-lower'});
document.querySelector('main .sequence')?.before(lower);
const scopesDock = document.querySelector('.sig-scopes');
if (scopesDock) lower.append(scopesDock);
lower.append(dock);
const panes = {};
function pane(ws, title, build) {
  const body = el('div', {className:'sig-dock-body'});
  const node = el('div', {className:'sig-pane', hidden:true}, el('header', {className:'sig-dock-head'}, el('b', {textContent:title})), body);
  node.dataset.ws = ws;
  dock.append(node);
  panes[ws] = {node, refresh:build(body, node.querySelector('header'))};
}
function showPane() {
  const ws = document.body.dataset.ws;
  for (const [id, item] of Object.entries(panes)) { item.node.hidden = id !== ws; if (id === ws) item.refresh?.(); }
  dock.hidden = !panes[ws];
  lower.dataset.ws = ws;
}
new MutationObserver(showPane).observe(document.body, {attributes:true, attributeFilter:['data-ws']});

// ---------- COLOR: nodes, trackball wheels and curves ----------
const nodeFields = {
  primary:['exposure', 'contrast', 'pivot', 'saturation', 'vibrance', 'hue', 'temperature', 'tint', 'lift', 'gamma', 'gain', 'liftColor', 'gammaColor', 'gainColor', 'liftTint', 'gammaTint', 'gainTint'],
  curves:['curves'], look:['lutId', 'lutName', 'lutAmount', 'film'],
};
const neutral = {exposure:0, contrast:1, pivot:.435, saturation:1, vibrance:0, hue:0, temperature:0, tint:0, lift:0, gamma:1, gain:1,
  liftColor:'#808080', gammaColor:'#808080', gainColor:'#ffffff', liftTint:.35, gammaTint:.35, gainTint:.35, lutAmount:1};
function gradeTarget() { const project = api().getProject(); return clipAt(project, position()); }
function editGrade(fn, label) {
  const target = gradeTarget(); if (!target) return;
  api().edit(project => { const clip = project.clips.find(item => item.id === target.id); clip.grade = {...neutral, ...clip.grade}; fn(clip.grade, clip); });
  swarm.note(label || 'Color', 'you');
  setTimeout(() => panes.color?.refresh?.(), 0);
}
pane('color', 'Color · nodes · wheels · curves', (body, head) => {
  const target = el('small', {className:'sig-dim'}); head.append(target);
  const nodes = el('div', {className:'sig-nodes'});
  const wheels = el('div', {className:'sig-wheels'});
  const curveBox = el('div', {className:'sig-curves'});
  body.append(nodes, wheels, curveBox);

  // Serial node chain. Bypass keeps a node's values aside and restores them when turned back on.
  const renderNodes = grade => {
    nodes.replaceChildren(el('span', {className:'sig-node-io', textContent:'IN'}), ...[['primary', '01 Primary'], ['curves', '02 Curves'], ['look', '03 Look / LUT']].map(([id, label]) => {
      const off = Boolean(grade?.bypass?.[id]);
      const button = el('button', {type:'button', className:'sig-node' + (off ? ' off' : ''), title:off ? 'Bypassed: click to turn on' : 'Click to bypass this node'},
        el('b', {textContent:label}), el('small', {textContent:off ? 'bypassed' : id === 'curves' ? (grade?.curves ? 'active' : 'flat') : id === 'look' ? (grade?.film || grade?.lutName || 'none') : 'wheels + balance'}));
      button.onclick = () => editGrade(g => {
        g.bypass ||= {};
        if (g.bypass[id]) { Object.assign(g, g.bypass[id]); delete g.bypass[id]; }
        else { g.bypass[id] = Object.fromEntries(nodeFields[id].filter(key => g[key] !== undefined).map(key => [key, g[key]])); for (const key of nodeFields[id]) { if (key in neutral) g[key] = neutral[key]; else delete g[key]; } }
        if (!Object.keys(g.bypass).length) delete g.bypass;
      }, `Color node ${label} ${off ? 'on' : 'bypassed'}`);
      return button;
    }), el('span', {className:'sig-node-io', textContent:'OUT'}));
  };

  // Trackball wheels: drag the puck to push shadows, mids or highlights toward a hue; the ring wheel sets the master level.
  const wheelDefs = [['lift', 'Lift', 'liftColor', 'liftTint', 'lift', -.2, .2, 0], ['gamma', 'Gamma', 'gammaColor', 'gammaTint', 'gamma', .5, 2, 1], ['gain', 'Gain', 'gainColor', 'gainTint', 'gain', .5, 1.5, 1]];
  const toHex = rgb => '#' + rgb.map(v => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('');
  const centre = id => id === 'gain' ? [1, 1, 1] : [128 / 255, 128 / 255, 128 / 255];
  const fromHex = hex => [1, 3, 5].map(i => parseInt(String(hex || '#808080').slice(i, i + 2), 16) / 255);
  // Puck position (-1..1) <-> colour offset: the hue wheel angle picks the direction, distance the strength.
  const puckOf = (grade, id, colorKey) => {
    const c = fromHex(grade?.[colorKey] || (id === 'gain' ? '#ffffff' : '#808080')), base = centre(id);
    const d = c.map((v, i) => v - base[i]), y = (d[0] + d[1] + d[2]) / 3, cb = d[2] - y, cr = d[0] - y;
    return [clamp(cb * 3, -1, 1), clamp(-cr * 3, -1, 1)];
  };
  const colorOf = (id, x, y) => {
    const base = centre(id), cb = x / 3, cr = -y / 3, g = -(cb * .0722 + cr * .2126) / .7152;
    return toHex([base[0] + cr, base[1] + g, base[2] + cb]);
  };
  const renderWheels = grade => {
    wheels.replaceChildren(...wheelDefs.map(([id, label, colorKey, tintKey, levelKey, min, max, rest]) => {
      const canvas = el('canvas', {className:'sig-wheel'});
      const level = el('input', {type:'range', min, max, step:.005, value:grade?.[levelKey] ?? rest, title:`${label} level`});
      const readout = el('output', {textContent:Number(grade?.[levelKey] ?? rest).toFixed(2)});
      const draw = (x, y) => {
        const {w, h} = fit(canvas), ctx = canvas.getContext('2d'), r = Math.min(w, h) / 2 - 3, cx = w / 2, cy = h / 2;
        ctx.clearRect(0, 0, w, h);
        const ring = ctx.createConicGradient(-Math.PI / 2, cx, cy);
        for (let i = 0; i <= 12; i++) ring.addColorStop(i / 12, `hsl(${(i * 30 + 90) % 360} 70% 55%)`);
        ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
        const fade = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); fade.addColorStop(0, css('--s2') || '#1a1d22'); fade.addColorStop(.86, (css('--s2') || '#1a1d22') + 'e6'); fade.addColorStop(1, '#0000');
        ctx.fillStyle = fade; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
        ctx.strokeStyle = css('--hair') || '#ffffff22'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx + x * r * .86, cy + y * r * .86, Math.max(4, r * .09), 0, 7); ctx.fill(); ctx.stroke();
      };
      let [px, py] = puckOf(grade, id, colorKey);
      setTimeout(() => draw(px, py), 0);
      const set = event => {
        const rect = canvas.getBoundingClientRect(), r = Math.min(rect.width, rect.height) / 2 * .86;
        let x = (event.clientX - rect.left - rect.width / 2) / r, y = (event.clientY - rect.top - rect.height / 2) / r;
        const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }
        px = x; py = y; draw(x, y);
      };
      canvas.onpointerdown = event => { canvas.setPointerCapture(event.pointerId); set(event); canvas.onpointermove = set; };
      canvas.onpointerup = () => { canvas.onpointermove = null; editGrade(g => { g[colorKey] = colorOf(id, px, py); g[tintKey] = Math.max(g[tintKey] ?? .35, .35); }, `${label} wheel`); };
      canvas.ondblclick = () => editGrade(g => { g[colorKey] = neutral[colorKey]; }, `${label} wheel reset`);
      level.oninput = () => { readout.textContent = Number(level.value).toFixed(2); };
      level.onchange = () => editGrade(g => { g[levelKey] = Number(level.value); }, `${label} level`);
      return el('figure', {className:'sig-wheel-wrap'}, canvas, el('figcaption', {}, el('b', {textContent:label}), readout), level);
    }));
  };

  // Curves: click to add a point, drag to move, double-click a point to remove it.
  let channel = 'master';
  const tabs = el('div', {className:'sig-curve-tabs'});
  const curve = el('canvas', {className:'sig-curve'});
  curveBox.append(tabs, curve);
  const colors = {master:'--t1', r:'--scope-r', g:'--scope-g', b:'--scope-b'};
  const points = grade => curvePoints(grade?.curves?.[channel]);
  const drawCurve = grade => {
    tabs.replaceChildren(...curveChannels.map(id => el('button', {type:'button', textContent:id === 'master' ? 'Y' : id.toUpperCase(), className:id === channel ? 'on' : '', onclick:() => { channel = id; drawCurve(gradeTarget()?.grade); }})),
      el('button', {type:'button', textContent:'Reset', onclick:() => editGrade(g => { if (g.curves) { delete g.curves[channel]; if (!Object.keys(g.curves).length) delete g.curves; } }, 'Curve reset')}));
    const {w, h} = fit(curve), ctx = curve.getContext('2d'), pad = 8 * (devicePixelRatio || 1), iw = w - pad * 2, ih = h - pad * 2;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = css('--hair') || '#ffffff1a'; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(pad + iw * i / 4, pad); ctx.lineTo(pad + iw * i / 4, pad + ih); ctx.moveTo(pad, pad + ih * i / 4); ctx.lineTo(pad + iw, pad + ih * i / 4); ctx.stroke(); }
    ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(pad, pad + ih); ctx.lineTo(pad + iw, pad); ctx.stroke(); ctx.setLineDash([]);
    for (const id of curveChannels) if (id !== channel && grade?.curves?.[id]) {
      const f = curveFunction(grade.curves[id]); ctx.globalAlpha = .35; ctx.strokeStyle = css(colors[id]) || '#888'; ctx.beginPath();
      for (let i = 0; i <= 128; i++) { const x = i / 128; ctx[i ? 'lineTo' : 'moveTo'](pad + x * iw, pad + (1 - f(x)) * ih); } ctx.stroke(); ctx.globalAlpha = 1;
    }
    const f = curveFunction(grade?.curves?.[channel]);
    ctx.strokeStyle = css(colors[channel]) || '#fff'; ctx.lineWidth = 2 * (devicePixelRatio || 1); ctx.beginPath();
    for (let i = 0; i <= 256; i++) { const x = i / 256; ctx[i ? 'lineTo' : 'moveTo'](pad + x * iw, pad + (1 - f(x)) * ih); } ctx.stroke();
    for (const [x, y] of points(grade)) { ctx.fillStyle = css('--s0') || '#000'; ctx.strokeStyle = css(colors[channel]) || '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pad + x * iw, pad + (1 - y) * ih, 4 * (devicePixelRatio || 1), 0, 7); ctx.fill(); ctx.stroke(); }
  };
  let drag;
  const curveXY = event => { const rect = curve.getBoundingClientRect(), pad = 8; return [clamp((event.clientX - rect.left - pad) / (rect.width - pad * 2)), clamp(1 - (event.clientY - rect.top - pad) / (rect.height - pad * 2))]; };
  curve.onpointerdown = event => {
    const grade = gradeTarget()?.grade, list = points(grade), [x, y] = curveXY(event);
    let index = list.findIndex(([px, py]) => Math.abs(px - x) < .04 && Math.abs(py - y) < .08);
    if (index < 0) { list.push([x, y]); list.sort((a, b) => a[0] - b[0]); index = list.findIndex(p => p[0] === x); }
    drag = {list, index}; curve.setPointerCapture(event.pointerId);
    drawCurve({...grade, curves:{...grade?.curves, [channel]:list}});
  };
  curve.onpointermove = event => {
    if (!drag) return;
    const [x, y] = curveXY(event), {list, index} = drag, lo = index ? list[index - 1][0] + .01 : 0, hi = index < list.length - 1 ? list[index + 1][0] - .01 : 1;
    list[index] = [index === 0 ? 0 : index === list.length - 1 ? 1 : clamp(x, lo, hi), y];
    drawCurve({...gradeTarget()?.grade, curves:{...gradeTarget()?.grade?.curves, [channel]:list}});
  };
  curve.onpointerup = () => { if (!drag) return; const list = drag.list; drag = undefined; editGrade(g => { g.curves = {...g.curves, [channel]:list.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000])}; }, `Curve ${channel}`); };
  curve.ondblclick = event => {
    const grade = gradeTarget()?.grade, list = points(grade), [x, y] = curveXY(event);
    const index = list.findIndex(([px, py]) => Math.abs(px - x) < .04 && Math.abs(py - y) < .08);
    if (index > 0 && index < list.length - 1) { list.splice(index, 1); editGrade(g => { g.curves = {...g.curves, [channel]:list}; }, 'Curve point removed'); }
  };
  return () => {
    const clip = gradeTarget(), project = api().getProject();
    target.textContent = clip ? `clip ${project.clips.findIndex(item => item.id === clip.id) + 1} of ${project.clips.length} · under the playhead` : 'no clips';
    renderNodes(clip?.grade); renderWheels(clip?.grade); drawCurve(clip?.grade);
  };
});

// ---------- MOTION: keyframe graph ----------
const props = [['scale', .25, 3, '--trk-video'], ['x', -600, 600, '--trk-music'], ['y', -600, 600, '--trk-caption'], ['rotation', -180, 180, '--trk-graphic'], ['opacity', 0, 1, '--trk-person']];
pane('motion', 'Motion · keyframe graph', (body, head) => {
  const info = el('small', {className:'sig-dim'}); head.append(info);
  const toggles = el('div', {className:'sig-curve-tabs'});
  const graph = el('canvas', {className:'sig-graph'});
  const actions = el('div', {className:'sig-row'});
  body.append(el('div', {className:'sig-graph-wrap'}, el('div', {}, toggles, actions), graph));
  const shown = new Set(['scale', 'x', 'y']);
  let drag;
  const range = name => props.find(item => item[0] === name);
  const keysOf = clip => (clip?.transformKeyframes || []).slice().sort((a, b) => a.time - b.time);
  const draw = () => {
    const project = api().getProject(), clip = clipAt(project, position());
    info.textContent = clip ? `clip ${project.clips.indexOf(project.clips.find(item => item.id === clip.id)) + 1} · ${keysOf(clip).length} keyframes · drag a key, double-click to delete` : 'no clips';
    toggles.replaceChildren(...props.map(([name, , , color]) => el('button', {type:'button', textContent:name, className:shown.has(name) ? 'on' : '', style:`--dot:var(${color})`,
      onclick:() => { shown.has(name) ? shown.delete(name) : shown.add(name); draw(); }})));
    actions.replaceChildren(
      el('button', {type:'button', textContent:'◆ Key at playhead', onclick:() => { const t = position(); api().edit(p => { const c = clipAt(p, t); const local = Math.max(0, t - c.start); const keys = (c.transformKeyframes ||= []).filter(k => Math.abs(k.time - local) > .02); keys.push({time:local, value:{scale:1, x:0, y:0, rotation:0, opacity:1, ...c.transform}, ease:'easeInOut'}); c.transformKeyframes = keys.sort((a, b) => a.time - b.time); }); swarm.note('Keyframe added', 'you'); draw(); }}),
      el('button', {type:'button', textContent:'Ease in-out', onclick:() => { api().edit(p => { const c = clipAt(p, position()); for (const k of c.transformKeyframes || []) k.ease = 'easeInOut'; }); swarm.note('Keyframes eased', 'you'); draw(); }}),
      el('button', {type:'button', textContent:'Clear', onclick:() => { api().edit(p => { delete clipAt(p, position()).transformKeyframes; }); swarm.note('Keyframes cleared', 'you'); draw(); }}));
    const {w, h, dpr} = fit(graph), ctx = graph.getContext('2d'), pad = 10 * dpr;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = css('--hair') || '#ffffff1a'; ctx.lineWidth = 1;
    for (let i = 0; i <= 8; i++) { const x = pad + (w - pad * 2) * i / 8; ctx.beginPath(); ctx.moveTo(x, pad); ctx.lineTo(x, h - pad); ctx.stroke(); }
    if (!clip) return;
    const X = t => pad + (w - pad * 2) * t / clip.length, Y = (name, v) => { const [, min, max] = range(name); return h - pad - (h - pad * 2) * clamp((v - min) / (max - min)); };
    const keys = keysOf(clip), base = {scale:1, x:0, y:0, rotation:0, opacity:1, ...clip.transform};
    const sample = (name, t) => {
      if (!keys.length) return base[name];
      if (t <= keys[0].time) return keys[0].value?.[name] ?? base[name];
      if (t >= keys.at(-1).time) return keys.at(-1).value?.[name] ?? base[name];
      const i = keys.findIndex(k => k.time >= t), a = keys[i - 1], b = keys[i], u = (t - a.time) / Math.max(1e-4, b.time - a.time);
      const e = b.ease === 'linear' ? u : u * u * (3 - 2 * u);
      return (a.value?.[name] ?? base[name]) + ((b.value?.[name] ?? base[name]) - (a.value?.[name] ?? base[name])) * e;
    };
    for (const name of shown) {
      ctx.strokeStyle = css(range(name)[3]) || '#fff'; ctx.lineWidth = 1.6 * dpr; ctx.beginPath();
      for (let i = 0; i <= 200; i++) { const t = clip.length * i / 200; ctx[i ? 'lineTo' : 'moveTo'](X(t), Y(name, sample(name, t))); } ctx.stroke();
      for (const key of keys) { ctx.fillStyle = css(range(name)[3]) || '#fff'; ctx.save(); ctx.translate(X(key.time), Y(name, key.value?.[name] ?? base[name])); ctx.rotate(Math.PI / 4); ctx.fillRect(-4 * dpr, -4 * dpr, 8 * dpr, 8 * dpr); ctx.restore(); }
    }
    const local = position() - clip.start;
    ctx.strokeStyle = css('--acc') || '#d4ff4f'; ctx.lineWidth = dpr; ctx.beginPath(); ctx.moveTo(X(local), pad); ctx.lineTo(X(local), h - pad); ctx.stroke();
    graph._map = {clip, keys, X, Y, base, pad, w, h};
  };
  const hit = event => {
    const m = graph._map; if (!m) return;
    const rect = graph.getBoundingClientRect(), dpr = devicePixelRatio || 1, x = (event.clientX - rect.left) * dpr, y = (event.clientY - rect.top) * dpr;
    for (const name of shown) for (const [index, key] of m.keys.entries()) if (Math.hypot(m.X(key.time) - x, m.Y(name, key.value?.[name] ?? m.base[name]) - y) < 9 * dpr) return {name, index, x, y};
  };
  graph.onpointerdown = event => { drag = hit(event); if (drag) graph.setPointerCapture(event.pointerId); };
  graph.onpointermove = event => {
    if (!drag) return; const m = graph._map, rect = graph.getBoundingClientRect(), dpr = devicePixelRatio || 1;
    const [, min, max] = range(drag.name), y = (event.clientY - rect.top) * dpr, t = clamp(((event.clientX - rect.left) * dpr - m.pad) / (m.w - m.pad * 2)) * m.clip.length;
    const key = m.keys[drag.index]; key.value = {...key.value, [drag.name]:Math.round((min + (max - min) * clamp((m.h - m.pad - y) / (m.h - m.pad * 2))) * 1000) / 1000}; key.time = Math.round(t * 30) / 30;
    drag.dirty = true;
  };
  graph.onpointerup = () => { if (!drag) return; const {clip, keys} = graph._map, moved = drag.dirty; drag = undefined; if (moved) { api().edit(p => { p.clips.find(c => c.id === clip.id).transformKeyframes = keys.sort((a, b) => a.time - b.time); }); swarm.note('Keyframe moved', 'you'); } draw(); };
  graph.ondblclick = event => { const found = hit(event); if (!found) return; const {clip} = graph._map; api().edit(p => { const c = p.clips.find(item => item.id === clip.id); c.transformKeyframes.splice(found.index, 1); }); swarm.note('Keyframe removed', 'you'); draw(); };
  return draw;
});

// ---------- SOUND: mixer strips ----------
pane('sound', 'Sound · mixer', (body, head) => {
  const lufs = el('small', {className:'sig-dim'}); head.append(lufs);
  const strips = el('div', {className:'sig-mixer'}); body.append(strips);
  const groups = [
    ['Voice', 'Clip audio', project => project.clips, (item, v) => { item.volume = v; }, item => item.volume ?? 1, item => item.muteSource, (item, m) => { item.muteSource = m; }],
    ['Music', 'Imported audio', project => project.sounds.filter(cue => cue.asset), (item, v) => { item.gain = v; }, item => item.gain ?? .8, item => item.muted, (item, m) => { item.muted = m; }],
    ['SFX', 'Sound effects', project => project.sounds.filter(cue => !cue.asset), (item, v) => { item.gain = v; }, item => item.gain ?? 1, item => item.muted, (item, m) => { item.muted = m; }],
  ];
  const masters = [['natural', '−14 LUFS'], ['punchy', '−11 LUFS'], ['hot', '−9 LUFS'], ['off', 'no normalise']];
  const toDb = v => v <= 0 ? '−∞' : (20 * Math.log10(v)).toFixed(1);
  return () => {
    const project = api().getProject();
    lufs.textContent = `master ${project.master || 'natural'} · ${(masters.find(m => m[0] === (project.master || 'natural')) || masters[0])[1]}`;
    strips.replaceChildren(...groups.map(([name, hint, list, setGain, getGain, getMute, setMute]) => {
      const items = list(project), level = items.length ? items.reduce((sum, item) => sum + getGain(item), 0) / items.length : 0;
      const muted = items.length && items.every(getMute);
      const fader = el('input', {type:'range', min:0, max:2, step:.01, value:level, disabled:!items.length, className:'sig-fader', title:`${name} level`});
      const value = el('output', {textContent:items.length ? toDb(level) + ' dB' : '—'});
      fader.oninput = () => { value.textContent = toDb(Number(fader.value)) + ' dB'; };
      fader.onchange = () => { const ratio = level ? Number(fader.value) / level : 1; api().edit(p => { for (const item of list(p)) setGain(item, Math.round(Math.min(2, (getGain(item) || Number(fader.value)) * ratio) * 100) / 100); }); swarm.note(`${name} fader ${toDb(Number(fader.value))} dB`, 'you'); };
      const meter = el('i', {className:'sig-meter'}); meter.style.setProperty('--lv', Math.min(1, level / 1.4));
      const mute = el('button', {type:'button', textContent:'M', className:muted ? 'on' : '', disabled:!items.length, title:'Mute', onclick:() => { api().edit(p => { for (const item of list(p)) setMute(item, !muted); }); swarm.note(`${name} ${muted ? 'unmuted' : 'muted'}`, 'you'); panes.sound.refresh(); }});
      const solo = el('button', {type:'button', textContent:'S', disabled:!items.length, title:'Solo: mute the other strips', onclick:() => { api().edit(p => { for (const [, , other, , , , mute2] of groups) for (const item of other(p)) mute2(item, other !== list); }); swarm.note(`${name} solo`, 'you'); panes.sound.refresh(); }});
      return el('div', {className:'sig-strip'}, el('b', {textContent:name}), el('small', {textContent:`${items.length} · ${hint}`}), el('div', {className:'sig-strip-fader'}, meter, fader), value, el('div', {className:'sig-row'}, mute, solo));
    }), el('div', {className:'sig-strip master'}, el('b', {textContent:'Master'}), el('small', {textContent:'loudness target'}),
      ...masters.map(([id, label]) => el('button', {type:'button', textContent:`${id} · ${label}`, className:(project.master || 'natural') === id ? 'on' : '', onclick:() => { api().edit(p => { p.master = id; }); swarm.note(`Master ${id}`, 'you'); panes.sound.refresh(); }}))));
  };
});

// ---------- DELIVER: render queue with frame-by-frame QA ----------
const queueKey = 'smv-signal-queue';
const presets = [['9:16', 'Reels / Shorts / TikTok · 1080×1920'], ['1:1', 'Square feed · 1080×1080'], ['4:5', 'Portrait feed · 1080×1350'], ['16:9', 'YouTube · 1920×1080']];
pane('deliver', 'Deliver · queue and pre-flight', body => {
  const list = el('div', {className:'sig-queue'}), report = el('pre', {className:'sig-report'});
  const add = el('div', {className:'sig-row'}, ...presets.map(([ratio, label]) => el('button', {type:'button', textContent:`+ ${ratio}`, title:label, onclick:() => { queue.push({ratio, label, state:'queued'}); save(); render(); }})),
    el('button', {type:'button', className:'primary', textContent:'Check every frame & fix', onclick:() => runQa(true)}),
    el('button', {type:'button', textContent:'Render next', onclick:() => renderNext()}));
  body.append(el('div', {className:'sig-deliver'}, el('div', {}, add, list), report));
  let queue = (() => { try { return JSON.parse(localStorage.getItem(queueKey)) || []; } catch { return []; } })();
  const save = () => localStorage.setItem(queueKey, JSON.stringify(queue));
  const runQa = fix => {
    let result;
    if (fix) api().edit(project => { result = qaLoop(project); });
    else result = qaLoop(api().getProject(), {fix:false});
    const inv = result.inventory;
    report.textContent = [`QA ${result.status.toUpperCase()} · ${result.score}/100 · ${result.framesChecked} frames at 30 fps · ${result.passes.length} pass(es) · ${result.fixed.length} fixed`,
      `cuts ${inv.cuts.length} (${inv.cuts.filter(c => c.onBeat).length} on beat) · effects ${inv.effects.length} · transitions ${inv.transitions.length} · grades ${inv.grades.length} · motion ${inv.motion.length} · sfx ${inv.sfx.length} · captions ${inv.captions}`,
      ...result.checks.map(check => `${check.passed ? '✓' : '✕'} ${check.label}`),
      ...result.remaining.map(issue => `${issue.timecode}  ${issue.severity}: ${issue.message}`)].join('\n');
    if (fix && result.fixed.length) swarm.note(`QA fixed ${result.fixed.length}`, 'qa');
    return result;
  };
  async function renderNext() {
    const item = queue.find(entry => entry.state === 'queued');
    if (!item) { report.textContent = 'Nothing queued. Add a format above.'; return; }
    const check = runQa(true);
    if (check.status === 'blocked') { item.state = 'blocked by QA'; save(); render(); return; }
    api().edit(project => { project.ratio = item.ratio; });
    const ratio = document.getElementById('ratio'); if (ratio) { ratio.value = item.ratio; ratio.dispatchEvent(new Event('change')); }
    item.state = 'rendering'; item.qa = check.score; save(); render();
    document.getElementById('export')?.click();
    item.state = 'sent to export'; save(); render();
  }
  function render() {
    list.replaceChildren(...(queue.length ? queue.map((item, index) => el('div', {className:'sig-job'}, el('b', {textContent:item.ratio}), el('span', {textContent:item.label}),
      el('small', {textContent:item.state + (item.qa !== undefined ? ` · QA ${item.qa}` : '')}), el('button', {type:'button', textContent:'Remove', title:'Remove from queue', onclick:() => { queue.splice(index, 1); save(); render(); }}))) : [el('small', {className:'sig-dim', textContent:'Queue a format for each platform; each one is checked before it renders.'})]));
  }
  return () => { render(); runQa(false); };
});

// ---------- SWARM rail: every change, who made it, revert ----------
const swarm = (() => {
  const rail = el('aside', {className:'sig-swarm', hidden:true, ariaLabel:'Change history'});
  const list = el('ol');
  rail.append(el('header', {}, el('b', {textContent:'Swarm · changes'}), el('button', {type:'button', textContent:'Close', title:'Close', onclick:() => { rail.hidden = true; }})), list);
  document.body.append(rail);
  const toggle = el('button', {type:'button', className:'sig-swarm-toggle', textContent:'Swarm', title:'Every change to this project, with revert'});
  toggle.dataset.icon = 'layers';
  toggle.onclick = () => { rail.hidden = !rail.hidden; };
  document.querySelector('.sig-intent')?.after(toggle) || document.querySelector('header .actions, header')?.append(toggle);
  const entries = [];
  let last = JSON.stringify(api().getProject()), pendingLabel, pendingWho;
  const count = p => ({clips:p.clips.length, titles:p.titles.length, layers:(p.layers || []).length, sounds:(p.sounds || []).length});
  const describe = (before, after) => {
    const a = count(before), b = count(after), parts = [];
    for (const key of Object.keys(a)) if (a[key] !== b[key]) parts.push(`${key} ${a[key]}→${b[key]}`);
    const fx = after.clips.filter(c => c.effect).length - before.clips.filter(c => c.effect).length;
    if (fx) parts.push(`effects ${fx > 0 ? '+' : ''}${fx}`);
    return parts.join(' · ') || 'settings or styles changed';
  };
  const tick = () => {
    const now = JSON.stringify(api().getProject());
    if (now === last) return;
    const before = JSON.parse(last), after = JSON.parse(now);
    entries.unshift({time:new Date(), who:pendingWho || 'agent', label:pendingLabel || 'Edit', detail:describe(before, after), snapshot:last});
    pendingLabel = pendingWho = undefined; last = now;
    if (entries.length > 80) entries.pop();
    render();
  };
  function render() {
    list.replaceChildren(...entries.map(entry => el('li', {className:'who-' + entry.who},
      el('span', {className:'sig-chip', textContent:entry.who}), el('b', {textContent:entry.label}), el('small', {textContent:`${entry.time.toTimeString().slice(0, 8)} · ${entry.detail}`}),
      el('button', {type:'button', textContent:'Revert', title:'Go back to just before this change', onclick:() => { note('Revert: ' + entry.label, 'you'); api().loadProject(entry.snapshot); }}))));
    toggle.textContent = `Swarm ${entries.length || ''}`.trim();
  }
  function note(label, who) { pendingLabel = label; pendingWho = who; setTimeout(tick, 0); }
  setInterval(tick, 1000);
  return {note};
})();

showPane();
window.addEventListener('resize', () => panes[document.body.dataset.ws]?.refresh?.());
let lastPos = -1;
setInterval(() => { const p = position(); if (Math.abs(p - lastPos) > 1 / 60 && ['color', 'motion'].includes(document.body.dataset.ws)) { lastPos = p; panes[document.body.dataset.ws]?.refresh?.(); } }, 400);
export {inspect, inventory, timecode};
