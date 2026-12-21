// Step 6 timeline: eight lanes, drag, trim, split, notes and an inspector for whatever is selected.
import {studio} from '../studio.js';
import * as plan from '../storyboard.js';
import {keys, S} from './flow.js';
import {soundHitOffset, hitCue} from '../motion.js';
import {effects} from '../effects.js';

let zoom = 0, picked = null, scrollLeft = 0;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n)), round = n => Math.round(n * 1000) / 1000;
export function timelineView({edit, ripple, say, slider, lineEditor, addNote, setMusic, render, play, drawWave, el}) {
  const p = studio.project, s = S(), total = Math.max(1, studio.total), button = (label, onclick, kind = '', props = {}) => el('button' + (kind ? '.' + kind : ''), {onclick, ...props}, label);
  const width = Math.max(600, innerWidth - 190), fit = width / total, px = clamp(zoom || fit, fit, 400), X = time => time * px + 'px';
  const select = (lane, id, time) => { picked = {lane, id}; if (time !== undefined && !studio.playing) studio.seek(time + .02); render(); };
  const lanes = el('div.tl-lanes', {style:{width:total * px + 40 + 'px'}}), names = el('div.tl-names');
  const lane = (name, note) => { const node = el('div.tl-lane', {data:{lane:name.toLowerCase().replace(/\W/g, '')}}); names.append(el('span', {title:note || name}, name)); lanes.append(node); return node; };

  /** Drag an item. `live` changes it in place while moving; `drop` tidies up once. */
  function drag(node, live, drop, click) {
    node.addEventListener('pointerdown', event => {
      if (event.button || studio.busy) return; event.stopPropagation(); event.preventDefault(); const from = event.clientX; let moved = false; try { node.setPointerCapture(event.pointerId); } catch {}
      const move = e => { const dx = e.clientX - from; if (!moved && Math.abs(dx) < 4) return; if (!moved) { moved = true; studio.stop(); studio.recordEdit(); node.classList.add('drag'); } live(dx / px, node); studio.draw(); };
      const up = () => { node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up); if (moved) { drop?.(); studio.refresh(); void studio.save(); render(); } else click?.(); };
      node.addEventListener('pointermove', move); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
    });
    node.tabIndex = 0; node.setAttribute('role', 'button'); node.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); click?.(); } });
  }
  const block = (kind, laneName, id, start, length, text, extra = {}) => el('div.tl-item', {data:{kind, id, on:String(picked?.lane === laneName && picked.id === id), ...extra}, style:{left:X(start), width:length ? Math.max(6, length * px - 2) + 'px' : ''}, title:text, ariaLabel:text}, el('span', text));

  const ruler = el('div.tl-ruler', {onpointerdown:event => { const go = e => studio.seek((e.clientX - ruler.getBoundingClientRect().left) / px); go(event); ruler.setPointerCapture(event.pointerId); ruler.onpointermove = go; ruler.onpointerup = () => { ruler.onpointermove = null; }; }}); names.append(el('span', '')); lanes.append(ruler);
  const every = [.5, 1, 2, 5, 10, 30].find(step => step * px > 62) || 60; for (let t = 0; t <= total; t += every) ruler.append(el('i', {style:{left:X(t)}}, plan.clock(t).replace(/\.0$/, '')));

  // Video
  const video = lane('Video', 'Drag the red edges to trim');
  p.clips.forEach(clip => {
    const node = block('video', 'video', clip.id, clip.start, clip.length, clip.length.toFixed(1) + ' s'), before = structuredClone(p.clips), room = studio.assets.get(clip.asset)?.duration || Infinity;
    drag(node, () => {}, null, () => select('video', clip.id));
    for (const edge of ['left', 'right']) { const handle = el('i.trim', {data:{edge}}); node.append(handle); let next; drag(handle, dx => { next = plan.trimClip(before, clip.id, edge, dx, room); const mine = next.find(item => item.id === clip.id); node.style.width = mine.length * px + 'px'; if (edge === 'left') node.style.left = X(clip.start + clip.length - mine.length); node.firstChild.textContent = mine.length.toFixed(1) + ' s'; }, () => { if (!next) return; p.clips = next; plan.rippleProject(p, before); plan.rebuildSounds(p); }, () => select('video', clip.id)); }
    video.append(node);
  });
  const wave = document.createElement('canvas'); wave.width = Math.min(8000, Math.round(total * px)); wave.height = 34; wave.style.width = total * px + 'px'; video.append(wave); void drawWave(wave, '#ffffff55');

  // Framing
  const framing = lane('Framing', 'Drag an edge to move where a line starts');
  s.lines.forEach((line, i) => {
    const node = block('framing', 'framing', line.id, line.start, line.length, `${line.framing} · ${line.title}`, {framing:line.framing}); drag(node, () => {}, null, () => select('framing', line.id, line.start));
    if (i) { const handle = el('i.trim', {data:{edge:'left'}}), previous = s.lines[i - 1], start = line.start, end = line.start + line.length; node.append(handle); drag(handle, dx => { const at = clamp(start + dx, previous.start + .3, end - .3); previous.length = round(at - previous.start); line.start = round(at); line.length = round(end - at); node.style.left = X(at); node.style.width = line.length * px + 'px'; }, () => plan.rebuildSounds(p), () => select('framing', line.id, line.start)); }
    framing.append(node);
  });
  // Text: hook, cards, effects and layers
  const text = lane('Text', 'Hook text, cards, effects and layers');
  if (s.hook.id) { const node = block('hook', 'text', 'hook', 0, s.hook.length, `Hook · ${s.hook.text.filter(Boolean).join(' ') || plan.hookById(s.hook.id)?.name}`), handle = el('i.trim', {data:{edge:'right'}}), length = s.hook.length; node.append(handle); drag(node, () => {}, null, () => select('text', 'hook', Math.min(1, s.hook.length / 2))); drag(handle, dx => { s.hook.length = round(clamp(length + dx, .6, 8)); node.style.width = s.hook.length * px + 'px'; }, () => plan.rebuildSounds(p), () => select('text', 'hook')); text.append(node); }
  for (const line of s.lines) if (line.framing !== 'A' && line.card?.type !== 'none' && !line.screen) { const from = Math.max(line.start, line.framing === 'F' ? s.hook.id ? s.hook.length : 0 : 0), length = line.start + line.length - from; if (length > .1) { const node = block('card', 'text', line.id, from, length, `Card · ${line.card.text}`); drag(node, () => {}, null, () => select('framing', line.id, from + .4)); text.append(node); } }
  for (const clip of p.clips) if (clip.effect) { const start = clip.effectStart || 0, node = block('fx', 'fx', clip.id, clip.start + start, Math.min(clip.length - start, clip.effectDuration || clip.length), effects.find(item => item.id === clip.effect)?.name || clip.effect); drag(node, dx => { clip.effectStart = round(clamp(start + dx, 0, clip.length - .2)); node.style.left = X(clip.start + clip.effectStart); }, null, () => select('fx', clip.id, clip.start + start + .3)); text.append(node); }
  for (const layer of p.layers || []) { const start = layer.start, node = block('layer', 'layer', layer.id, layer.start, layer.length, layer.text || layer.type); drag(node, dx => { layer.start = round(Math.max(0, start + dx)); node.style.left = X(layer.start); }, null, () => select('layer', layer.id, layer.start + .3)); text.append(node); }
  // Captions
  const captions = lane('Captions');
  for (const cue of plan.captionCues(p)) { const start = cue.start, node = block('caption', 'caption', cue.id, cue.start, cue.length, cue.text); drag(node, dx => { cue.start = round(clamp(start + dx, 0, total - .1)); node.style.left = X(cue.start); }, null, () => select('caption', cue.id, cue.start)); captions.append(node); }
  // Zoom
  const zooms = lane('Zoom');
  for (const item of s.zooms) { const start = item.time, node = block('zoom', 'zoom', item.id, item.time, item.length, item.word); drag(node, dx => { item.time = round(clamp(start + dx, 0, total - .2)); node.style.left = X(item.time); }, () => { s.zooms.sort((a, b) => a.time - b.time); plan.rebuildSounds(p); }, () => select('zoom', item.id, item.time + .2)); zooms.append(node); }
  // Sound effects
  const hit = cue => cue.start + soundHitOffset(cue.sound) - (cue.offset || 0), sounds = lane('Sound FX', 'Drag a diamond to move the hit');
  for (const cue of (p.sounds || []).filter(item => !item.music && !item.asset)) { const start = cue.start, node = block('sfx', 'sfx', cue.id, hit(cue), 0, cue.label ? `${cue.sound} · ${cue.label}` : cue.sound, {sound:cue.sound}); drag(node, dx => { cue.start = round(Math.max(0, start + dx)); cue.flow = false; node.style.left = X(hit(cue)); }, null, () => select('sfx', cue.id, hit(cue))); sounds.append(node); }
  // Music and other audio files
  const music = lane('Music');
  for (const cue of (p.sounds || []).filter(item => item.asset)) { const start = cue.start, node = block('music', 'music', cue.id, cue.start, Math.min(cue.length, total - cue.start), `♪ ${cue.assetName || studio.assets.get(cue.asset)?.name || 'Audio'} · ${Math.round(cue.gain * 100)}%`); drag(node, dx => { cue.start = round(clamp(start + dx, 0, total - .5)); node.style.left = X(cue.start); }, null, () => select('music', cue.id)); music.append(node); }
  const notes = lane('Notes');
  for (const note of s.notes) { const node = block('note', 'note', note.id, note.time, 0, note.text); drag(node, () => {}, null, () => select('note', note.id, note.time)); notes.append(node); }

  const head = el('i.tl-head'); lanes.append(head); lanes.addEventListener('pointerdown', event => { if (event.target.classList.contains('tl-lane')) { studio.seek((event.clientX - lanes.getBoundingClientRect().left) / px); if (picked) { picked = null; render(); } } });
  const scroll = el('div.tl-scroll', {onscroll:() => { scrollLeft = scroll.scrollLeft; }}, lanes), before = studio.onDraw; void before;
  queueMicrotask(() => { const old = studio.onDraw; studio.onDraw = time => { old?.(time); head.style.left = X(time); if (studio.playing) { const x = time * px; if (x > scroll.scrollLeft + scroll.clientWidth - 60 || x < scroll.scrollLeft) scroll.scrollLeft = x - 80; } }; head.style.left = X(studio.position); scroll.scrollLeft = scrollLeft; });

  // Actions
  const split = () => { const at = studio.position; if (ripple(project => plan.splitClip(project.clips, at))) say('Split at ' + plan.clock(at)); else say('Move the playhead inside a video block first.'); };
  const find = {video:p.clips.find(item => item.id === picked?.id), framing:s.lines.find(item => item.id === picked?.id), caption:p.titles.find(item => item.id === picked?.id), zoom:s.zooms.find(item => item.id === picked?.id), sfx:(p.sounds || []).find(item => item.id === picked?.id), music:(p.sounds || []).find(item => item.id === picked?.id), note:s.notes.find(item => item.id === picked?.id), fx:p.clips.find(item => item.id === picked?.id), layer:(p.layers || []).find(item => item.id === picked?.id), text:picked?.id === 'hook' ? s.hook : null};
  const item = picked && find[picked.lane];
  const remove = () => {
    if (!item) return say('Click something on the timeline first.'); const {lane:kind, id} = picked;
    if (kind === 'video') { if (p.clips.length < 2) return say('This is the only video piece.'); picked = null; return void ripple(project => plan.removeClip(project.clips, id), 'Piece removed.'); }
    if (kind === 'framing') { if (item.framing === 'A') return say('This line already shows just your face.'); return edit(project => { plan.setFraming(project, id, 'A'); plan.rebuildSounds(project); }); }
    picked = null; edit((project, state) => {
      if (kind === 'caption') project.titles = project.titles.filter(cue => cue.id !== id); if (kind === 'zoom') { state.zooms = state.zooms.filter(z => z.id !== id); plan.rebuildSounds(project); }
      if (kind === 'sfx' || kind === 'music') project.sounds = project.sounds.filter(cue => cue.id !== id); if (kind === 'note') state.notes = state.notes.filter(note => note.id !== id); if (kind === 'layer') project.layers = project.layers.filter(layer => layer.id !== id);
      if (kind === 'text') Object.assign(state.hook, {style:'none', extra:'', effect:''}); if (kind === 'fx') { const clip = project.clips.find(c => c.id === id); delete clip.effect; delete clip.effectStart; delete clip.effectDuration; }
    }); say('Removed. Ctrl Z brings it back.');
  };
  const note = () => { const box = document.createElement('dialog'), area = el('textarea', {rows:3, ariaLabel:'Note'}); box.append(el('h3', `Note at ${plan.clock(studio.position)}`), area, el('div.row', button('Save note', () => { if (addNote(area.value)) { box.close(); render(); } }, 'primary'), button('Cancel', () => box.close(), 'ghost'))); box.onclose = () => box.remove(); scroll.after(box); box.showModal(); area.focus(); };
  const addZoom = () => { const time = round(studio.position), id = crypto.randomUUID(), word = plan.wordsOf(p).findLast(w => w.start <= time + .05)?.text.replace(/[.,!?;:]+$/, '') || 'Zoom'; picked = {lane:'zoom', id}; edit((project, state) => { state.zooms.push({id, time, length:.95, word}); state.zooms.sort((a, b) => a.time - b.time); if (state.zoom === 'off') state.zoom = 'medium'; plan.rebuildSounds(project); }); };
  const addSound = () => { const cue = {...hitCue('pop', studio.position), gain:.4}; cue.id ||= crypto.randomUUID(); picked = {lane:'sfx', id:cue.id}; edit(project => { project.sounds = [...(project.sounds || []), cue]; }); };
  keys.split = split; keys.remove = remove; keys.note = note;
  const timeline = el('section.card.tl', el('div.tl-tools', button('▶ Play', play, 'play'), button(['Split ', el('kbd', 'S')], split), button(['Delete ', el('kbd', 'Del')], remove), button(['Undo ', el('kbd', 'Ctrl Z')], () => { studio.undo(); render(); }, '', {disabled:!studio.canUndo}), button('Redo', () => { studio.redo(); render(); }, '', {disabled:!studio.canRedo}), button('+ Zoom here', addZoom), button('+ Sound here', addSound), button(['+ Note ', el('kbd', 'N')], note), el('span.grow'), button('−', () => { zoom = px / 1.5; render(); }, '', {ariaLabel:'Zoom timeline out'}), button('Fit', () => { zoom = 0; scrollLeft = 0; render(); }), button('+', () => { zoom = px * 1.5; scrollLeft = Math.max(0, studio.position * zoom - width / 2); render(); }, '', {ariaLabel:'Zoom timeline in'})), el('div.tl-grid', names, scroll));

  // Inspector
  const field = (label, value, apply, props = {}) => el('label.field.grow', label, el('input', {value, onkeydown:event => { if (event.key === 'Enter') event.target.blur(); }, onchange:event => apply(event.target.value), ...props}));
  const show = {
    video:() => ['Video piece', [el('p.soft', `${plan.clock(item.start)} · ${item.length.toFixed(2)} s`), el('div.row', button('Split here', split), button('Remove', remove, 'ghost')), slider('Voice', item.muteSource ? 0 : item.volume ?? 1, 0, 2, .05, value => { item.muteSource = value === 0; item.volume = value; }), slider('Speed', item.speed || 1, .5, 2, .05, () => {}, value => value.toFixed(2) + '×')]],
    framing:() => [`Line ${s.lines.indexOf(item) + 1} · ${item.title}`, [el('p.quote', `“${plan.lineText(p, item)}”`), ...lineEditor(item, s.lines.indexOf(item), {compact:true})]],
    caption:() => [`Caption · ${plan.clock(item.start)}`, [el('p.soft', 'Fix a word, a number or a name. Press Enter to apply.'), field('Text', item.text, value => { if (!value.trim()) return remove(); edit(project => plan.retypeCue(project.titles.find(cue => cue.id === item.id), value)); say('Caption fixed.'); }, {data:{keep:'caption'}}), button('Remove', remove, 'ghost')]],
    zoom:() => [`Zoom · ${item.word}`, [slider('Length', item.length, .3, 4, .05, value => { item.length = value; }, value => value.toFixed(2) + ' s'), button('Remove', remove, 'ghost')]],
    sfx:() => [`Sound · ${item.label || item.sound}`, [el('label.field', 'Sound', el('select', {onchange:event => edit(project => { const cue = project.sounds.find(c => c.id === item.id), at = hit(cue), next = hitCue(event.target.value, at); Object.assign(cue, next, {id:cue.id, gain:cue.gain, flow:false}); })}, studio.soundStyles.map(style => { const [id, name] = Array.isArray(style) ? style : [style.id, style.name]; return el('option', {value:id, selected:id === item.sound}, name); }))), slider('Volume', item.gain ?? 1, 0, 1, .02, value => { item.gain = value; item.flow = false; }), button('Remove', remove, 'ghost')]],
    music:() => [item.assetName || 'Audio', [slider('Volume', item.gain, 0, 1, .01, value => { item.gain = value; }), el('div.row', button('Change track', () => setMusic('file')), button('Remove', remove, 'ghost'))]],
    note:() => [`Note · ${plan.clock(item.time)}`, [field('Note', item.text, value => edit((_, state) => { state.notes.find(n => n.id === item.id).text = value; })), button('Remove', remove, 'ghost')]],
    text:() => ['Hook text', [...(plan.hookStyles.find(style => style.id === item.style)?.fields || []).map((label, i) => field(label, item.text[i] || '', value => edit((_, state) => { state.hook.text[i] = value; }))), slider('Size', item.size, .5, 1.6, .05, value => { item.size = value; }), button('Remove', remove, 'ghost')]],
    fx:() => [effects.find(e => e.id === item.effect)?.name || 'Effect', [field('Text (if the effect has one)', item.effectText || '', value => edit(project => { project.clips.find(c => c.id === item.id).effectText = value; })), slider('Length', item.effectDuration || item.length, .3, Math.max(.4, item.length), .1, value => { item.effectDuration = value; }, value => value.toFixed(1) + ' s'), button('Remove', remove, 'ghost')]],
    layer:() => [item.text || item.type, [item.text !== undefined ? field('Text', item.text, value => edit(project => { project.layers.find(l => l.id === item.id).text = value; })) : null, slider('Length', item.length, .2, total, .1, value => { item.length = value; }, value => value.toFixed(1) + ' s'), button('Remove', remove, 'ghost')]],
  };
  const [heading, content] = item ? show[picked.lane]() : ['Click anything on the timeline', [el('p.soft', 'Video, framing, text, captions, zooms, sounds, music and notes can all be moved, changed or removed here.')]];
  const speed = picked?.lane === 'video' && item ? content.at(-1).querySelector('input') : null;
  if (speed) { let from; speed.addEventListener('pointerdown', () => { from = null; }); speed.oninput = () => { speed.nextSibling.textContent = Number(speed.value).toFixed(2) + '×'; }; speed.onchange = () => ripple(project => { let at = 0; return project.clips.map(clip => { const next = clip.id === item.id ? {...clip, speed:Number(speed.value), length:round(clip.length * (clip.speed || 1) / Number(speed.value))} : {...clip}; next.start = round(at); at += next.length; return next; }); }, 'Speed changed. The pitch of your voice stays the same.'); }
  return {inspector:el('section.card.inspector', el('span.mono', 'INSPECTOR'), el('h3', heading), content), timeline};
}
