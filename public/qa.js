// Frame-by-frame QA for a Style My Video project, with an auto-fix loop and a final report.
// It walks every frame of the edit (30 fps) and checks what each frame shows and plays: picture
// coverage, caption collisions, reading speed, text and graphics placement, cut and SFX timing
// against the beat, audio stacking and loudness settings. Fixable problems are re-edited and the
// whole edit is checked again, until it is clean or nothing more can be fixed automatically.
// Pixel checks (exposure, contrast of text on the actual footage) need the rendered frames: the
// motion engine's `npm run review` and the editor's scopes cover those.
import {safeZones} from './safezones.js';
import {effects as clipEffects} from './effects.js';
import {filmGrades} from './color.js';
import {transitionKinds} from './transitions.js';
import {motionStyles, soundStyles, cueHit, placeCueHit} from './motion.js';

const effectIds = new Set(clipEffects.map(item => item.id)), filmNames = new Set(filmGrades.map(([name]) => name));
const transitionIds = new Set(transitionKinds.map(([id]) => id)), motionIds = new Set(motionStyles.map(([id]) => id)), soundIds = new Set([...soundStyles.map(([id]) => id), 'file']);

export const FPS = 30;
const toFrame = seconds => Math.round(seconds * FPS);
const toSeconds = frames => Math.round(frames / FPS * 1000) / 1000;
export const timecode = seconds => {
  const total = Math.max(0, Math.round(seconds * FPS)), f = total % FPS, s = Math.floor(total / FPS) % 60, m = Math.floor(total / FPS / 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
};
const end = item => item.start + item.length;
const isCaption = cue => Boolean(cue.caption);
const isMotion = cue => Boolean(cue.motion);
const isTitle = cue => !cue.caption && !cue.frame && !cue.autoFrame;
const hitSounds = new Set(['whoosh', 'swoosh', 'hit', 'boom', 'impact', 'glitch', 'shutter', 'pop', 'tick']);

// Every check: id, what it protects, how bad, and an optional fix that edits the project in place.
export const checks = [
  {id:'picture_gap', label:'Every frame has picture', severity:'error'},
  {id:'sliver_clip', label:'No clips shorter than 3 frames', severity:'error'},
  {id:'caption_overlap', label:'One caption on screen at a time', severity:'error'},
  {id:'title_overlap', label:'Motion titles do not collide', severity:'warning'},
  {id:'caption_speed', label:'Captions readable (≤ 17 characters a second)', severity:'warning'},
  {id:'caption_short', label:'Captions stay at least 0.4 s', severity:'warning'},
  {id:'past_end', label:'Nothing runs past the last frame of picture', severity:'warning'},
  {id:'safe_zone', label:'Captions avoid the platform UI', severity:'warning'},
  {id:'offscreen', label:'Graphics stay on screen', severity:'warning'},
  {id:'cut_on_beat', label:'Cuts land exactly on a beat', severity:'warning'},
  {id:'hit_on_beat', label:'Text pops and hit sounds land exactly on a beat', severity:'warning'},
  {id:'sfx_stack', label:'No more than 2 sound effects start on one frame', severity:'warning'},
  {id:'sfx_sync', label:'Every sound effect is heard on the frame of the caption, title, effect or cut it belongs to', severity:'warning'},
  {id:'flash_stack', label:'No stacked flashes', severity:'warning'},
  {id:'effect_valid', label:'Every clip effect exists and draws', severity:'error'},
  {id:'effect_fit', label:'Every effect fits inside its clip', severity:'warning'},
  {id:'transition_valid', label:'Every transition exists', severity:'error'},
  {id:'transition_fit', label:'Transitions are shorter than the clips they join', severity:'warning'},
  {id:'grade_valid', label:'Every film grade is a known look', severity:'warning'},
  {id:'motion_valid', label:'Every motion graphic exists', severity:'error'},
  {id:'sfx_valid', label:'Every sound effect exists', severity:'error'},
  {id:'loudness', label:'Master loudness set for the platform', severity:'info'},
  {id:'no_picture', label:'The edit has picture', severity:'error'},
];

// Beat helpers: onsets snapped to the frame grid, and the nearest one to a time.
const beatFrames = project => [...new Set((project.onsets || []).filter(Number.isFinite).map(toFrame))].sort((a, b) => a - b);
function nearest(frames, value) {
  let best = null;
  for (const item of frames) if (best === null || Math.abs(item - value) < Math.abs(best - value)) best = item;
  return best;
}

// One pass over the whole edit. Returns a list of issues; each fixable one carries fix().
export function inspect(project, {beatWindow = .25} = {}) {
  const issues = [];
  const add = (check, message, at, length, fix) => issues.push({check, severity:checks.find(item => item.id === check).severity, message,
    at:toSeconds(toFrame(at)), timecode:timecode(at), frames:Math.max(1, toFrame(length || 0)), ...(fix ? {fix} : {})});
  const clips = [...project.clips].sort((a, b) => a.start - b.start);
  if (!clips.length) { add('no_picture', 'The project has no clips. Add video or images first.', 0, 0); return {issues, frames:0}; }
  const lastPicture = Math.max(...clips.map(end)), totalFrames = toFrame(lastPicture);

  // --- Per-frame scan: what is on screen and what starts on each frame.
  const covered = new Uint8Array(totalFrames), captionsOn = new Uint8Array(totalFrames), sfxStarts = new Uint8Array(totalFrames + 1), flashOn = new Uint8Array(totalFrames);
  for (const clip of clips) for (let f = toFrame(clip.start); f < Math.min(totalFrames, toFrame(end(clip))); f++) covered[f] = 1;
  for (const cue of project.titles.filter(isCaption)) for (let f = Math.max(0, toFrame(cue.start)); f < Math.min(totalFrames, toFrame(end(cue))); f++) captionsOn[f]++;
  for (const cue of project.sounds || []) if (!cue.asset) { const f = toFrame(cue.start); if (f <= totalFrames) sfxStarts[f]++; }
  for (const layer of project.layers || []) if (layer.fx === 'flash') for (let f = Math.max(0, toFrame(layer.start)); f < Math.min(totalFrames, toFrame(end(layer))); f++) flashOn[f]++;
  const runs = (array, test) => {
    const out = []; let from = -1;
    for (let f = 0; f <= array.length; f++) {
      const hit = f < array.length && test(array[f]);
      if (hit && from < 0) from = f;
      if (!hit && from >= 0) { out.push([from, f]); from = -1; }
    }
    return out;
  };
  for (const [from, to] of runs(covered, value => !value)) {
    add('picture_gap', `${to - from} frame${to - from === 1 ? '' : 's'} with no picture (black).`, from / FPS, (to - from) / FPS, () => closeGaps(project));
  }
  for (const [from, to] of runs(captionsOn, value => value > 1)) {
    add('caption_overlap', `Two captions on screen together for ${to - from} frames.`, from / FPS, (to - from) / FPS, () => separateCaptions(project));
  }
  for (const [from, to] of runs(flashOn, value => value > 1)) add('flash_stack', 'Flashes stack on top of each other.', from / FPS, (to - from) / FPS, () => thinFlashes(project));
  sfxStarts.forEach((count, f) => { if (count > 2) add('sfx_stack', `${count} sound effects start on the same frame.`, f / FPS, 1 / FPS, () => thinSfx(project)); });

  // --- Per-item checks.
  for (const clip of clips) if (clip.length < 3 / FPS) add('sliver_clip', `A ${toFrame(clip.length)}-frame sliver of clip.`, clip.start, clip.length, () => removeSlivers(project));
  const captions = project.titles.filter(isCaption).sort((a, b) => a.start - b.start);
  captions.forEach((cue, index) => {
    const chars = String(cue.text || '').replace(/\|/g, ' ').trim().length, next = captions[index + 1];
    const room = (next ? next.start : lastPicture) - cue.start;
    if (cue.length < .4) add('caption_short', `Caption "${short(cue.text)}" is on for only ${toFrame(cue.length)} frames.`, cue.start, cue.length, room >= .4 ? () => { cue.length = Math.min(room, .6); } : undefined);
    const needed = chars / 17;
    if (chars && cue.length < needed - 1 / FPS) {
      // Lengthen into free time first, then borrow from the next caption if it can spare it.
      const nextNeeds = next ? Math.max(.4, String(next.text || '').replace(/\|/g, ' ').trim().length / 17) : 0;
      const spare = next ? Math.max(0, end(next) - next.start - nextNeeds) : 0;
      const target = Math.min(needed, room + spare);
      add('caption_speed', `Caption "${short(cue.text)}" needs ${needed.toFixed(1)} s to read, has ${cue.length.toFixed(1)} s.`, cue.start, cue.length,
        target > cue.length + 1 / FPS ? () => {
          cue.length = toSeconds(Math.ceil(target * FPS));
          if (next && end(cue) > next.start) { const shift = end(cue) - next.start; next.start = end(cue); next.length = Math.max(1 / FPS, next.length - shift); }
        } : undefined);
    }
  });
  const motionTitles = project.titles.filter(cue => isTitle(cue) && !isCaption(cue)).sort((a, b) => a.start - b.start);
  motionTitles.forEach((cue, index) => {
    const next = motionTitles[index + 1];
    if (next && end(cue) > next.start + 1e-6) add('title_overlap', `Titles "${short(cue.text)}" and "${short(next.text)}" overlap.`, next.start, end(cue) - next.start, () => { cue.length = Math.max(1 / FPS, next.start - cue.start); });
  });
  for (const item of [...project.titles, ...(project.layers || []), ...(project.sounds || []).filter(cue => !cue.asset)]) {
    if (item.start >= lastPicture - 1e-6) add('past_end', `${kind(item)} starts after the picture ends.`, item.start, item.length, () => { removeItem(project, item); });
    else if (end(item) > lastPicture + 1e-6 && !item.outroSting) add('past_end', `${kind(item)} runs ${(end(item) - lastPicture).toFixed(2)} s past the end.`, lastPicture, end(item) - lastPicture, () => { item.length = lastPicture - item.start; });
  }
  if (project.ratio === '9:16' && captions.length) {
    if (!project.safeZone || project.safeZone === 'none') add('safe_zone', 'Vertical video without platform safe zones: captions can sit under the app buttons.', 0, lastPicture, () => { project.safeZone = 'reels'; project.safeAvoid = true; });
    else if (!project.safeAvoid) add('safe_zone', 'Safe zones are shown but captions are not kept out of them.', 0, lastPicture, () => { project.safeAvoid = true; });
  }
  for (const layer of project.layers || []) {
    const x = layer.x ?? .5, y = layer.y ?? .5, w = layer.w ?? 0, h = layer.h ?? 0;
    if (layer.type !== 'fx' && (x - w / 2 < -.02 || x + w / 2 > 1.02 || y - h / 2 < -.02 || y + h / 2 > 1.02)) {
      add('offscreen', `${layer.name || layer.type} layer is partly off screen.`, layer.start, layer.length, () => {
        layer.x = Math.min(1 - w / 2, Math.max(w / 2, x)); layer.y = Math.min(1 - h / 2, Math.max(h / 2, y));
      });
    }
  }

  // --- Every effect, transition, grade, motion graphic and sound effect is real and fits.
  clips.forEach((clip, index) => {
    if (clip.effect && !effectIds.has(clip.effect)) add('effect_valid', `Clip ${index + 1} uses an effect "${clip.effect}" the editor cannot draw.`, clip.start, clip.length, () => { delete clip.effect; delete clip.effectText; });
    if (clip.effect && effectIds.has(clip.effect)) {
      const start = clip.effectStart || 0, length = clip.effectDuration || clip.length - start;
      if (start >= clip.length || start + length > clip.length + 1e-6) add('effect_fit', `The ${clip.effect} effect on clip ${index + 1} runs past the clip.`, clip.start + start, length, () => {
        clip.effectStart = Math.min(start, Math.max(0, clip.length - .5)); clip.effectDuration = Math.max(.3, clip.length - clip.effectStart); });
      else if (length < .45) add('effect_fit', `The ${clip.effect} effect on clip ${index + 1} is on for only ${toFrame(length)} frames.`, clip.start + start, length,
        clip.length - start >= .45 ? () => { clip.effectDuration = Math.min(clip.length - start, .8); } : undefined);
    }
    const type = clip.transition?.type;
    if (type && type !== 'none') {
      if (!transitionIds.has(type)) add('transition_valid', `Transition "${type}" into clip ${index + 1} does not exist.`, clip.start, .1, () => { delete clip.transition; });
      else if (index === 0) add('transition_fit', 'The first clip has a transition with nothing before it.', 0, .1, () => { delete clip.transition; });
      else {
        const limit = Math.min(clips[index - 1].length, clip.length) / 2, duration = clip.transition.duration ?? .4;
        if (duration > limit + 1e-6) add('transition_fit', `The ${type} transition (${duration.toFixed(2)} s) is longer than half the clips it joins.`, clip.start, duration, () => { clip.transition.duration = Math.max(1 / FPS, toSeconds(Math.floor(limit * FPS))); });
      }
    }
    if (clip.grade?.film && !filmNames.has(clip.grade.film)) add('grade_valid', `Clip ${index + 1} names an unknown film grade "${clip.grade.film}".`, clip.start, clip.length, () => { delete clip.grade.film; });
  });
  for (const cue of project.titles) if (cue.motion && !motionIds.has(cue.motion)) add('motion_valid', `Motion graphic "${cue.motion}" does not exist.`, cue.start, cue.length, () => { delete cue.motion; });
  for (const cue of project.sounds || []) if (!cue.asset && cue.sound && !soundIds.has(cue.sound)) add('sfx_valid', `Sound effect "${cue.sound}" does not exist.`, cue.start, cue.length, () => { removeItem(project, cue); });

  // --- Beat timing: every cut and every hit within the window of a beat must sit exactly on it.
  const beats = beatFrames(project), windowFrames = Math.round(beatWindow * FPS);
  if (beats.length) {
    clips.slice(1).forEach(clip => {
      const at = toFrame(clip.start), beat = nearest(beats, at);
      if (beat !== null && beat !== at && Math.abs(beat - at) <= windowFrames) add('cut_on_beat', `Cut is ${Math.abs(beat - at)} frame${Math.abs(beat - at) === 1 ? '' : 's'} ${beat > at ? 'early' : 'late'}.`, clip.start, 1 / FPS, () => snapCuts(project, beatWindow));
    });
    const hits = [...project.titles.filter(cue => isMotion(cue) || cue.pop), ...(project.layers || []).filter(layer => layer.onset || layer.fx === 'flash'), ...(project.sounds || []).filter(cue => !cue.asset && hitSounds.has(cue.sound))];
    for (const item of hits) {
      const at = toFrame(item.sound ? cueHit(item) : item.start), beat = nearest(beats, at);
      if (beat !== null && beat !== at && Math.abs(beat - at) <= windowFrames) add('hit_on_beat', `${kind(item)} is ${Math.abs(beat - at)} frame${Math.abs(beat - at) === 1 ? '' : 's'} off the beat.`, item.start, 1 / FPS, () => snapHits(project, beatWindow));
    }
  }
  // --- Sound sync: each sound effect is heard on the frame its picture event happens.
  for (const row of soundSync(project)) {
    const off = Math.round((row.hit - row.target) * FPS);
    add('sfx_sync', `${kind(row.cue)} is heard ${Math.abs(off)} frame${Math.abs(off) === 1 ? '' : 's'} ${off > 0 ? 'after' : 'before'} the ${row.what} it belongs to.`, row.target, 1 / FPS, () => syncSounds(project));
  }
  if (!project.master || project.master === 'off') add('loudness', 'No master loudness: the mix is not normalised for social playback.', 0, lastPicture, () => { project.master = project.ratio === '16:9' ? 'natural' : 'punchy'; });
  return {issues, frames:totalFrames};
}

// ---------- sound sync ----------
// Every picture moment a sound can belong to: a title or caption landing, each caption word, a graphic
// layer appearing, a cut, a clip effect starting, an engine effect skill and each of its own hits.
export function soundEvents(project) {
  const events = [];
  for (const cue of project.titles || []) {
    events.push({at:cue.start, id:cue.id, what:cue.caption ? 'caption' : 'title'});
    (cue.words || []).forEach((word, index) => { if (index && Number.isFinite(word.start)) events.push({at:cue.start + word.start, id:cue.id, word:index, what:'caption word'}); });
  }
  for (const layer of project.layers || []) events.push({at:layer.start, id:layer.id, what:'graphic'});
  [...(project.clips || [])].sort((a, b) => a.start - b.start).forEach((clip, index) => {
    if (index) events.push({at:clip.start, id:clip.id, what:'cut'});
    if (clip.effect) events.push({at:clip.start + (clip.effectStart || 0), id:clip.id, what:'effect'});
  });
  for (const skill of project.effectSkills || []) {
    events.push({at:skill.at, id:skill.id, what:'effect'});
    for (const hit of skill.hits || []) events.push({at:skill.at + hit.at, id:skill.id, what:hit.event || 'effect'});
  }
  return events.filter(event => Number.isFinite(event.at)).sort((a, b) => a.at - b.at);
}
function anchorTime(project, anchor) {
  if (!anchor?.id) return null;
  const title = (project.titles || []).find(cue => cue.id === anchor.id);
  if (title) return anchor.word >= 0 && title.words?.[anchor.word] ? title.start + title.words[anchor.word].start : title.start;
  const layer = (project.layers || []).find(item => item.id === anchor.id);
  if (layer) return layer.start;
  const clip = (project.clips || []).find(item => item.id === anchor.id);
  if (clip) return clip.start + (anchor.effect ? clip.effectStart || 0 : 0);
  const skill = (project.effectSkills || []).find(item => item.id === anchor.id);
  if (skill) return skill.at + (anchor.hit ?? 0);
  return null;
}
// Sound cues that are not heard on their event: anchored cues against their item, the rest against the
// nearest picture event within `window` seconds. A cue already heard on a beat stays there.
export function soundSync(project, {window = .25} = {}) {
  const events = soundEvents(project), beats = beatFrames(project), rows = [];
  for (const cue of project.sounds || []) {
    if (cue.asset || !cue.sound || cue.outroSting || cue.free) continue;
    const hit = cueHit(cue);
    let target = anchorTime(project, cue.anchor), what = 'item';
    if (target === null) {
      if (beats.includes(toFrame(hit))) continue;
      let best = null;
      for (const event of events) if (Math.abs(event.at - hit) <= window && (!best || Math.abs(event.at - hit) < Math.abs(best.at - hit))) best = event;
      if (!best) continue;
      target = best.at; what = best.what;
    } else what = (project.titles || []).find(item => item.id === cue.anchor.id)?.caption ? 'caption' : 'item';
    if (Math.abs(target - hit) > .5 / FPS + 1e-3) rows.push({cue, hit, target, what});
  }
  return rows;
}
/** Move every out-of-sync sound so it is heard on its event. Returns how many moved. */
export function syncSounds(project, options) {
  const rows = soundSync(project, options);
  for (const {cue, target} of rows) placeCueHit(cue, target);
  return rows.length;
}

// ---------- fixes ----------
function closeGaps(project) {
  project.clips.sort((a, b) => a.start - b.start);
  let cursor = 0;
  for (const clip of project.clips) { clip.start = cursor; cursor = toSeconds(toFrame(cursor + clip.length)); }
}
function removeSlivers(project) {
  project.clips = project.clips.filter(clip => clip.length >= 3 / FPS);
  closeGaps(project);
}
function separateCaptions(project) {
  const captions = project.titles.filter(isCaption).sort((a, b) => a.start - b.start);
  for (let i = 0; i < captions.length - 1; i++) if (end(captions[i]) > captions[i + 1].start) captions[i].length = Math.max(1 / FPS, captions[i + 1].start - captions[i].start);
}
function thinFlashes(project) {
  const flashes = project.layers.filter(layer => layer.fx === 'flash').sort((a, b) => a.start - b.start);
  let last = -1;
  const keep = new Set();
  for (const flash of flashes) if (flash.start >= last) { keep.add(flash); last = end(flash); }
  project.layers = project.layers.filter(layer => layer.fx !== 'flash' || keep.has(layer));
}
function thinSfx(project) {
  const byFrame = new Map();
  for (const cue of project.sounds.filter(item => !item.asset)) { const f = toFrame(cue.start); byFrame.set(f, [...(byFrame.get(f) || []), cue]); }
  const drop = new Set();
  for (const cues of byFrame.values()) if (cues.length > 2) cues.sort((a, b) => (b.gain ?? 1) - (a.gain ?? 1)).slice(2).forEach(cue => drop.add(cue));
  project.sounds = project.sounds.filter(cue => !drop.has(cue));
}
// Move each cut onto its beat by trimming the clip before it, then ripple the rest.
export function snapCuts(project, beatWindow = .25) {
  const beats = beatFrames(project), windowFrames = Math.round(beatWindow * FPS);
  const clips = [...project.clips].sort((a, b) => a.start - b.start);
  let moved = 0;
  for (let i = 1; i < clips.length; i++) {
    const prev = clips[i - 1], at = toFrame(prev.start + prev.length), beat = nearest(beats.filter(item => item > toFrame(prev.start) + 2), at);
    if (beat === null || beat === at || Math.abs(beat - at) > windowFrames) { clips[i].start = toSeconds(at); continue; }
    prev.length = toSeconds(beat - toFrame(prev.start));
    clips[i].start = toSeconds(beat);
    moved++;
  }
  for (let i = 1; i < clips.length; i++) clips[i].start = toSeconds(toFrame(clips[i - 1].start + clips[i - 1].length));
  project.clips = clips;
  return moved;
}
export function snapHits(project, beatWindow = .25) {
  const beats = beatFrames(project), windowFrames = Math.round(beatWindow * FPS);
  let moved = 0;
  const items = [...project.titles.filter(cue => isMotion(cue) || cue.pop), ...project.layers.filter(layer => layer.onset || layer.fx === 'flash'), ...project.sounds.filter(cue => !cue.asset && hitSounds.has(cue.sound))];
  for (const item of items) {
    // a sound is moved so it is HEARD on the beat (its attack, or a whoosh's peak), not so its file starts there
    const at = toFrame(item.sound ? cueHit(item) : item.start), beat = nearest(beats, at);
    if (beat !== null && beat !== at && Math.abs(beat - at) <= windowFrames) {
      if (item.sound) placeCueHit(item, toSeconds(beat));
      else item.start = toSeconds(beat);
      moved++;
    }
  }
  return moved;
}
function removeItem(project, item) {
  project.titles = project.titles.filter(cue => cue !== item);
  project.layers = project.layers.filter(layer => layer !== item);
  project.sounds = project.sounds.filter(cue => cue !== item);
}
const short = text => { const value = String(text || '').replace(/\|/g, ' ').trim(); return value.length > 28 ? value.slice(0, 27) + '…' : value; };
const kind = item => item.sound ? `${item.sound} sound` : item.type ? `${item.name || item.type} layer` : item.caption ? `Caption "${short(item.text)}"` : `Title "${short(item.text)}"`;

// Check, fix, check again: up to maxPasses, stopping when clean or when no fix changes anything.
export function qaLoop(project, {maxPasses = 5, fix = true, beatWindow = .25} = {}) {
  const passes = [], fixed = [];
  let result = inspect(project, {beatWindow});
  for (let pass = 1; pass <= maxPasses; pass++) {
    const fixable = result.issues.filter(issue => issue.fix);
    passes.push({pass, framesChecked:result.frames, issues:result.issues.length, errors:result.issues.filter(issue => issue.severity === 'error').length, fixable:fixable.length});
    if (!fix || !fixable.length) break;
    const done = new Set();
    for (const issue of fixable) {
      const key = issue.check + (['picture_gap', 'caption_overlap', 'flash_stack', 'sfx_stack', 'sliver_clip', 'cut_on_beat', 'hit_on_beat'].includes(issue.check) ? '' : issue.at + issue.message);
      if (!done.has(key)) { issue.fix(); done.add(key); }
      fixed.push({pass, check:issue.check, at:issue.at, timecode:issue.timecode, message:issue.message});
    }
    result = inspect(project, {beatWindow});
  }
  const remaining = result.issues.map(({fix, ...issue}) => issue);
  const errors = remaining.filter(issue => issue.severity === 'error').length, warnings = remaining.filter(issue => issue.severity === 'warning').length;
  const status = errors ? 'blocked' : warnings ? 'needs review' : 'clean';
  return {
    format:'style-my-video-qa-report', version:1, status,
    score:Math.max(0, 100 - errors * 25 - warnings * 5 - remaining.filter(issue => issue.severity === 'info').length),
    fps:FPS, framesChecked:result.frames, duration:toSeconds(result.frames), passes, fixed, remaining,
    checks:checks.map(check => ({...check, passed:!remaining.some(issue => issue.check === check.id)})),
    beats:{count:(project.onsets || []).length, tempo:project.tempo || null},
    inventory:inventory(project),
    notPixelChecked:'Exposure, colour and text contrast on the real footage are checked on rendered frames: the editor scopes, or render_with_motion_engine, which measures beat sync per frame and loudness on the rendered MP4.',
  };
}

// What the edit uses, so the report can show every effect, transition, grade, motion graphic and sound it checked.
export function inventory(project) {
  const clips = [...project.clips].sort((a, b) => a.start - b.start);
  const at = item => ({at:toSeconds(toFrame(item.start)), timecode:timecode(item.start)});
  return {
    cuts:clips.slice(1).map(clip => ({...at(clip), onBeat:(project.onsets || []).some(beat => toFrame(beat) === toFrame(clip.start))})),
    effects:clips.filter(clip => clip.effect).map(clip => ({...at({start:clip.start + (clip.effectStart || 0)}), effect:clip.effect, text:clip.effectText || null})),
    transitions:clips.filter(clip => clip.transition?.type && clip.transition.type !== 'none').map(clip => ({...at(clip), type:clip.transition.type, duration:clip.transition.duration ?? .4})),
    grades:[...new Set(clips.map(clip => clip.grade?.film).filter(Boolean))],
    motion:project.titles.filter(cue => cue.motion).map(cue => ({...at(cue), motion:cue.motion})),
    sfx:(project.sounds || []).filter(cue => !cue.asset).map(cue => ({...at(cue), sound:cue.sound})),
    captions:project.titles.filter(cue => cue.caption).length,
  };
}

// A short readable report for chat.
export function reportText(report) {
  const lines = [`QA ${report.status.toUpperCase()} · score ${report.score}/100 · ${report.framesChecked} frames checked at ${report.fps} fps in ${report.passes.length} pass${report.passes.length === 1 ? '' : 'es'}.`];
  const inv = report.inventory;
  if (inv) lines.push(`Checked ${inv.cuts.length} cuts, ${inv.effects.length} effects, ${inv.transitions.length} transitions, ${inv.grades.length} film grades, ${inv.motion.length} motion graphics, ${inv.sfx.length} sound effects, ${inv.captions} captions.`);
  if (report.fixed.length) lines.push(`Fixed ${report.fixed.length}: ${[...new Set(report.fixed.map(item => item.check))].join(', ')}.`);
  if (report.remaining.length) lines.push('Still to review:', ...report.remaining.slice(0, 12).map(issue => `- ${issue.timecode} ${issue.severity}: ${issue.message}`));
  else lines.push('Every check passed.');
  return lines.join('\n');
}
