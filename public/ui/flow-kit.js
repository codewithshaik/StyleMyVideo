// Small helpers for the seven-step studio: DOM, waiting for real frames, hook and colour thumbnails.
import {studio} from '../studio.js';
import {paintFlow} from '../framing.js';
import {paintEffect} from '../effects.js';
import {clipFrame} from '../tracking.js';
import {paintColorGrade, defaultColorGrade} from '../color.js';
import {applyHook, gradeOf, looks, wordsOf} from '../storyboard.js';

/** el('button.primary', {onclick}, 'Text', child…) */
export function el(name, props, ...children) {
  if (props instanceof Node || typeof props !== 'object' || props === null || Array.isArray(props)) { children.unshift(props); props = {}; }
  const [tag, ...classes] = name.split('.'), node = document.createElement(tag || 'div');
  if (classes.length) node.className = classes.join(' ');
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'style') for (const [prop, v] of Object.entries(value)) prop.startsWith('--') ? node.style.setProperty(prop, v) : node.style[prop] = v;
    else if (key === 'data') Object.assign(node.dataset, value);
    else if (key in node) node[key] = value; else node.setAttribute(key, value);
  }
  if (tag === 'button' && !props.type) node.type = 'button';
  node.append(...children.flat(9).filter(child => child !== null && child !== undefined && child !== false && child !== ''));
  return node;
}
// Browsers slow page timers down in a tab that is behind another window, which is where the studio sits while the
// person works in Claude. Worker timers keep their pace, so the live link and the pictures for Claude keep working.
let clockWorker = null, clockId = 0; const clockJobs = new Map();
try { clockWorker = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data.id),e.data.ms)'], {type:'text/javascript'}))); clockWorker.onmessage = event => { clockJobs.get(event.data)?.(); clockJobs.delete(event.data); }; clockWorker.onerror = () => { clockWorker = null; for (const done of clockJobs.values()) done(); clockJobs.clear(); }; } catch {}
export const wait = ms => new Promise(resolve => { if (!clockWorker) return void setTimeout(resolve, ms); clockJobs.set(++clockId, resolve); clockWorker.postMessage({id:clockId, ms}); });
export const surface = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

let queue = Promise.resolve(), ticket = 0;
/** Move the preview to a time and wait until that exact frame is on the canvas. */
export async function settle(time) {
  studio.seek(time);
  const clip = studio.project.clips.find(item => time >= item.start && time < item.start + item.length), source = clip && studio.sources.get(clip.asset);
  for (let i = 0; i < 80 && source instanceof HTMLVideoElement && (source.seeking || source.readyState < 2); i++) await wait(25);
  await wait(20); studio.draw();
}
/** Cancel captures that belong to a screen the person has left. */
export const newCaptures = () => ++ticket;
/** Small pictures of real frames at the given times, one after another. */
export function capture(times, width, each) {
  const mine = ticket;
  queue = queue.then(async () => {
    if (studio.playing || studio.busy) return;
    const back = studio.position;
    for (const [index, time] of times.entries()) {
      if (mine !== ticket || studio.playing || studio.busy) return;
      await settle(time); if (mine !== ticket) return;
      const shot = surface(width, width * studio.canvas.height / studio.canvas.width); shot.getContext('2d').drawImage(studio.canvas, 0, 0, shot.width, shot.height); each(shot, index);
    }
    if (mine === ticket && !studio.playing) studio.seek(back);
  }).catch(error => console.warn('Preview pictures:', error));
  return queue;
}

// One clean frame of the person, reused by every hook and colour thumbnail.
let base = null;
export const forgetBase = () => { base = null; };
export async function baseFrame() {
  const clip = studio.project.clips[0], source = clip && studio.sources.get(clip.asset); if (!source) return null;
  const key = clip.asset + ':' + studio.project.ratio; if (base?.key === key) return base;
  const w = studio.canvas.width / 2, h = studio.canvas.height / 2, time = Math.min(clip.length / 2, 1), plate = surface(w, h);
  if (source instanceof HTMLVideoElement) { studio.seek(time); for (let i = 0; i < 80 && (source.seeking || source.readyState < 2); i++) await wait(25); }
  const sw = source.videoWidth || source.naturalWidth, sh = source.videoHeight || source.naturalHeight; if (!sw) return null;
  const crop = clipFrame(w, h, sw, sh, 1); plate.getContext('2d').drawImage(source, crop.x, crop.y, crop.w, crop.h);
  let subject = null, head;
  await Promise.allSettled([studio.person.prepare(), studio.prepareHead()]);
  try { const found = studio.person.layer(source, w, h, source.currentTime || 0, crop); if (found) { subject = surface(w, h); subject.getContext('2d').drawImage(found.subject, 0, 0); const [l, t, r, b] = found.bounds; head = {x:(l + r) * w / 2, y:t * h + (b - t) * h * .16, height:(b - t) * h * .24}; } } catch {}
  try { const face = studio.trackHead(source, {id:'thumb-' + clip.id}, source.currentTime || 0, false); if (face) head = {x:crop.x + face.x * crop.w, y:crop.y + face.y * crop.h, height:face.height * crop.h}; } catch {}
  return base = {key, plate, subject, head, w, h};
}
/** Paint one hook on the person's own frame at time t. */
export function paintHook(canvas, frame, hook, t = 1.15) {
  const ctx = canvas.getContext('2d'), project = studio.project, demo = {name:project.name, brand:project.brand, ratio:project.ratio, clips:[{id:'x', start:0, length:6}], titles:project.titles, studio:{...structuredClone(project.studio), accentLocked:false, zooms:[], lines:[{...(project.studio.lines[0] || {title:project.name, card:{type:'none'}}), start:0, length:6, framing:'A', camera:'none'}]}};
  applyHook(demo, hook.id); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
  const sx = canvas.width / frame.w, scale = image => { const c = surface(canvas.width, canvas.height); c.getContext('2d').drawImage(image, 0, 0, c.width, c.height); return c; };
  const plate = scale(frame.plate), subject = frame.subject && scale(frame.subject), head = frame.head && {x:frame.head.x * sx, y:frame.head.y * sx, height:frame.head.height * sx};
  if (hook.effect) { ctx.drawImage(plate, 0, 0); try { ctx.save(); paintEffect(ctx, plate, {id:hook.effect, copy:hook.demo, secondary:plate, subject, head, echoes:subject ? [subject, subject] : null, elapsed:t, length:3, baseZoom:1, outgoing:false}); } catch {} finally { ctx.restore(); } }
  else paintFlow(ctx, {project:demo, position:t, plate, subject, head, words:wordsOf(project).filter(word => word.start < 4)});
}
export function gradeThumb(frame, id, reference) {
  const c = surface(150, 150 * frame.h / frame.w), ctx = c.getContext('2d'); ctx.drawImage(frame.plate, 0, 0, c.width, c.height);
  const grade = id === 'reference' ? reference : gradeOf(id); if (grade) paintColorGrade(ctx, {...defaultColorGrade(), ...grade}); return c;
}
export const lookName = id => looks[id]?.name || '';
