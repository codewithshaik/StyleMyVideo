// Project-file operations for the MCP server. Each function takes a Style My Video
// project (the same object the editor saves), changes it the way the matching editor
// control does, and returns a short description of what changed. Nothing here touches
// media: steps that need the footage itself (transcription, onset or silence analysis,
// person matte, rendering) stay in the editor, and these tools only set them up.
import {exportProject, parseProject, applyBrand, defaultBrand} from '../public/project-io.js';
import {createLayer, defaultLayout} from '../public/layers.js';
import {presetStyle, defaultTextStyle} from '../public/kinetic.js';
import {setKey} from '../public/keyframes.js';
import {defaultMask} from '../public/masks.js';
import {defaultColorGrade,filmGrades} from '../public/color.js';
import {lookDefaults} from '../public/clipfx.js';
import {builtInTemplates, applyTemplate} from '../public/templates.js';
import {planAutoCut, frameLooks} from '../public/autocut.js';
import {soundCue, hitCue, cueHit, placeCueHit, editorialSequence, planReel} from '../public/motion.js';
import {syncSounds} from '../public/qa.js';
import {snapItems} from '../public/audio-analysis.js';
import {cutSilences,remapItems} from '../public/silence.js';
import {setTransformKeyframe, interpolateTransform, normalizeTransform} from '../public/compositing.js';

const fps = 30;
const frame = value => Math.round(Math.max(0, Number(value) || 0) * fps) / fps;
const uid = () => globalThis.crypto.randomUUID();
const round = value => Math.round(value * 1000) / 1000;
const fail = message => { throw new Error(message); };

export const gradePresets = {
  ...Object.fromEntries(filmGrades.map(([name,grade])=>[name,()=>({...grade})])),
  neutral: () => defaultColorGrade(),
  warm: () => ({...defaultColorGrade(), temperature:.24, contrast:1.08, saturation:.96, liftColor:'#ffd6a1', liftTint:.18}),
  teal: () => ({...defaultColorGrade(), contrast:1.12, saturation:1.08, liftColor:'#80d8d0', liftTint:.24, gainColor:'#ffd4a1', gainTint:.08}),
  night: () => ({...defaultColorGrade(), exposure:-.38, temperature:-.28, saturation:.84, contrast:1.12, gamma:1.08}),
  mono: () => ({...defaultColorGrade(), saturation:0, contrast:1.08}),
};

// The editor's "Quick looks" buttons, as layer type + overrides.
export const quickLooks = {
  'face-brackets':['hud', {style:'brackets', color:'#ffd84a', length:2}],
  'tracker-box':['hud', {style:'box-handles', color:'#ffffff', readout:false, length:2}],
  'outro-card':['outro', {}],
  'glow-burst':['shape', {shape:'burst', w:.5, fill:'#ffd84a', z:'behind', x:.5, y:.4}],
  'red-underline':['shape', {shape:'line', w:.5, h:.012, fill:'#ff2d3d', y:.62}],
  'exclamation':['shape', {shape:'bang', w:.12, h:.14, fill:'#ff8a1f', x:.25, y:.35}],
  'phone-pip':['video', {frame:'phone', w:.42, h:.62, y:.52}],
  'polaroid':['image', {frame:'polaroid', w:.28, rotation:-6, x:.28, y:.66}],
  'film-grain':['fx', {fx:'grain', amount:.5, length:30, start:0}],
  'vignette':['fx', {fx:'vignette', amount:.55, length:30, start:0}],
  'light-leak':['fx', {fx:'light-leak', amount:.6}],
  'dip-to-black':['fx', {fx:'dim', amount:1, length:.4, enter:{preset:'fade', duration:.2}, exit:{preset:'fade', duration:.2}}],
  'white-flash':['fx', {fx:'flash', color:'#ffffff', amount:.9, length:.25, enter:{preset:'none'}, exit:{preset:'none'}}],
  'letterbox':['fx', {fx:'letterbox', amount:1, length:30, start:0}],
};

// ---------- loading and saving ----------

export function newProject({name = 'Untitled project', ratio = '9:16'} = {}) {
  return {name:String(name).slice(0, 120), ratio, clips:[], titles:[], sounds:[], layers:[]};
}

export function loadProject(input) {
  if (input === undefined || input === null || input === '') fail('Pass the project: the .smv.json file contents, or the object from styleMyVideo.getProject().');
  const project = parseProject(input);
  project.sounds ||= []; project.layers ||= []; project.titles ||= [];
  return project;
}

export function projectFile(project) { return JSON.parse(exportProject(project)); }

export const duration = project => Math.max(0,
  ...project.clips.map(item => item.start + item.length),
  ...project.titles.map(item => item.start + item.length),
  ...(project.sounds || []).map(item => item.start + item.length),
  ...(project.layers || []).map(item => item.start + item.length));

export function summarize(project) {
  const media = new Map();
  for (const item of [...project.clips, ...(project.sounds || []).filter(cue => cue.asset), ...(project.layers || []).filter(layer => layer.asset)]) {
    if (item.asset) media.set(item.asset, item.assetName || media.get(item.asset) || null);
  }
  const span = item => ({start:round(item.start), length:round(item.length)});
  return {
    name:project.name, ratio:project.ratio, duration:round(duration(project)),
    settings:{safeZone:project.safeZone || 'none', safeAvoid:Boolean(project.safeAvoid), master:project.master || 'natural', style:project.style || null,
      captionKit:project.captionKit?.preset || (project.captionKit ? 'custom' : null), layout:project.layout?.type || 'none', deliver:project.deliver || null,
      brand:project.brand || null, onsets:(project.onsets || []).length, tempo:project.tempo || null},
    clips:project.clips.map((clip, index) => ({id:clip.id, index, asset:clip.asset, assetName:clip.assetName || null, ...span(clip), offset:round(clip.offset || 0),
      ...(clip.speed && clip.speed !== 1 ? {speed:clip.speed} : {}), ...(clip.freeze ? {freeze:true} : {}),
      ...(clip.effect ? {effect:clip.effect} : {}), ...(clip.looks?.length ? {looks:clip.looks.map(look => look.id)} : {}),
      ...(clip.transition?.type && clip.transition.type !== 'none' ? {transition:clip.transition.type} : {}),
      ...(clip.grade ? {graded:true} : {}), ...(clip.mask?.shape && clip.mask.shape !== 'none' ? {mask:clip.mask.shape} : {}),
      ...(clip.person ? {personIsolated:true} : {}), ...(clip.headMode && clip.headMode !== 'off' ? {headMode:clip.headMode} : {}),
      ...(clip.frameStyle ? {frameStyle:clip.frameStyle} : {}), ...(clip.muteSource ? {muted:true} : {})})),
    titles:project.titles.map(cue => ({id:cue.id, kind:cue.caption ? 'caption' : cue.motion ? 'motion' : cue.frame ? 'frame' : 'title', ...span(cue),
      text:cue.text, ...(cue.motion ? {motion:cue.motion} : {}), ...(cue.frame ? {frame:cue.frame} : {}), ...(cue.captionStyle ? {captionStyle:cue.captionStyle} : {}), ...(cue.kit ? {ownStyle:true} : {})})),
    layers:(project.layers || []).map(layer => ({id:layer.id, type:layer.type, name:layer.name, ...span(layer), z:layer.z,
      ...(layer.text ? {text:layer.text} : {}), ...(layer.fx ? {fx:layer.fx} : {}), ...(layer.shape ? {shape:layer.shape} : {}), ...(layer.asset ? {asset:layer.asset} : {})})),
    sounds:(project.sounds || []).map(cue => ({id:cue.id, sound:cue.sound, ...span(cue), ...(cue.asset ? {} : {heardAt:Math.round(cueHit(cue) * 1000) / 1000}), gain:cue.gain, ...(cue.asset ? {asset:cue.asset, assetName:cue.assetName || null} : {}), ...(cue.muted ? {muted:true} : {})})),
    ...((project.effectSkills || []).length ? {effectSkills:project.effectSkills.map(item => ({id:item.id, effect:item.effect, at:item.at, duration:item.duration, sounds:(item.hits || []).length}))} : {}),
    media:[...media].map(([id, name]) => ({id, name})),
  };
}

// ---------- shared finders ----------

const findClip = (project, id) => project.clips.find(clip => clip.id === id) || fail(`No clip with id "${id}". Call inspect_project to see clip ids.`);
const findTitle = (project, id) => project.titles.find(cue => cue.id === id) || fail(`No title or caption with id "${id}".`);
const findLayer = (project, id) => project.layers.find(layer => layer.id === id) || fail(`No layer with id "${id}".`);
const findSound = (project, id) => project.sounds.find(cue => cue.id === id) || fail(`No sound cue with id "${id}".`);
function targetClips(project, clipId) {
  if (!project.clips.length) fail('The project has no clips yet. Add media with edit_timeline first.');
  if (!clipId || clipId === 'all') return project.clips;
  return [findClip(project, clipId)];
}
const clean = object => Object.fromEntries(Object.entries(object || {}).filter(([, value]) => value !== undefined));

// Clips sit on one magnetic track, as in the editor: in order, no overlaps.
function pack(project, {closeGaps = false} = {}) {
  project.clips.sort((a, b) => a.start - b.start);
  let cursor = 0;
  for (const clip of project.clips) {
    clip.start = frame(closeGaps ? cursor : Math.max(cursor, clip.start));
    clip.length = Math.max(1 / fps, frame(clip.length));
    cursor = clip.start + clip.length;
  }
}
const speedOf = clip => Math.min(8, Math.max(.1, Number(clip.speed) || 1));
const sourceRoom = clip => clip.freeze ? 300 : Number.isFinite(clip.sourceDuration) ? Math.max(.1, (clip.sourceDuration - (clip.offset || 0)) / speedOf(clip)) : 300;

// ---------- timeline ----------

export function editTimeline(project, args) {
  const {action} = args;
  if (action === 'add_media') {
    const kind = args.kind || 'video';
    const length = frame(args.duration ?? (kind === 'image' ? 3 : 5));
    if (!args.assetId) fail('add_media needs assetId: the media id from the editor (styleMyVideo.assets()) or a new id you will import under assetName.');
    if (kind === 'audio') {
      const cue = {id:uid(), sound:'file', asset:args.assetId, ...(args.assetName ? {assetName:args.assetName} : {}), start:frame(args.at ?? 0), length:Math.max(.1, length), gain:.8};
      project.sounds.push(cue);
      return `Added ${args.assetName || 'audio'} to the sound lane at ${cue.start}s.`;
    }
    const at = frame(args.at ?? duration({...project, titles:[], sounds:[], layers:[]}));
    const inside = project.clips.find(clip => at > clip.start + .01 && at < clip.start + clip.length - .01);
    if (inside) splitClip(project, inside, at);
    for (const clip of project.clips) if (clip.start >= at - 1e-6) clip.start = frame(clip.start + length);
    const clip = {id:uid(), asset:args.assetId, ...(args.assetName ? {assetName:args.assetName} : {}), start:at, length, offset:frame(args.sourceIn ?? 0),
      ...(kind === 'video' && args.duration ? {sourceDuration:Number(args.duration)} : {})};
    project.clips.push(clip); pack(project);
    return `Added ${args.assetName || kind} as clip ${clip.id} at ${clip.start}s (${length}s).`;
  }
  const clip = findClip(project, args.clipId);
  switch (action) {
    case 'split': {
      const at = frame(args.at ?? clip.start + clip.length / 2);
      if (at - clip.start < .1 || clip.start + clip.length - at < .1) fail('Split point must be at least 0.1s inside the clip.');
      const right = splitClip(project, clip, at);
      return `Split clip at ${at}s. New right-hand clip: ${right.id}.`;
    }
    case 'set_duration': case 'trim_end': {
      const length = Math.max(.1, Math.min(sourceRoom(clip), Number(args.length ?? clip.length + (args.delta || 0))));
      const change = frame(length) - clip.length;
      for (const other of project.clips) if (other !== clip && other.start >= clip.start + clip.length - 1e-6) other.start = frame(other.start + change);
      clip.length = frame(length); pack(project);
      return `Clip is now ${clip.length}s; later clips rippled ${round(change)}s.`;
    }
    case 'set_source_in': case 'trim_start': {
      const delta = args.delta ?? (Number(args.offset) - (clip.offset || 0));
      const next = Math.max(0, (clip.offset || 0) + delta);
      const used = next - (clip.offset || 0);
      if (used >= clip.length - .1) fail('That would trim away the whole clip.');
      clip.offset = frame(next); clip.length = frame(clip.length - used / speedOf(clip));
      for (const other of project.clips) if (other.start > clip.start + 1e-6) other.start = frame(other.start - used / speedOf(clip));
      pack(project);
      return `Source in point is now ${clip.offset}s; clip length ${clip.length}s.`;
    }
    case 'move': {
      const others = project.clips.filter(item => item !== clip);
      const index = Math.max(0, Math.min(others.length, Math.round(args.index ?? others.length)));
      others.splice(index, 0, clip);
      let cursor = 0;
      for (const item of others) { item.start = frame(cursor); cursor += item.length; }
      project.clips = others;
      return `Moved clip to position ${index + 1} of ${others.length}.`;
    }
    case 'duplicate': {
      const copy = {...structuredClone(clip), id:uid(), start:clip.start + clip.length};
      for (const other of project.clips) if (other.start >= copy.start - 1e-6) other.start = frame(other.start + clip.length);
      project.clips.push(copy); pack(project);
      return `Duplicated clip as ${copy.id} right after the original.`;
    }
    case 'remove': {
      project.clips = project.clips.filter(item => item !== clip);
      for (const other of project.clips) if (other.start >= clip.start + clip.length - 1e-6) other.start = frame(other.start - clip.length);
      pack(project);
      return 'Removed the clip and closed the gap.';
    }
    case 'set_speed': {
      const speed = Number(args.speed);
      if (![.25, .5, .75, 1, 1.25, 1.5, 2, 3, 4].includes(speed)) fail('speed must be one of 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4.');
      const length = Math.max(.1, clip.length * speedOf(clip) / speed);
      clip.speed = speed;
      return editTimeline(project, {action:'set_duration', clipId:clip.id, length}).replace('Clip is now', `Speed ${speed}×. Clip is now`);
    }
    case 'freeze': clip.freeze = args.enabled !== false; return clip.freeze ? 'Clip now holds its first frame.' : 'Clip plays normally.';
    case 'mute': clip.muteSource = args.enabled !== false; return clip.muteSource ? 'Clip audio muted.' : 'Clip audio unmuted.';
    default: fail(`Unknown timeline action "${action}".`);
  }
}
function splitClip(project, clip, at) {
  const cut = frame(at) - clip.start;
  const right = {...structuredClone(clip), id:uid(), start:frame(at), length:frame(clip.length - cut), offset:frame((clip.offset || 0) + cut * speedOf(clip))};
  delete right.transition;
  clip.length = frame(cut);
  project.clips.push(right); pack(project);
  return right;
}

// ---------- clip look: effects, looks, transitions, masks, transform, color ----------

export function editClipLook(project, args) {
  const clips = targetClips(project, args.clipId);
  const done = [];
  for (const clip of clips) {
    if (args.effect !== undefined) { clip.effect = args.effect; delete clip.effectText; delete clip.effectBackground; delete clip.effectStart; delete clip.effectDuration; delete clip.effectWord; }
    if (args.effectText !== undefined) clip.effectText = args.effectText;
    if (args.effectBackground !== undefined) clip.effectBackground = args.effectBackground;
    if(args.effectStart!==undefined){if(args.effectStart>=clip.length)fail('Effect start is outside the clip.');clip.effectStart=args.effectStart;}
    if(args.effectDuration!==undefined)clip.effectDuration=args.effectDuration;
    if(args.effectWord!==undefined){if(clip.effect!=='blackout')fail('Word triggers require Blackout.');clip.effectWord=args.effectWord.trim();}
    if (args.looks) {
      clip.looks = args.looks.map(look => ({amount:.5, ...lookDefaults[look.id], ...clean(look)}));
      if (!clip.looks.length) delete clip.looks;
    }
    if(args.stackLook){
      const {id,enabled=true,...props}=args.stackLook;
      const existing=(clip.looks||[]).find(look=>look.id===id);
      if(enabled){if(existing)Object.assign(existing,clean(props));else (clip.looks||=[]).push({id,amount:.5,...lookDefaults[id],...clean(props)});}
      else clip.looks=(clip.looks||[]).filter(look=>look.id!==id);
      if(!clip.looks?.length)delete clip.looks;
    }
    if (args.transition && project.clips.indexOf(clip) > 0) clip.transition = {duration:.4, ...clip.transition, ...clean(args.transition)};
    if (args.mask) clip.mask = {...defaultMask, ...clip.mask, ...clean(args.mask)};
    if (args.transform) clip.transform = {...clip.transform, ...normalizeTransform({...clip.transform, ...args.transform}), ...(args.transform.blend ? {blend:args.transform.blend} : {})};
    if (args.transformKeyframe) {
      const {time = 0, ease, ...value} = args.transformKeyframe;
      setTransformKeyframe(clip, time, normalizeTransform({...interpolateTransform(clip, time), ...value}), ease);
    }
    if (args.clearTransformKeyframes) delete clip.transformKeyframes;
    if (args.gradePreset) clip.grade = gradePresets[args.gradePreset]();
    if(args.lutId!==undefined){clip.grade={...defaultColorGrade(),...clip.grade,lutId:args.lutId||undefined,lutName:args.lutName};}
    if (args.grade) clip.grade = {...defaultColorGrade(), ...clip.grade, ...clean(args.grade)};
    if (args.resetGrade) delete clip.grade;
    if (args.frameStyle !== undefined) clip.frameStyle = args.frameStyle;
    if (args.frameBackground !== undefined) clip.frameBackground = args.frameBackground;
  }
  for (const key of ['effect','effectText','effectBackground','effectStart','effectDuration','effectWord', 'looks','stackLook', 'transition', 'mask', 'transform', 'transformKeyframe', 'clearTransformKeyframes','gradePreset', 'grade','lutId','lutName', 'resetGrade', 'frameStyle','frameBackground']) if (args[key] !== undefined) done.push(key);
  if (!done.length) fail('Nothing to change: pass at least one of effect, looks, transition, mask, transform, transformKeyframe, gradePreset, grade, frameStyle.');
  return `Updated ${done.join(', ')} on ${clips.length} clip${clips.length === 1 ? '' : 's'}.`;
}

// ---------- person, background and head tracking ----------

export function editPerson(project, args) {
  const clips = targetClips(project, args.clipId);
  for (const clip of clips) {
    if (args.isolatePerson !== undefined) clip.person = args.isolatePerson;
    if (args.circleBehindPerson !== undefined) clip.personCircle = args.circleBehindPerson;
    if (args.textBehindPerson !== undefined) clip.personText = args.textBehindPerson ? 'back' : 'front';
    if (args.background !== undefined) clip.personBackdrop = args.background === 'original' ? '' : args.background;
    if (args.backgroundColor) clip.personBackdropColor = args.backgroundColor;
    if (args.backgroundBlur !== undefined) clip.personBlur = args.backgroundBlur;
    if (args.silhouette !== undefined) clip.personFill = args.silhouette;
    if (args.silhouetteColor) clip.personFillColor = args.silhouetteColor;
    if (args.matteTransition) clip.personTransitionStyle = args.matteTransition;
    if (args.matteTransitionLength !== undefined) clip.personTransition = args.matteTransitionLength;
    if (args.headTracking) clip.headMode = args.headTracking;
    if (args.lockZoom !== undefined) clip.headZoom = args.lockZoom;
    if (args.headAnchor) clip.headAnchor = args.headAnchor;
    if (args.subtitlePosition) clip.captionSide = args.subtitlePosition;
    if (args.subtitleAnimation) {
      clip.captionStyle = args.subtitleAnimation;
      if (args.subtitleAnimation === 'halo') {
        if (!clip.headMode || clip.headMode === 'off') clip.headMode = 'captions';
        for (const cue of project.titles) if (cue.caption && cue.start >= clip.start && cue.start < clip.start + clip.length) cue.captionStyle = 'halo';
      }
    }
    if (args.halo) clip.halo = {...clip.halo, ...clean(args.halo)};
  }
  const notes = [];
  if (clips.some(clip => clip.person)) notes.push('The person matte is computed in the editor when the project opens.');
  if (clips.some(clip => clip.headMode && clip.headMode !== 'off')) notes.push('Head tracking finds the face in the editor; use "Pick face in preview" there to choose a different person.');
  return `Updated person and tracking settings on ${clips.length} clip${clips.length === 1 ? '' : 's'}. ${notes.join(' ')}`.trim();
}

// ---------- titles, motion text, frame cards and captions ----------

export function editText(project, args) {
  const {action} = args;
  const at = frame(args.start ?? 0);
  switch (action) {
    case 'add_title': {
      const cue = {id:uid(), text:args.text || 'Your title', start:at, length:args.length ?? 3, color:args.color || '#ffffff'};
      project.titles.push(cue); return `Added title ${cue.id}.`;
    }
    case 'add_motion_text': {
      const cue = {id:uid(), motion:args.motion || 'tunnel', text:args.text || 'YOUR HEADLINE', color:args.color || '#fff3e5', start:at, length:args.length ?? 2};
      project.titles.push(cue); return `Added ${cue.motion} motion text ${cue.id}. Use | in text for line breaks.`;
    }
    case 'add_frame_card': {
      const look = frameLooks.find(([id]) => id === (args.frame || 'full')) || fail(`Unknown frame design "${args.frame}".`);
      const cue = {id:uid(), frame:look[0], text:look[1], transition:args.frameTransition || 'cut', color:'#fff', start:at, length:args.length ?? 3};
      project.titles.push(cue); return `Added ${look[1]} frame card ${cue.id}.`;
    }
    case 'add_captions': {
      const cues = (args.captions || []).map(item => captionCue(item));
      if (!cues.length) fail('add_captions needs captions: [{text, start, length, words?}].');
      if (args.replaceExisting) project.titles = project.titles.filter(cue => !cue.caption);
      project.titles.push(...cues); return `Added ${cues.length} caption${cues.length === 1 ? '' : 's'}.`;
    }
    case 'captions_from_text': {
      const words = String(args.text || '').split(/\s+/).filter(Boolean);
      if (!words.length) fail('captions_from_text needs text.');
      const end = args.length ? at + args.length : at + words.length / (args.wordsPerSecond || 2.6);
      const per = (end - at) / words.length, size = Math.max(1, Math.min(8, args.wordsPerCaption || 4));
      const cues = [];
      for (let i = 0; i < words.length; i += size) {
        const batch = words.slice(i, i + size);
        cues.push(captionCue({text:batch.join(' '), start:at + i * per, length:batch.length * per, words:batch.map((text, j) => ({text, start:j * per}))}));
      }
      if (args.replaceExisting) project.titles = project.titles.filter(cue => !cue.caption);
      project.titles.push(...cues);
      return `Added ${cues.length} evenly timed captions. For exact word timing, run Transcribe timeline in the editor.`;
    }
    case 'import_srt': {
      const cues = parseSrt(args.srt || '');
      if (!cues.length || cues.length > 2000) fail('Pass srt text with 1 to 2,000 valid cues.');
      project.titles = project.titles.filter(cue => !cue.caption).concat(cues);
      return `Imported ${cues.length} captions from SRT.`;
    }
    case 'set_word_timing': {
      const cue = findTitle(project, args.titleId);
      cue.words = normaliseWords(args.words || [], cue.length); cue.text = cue.words.map(word => word.text).join(' ');
      return `Updated timing for ${cue.words.length} words.`;
    }
    case 'update': {
      const cue = findTitle(project, args.titleId);
      if (args.text !== undefined) { cue.text = args.text; delete cue.words; }
      for (const key of ['color', 'motion', 'captionStyle']) if (args[key] !== undefined) cue[key] = args[key];
      if (args.frame) { const look = frameLooks.find(([id]) => id === args.frame) || fail(`Unknown frame design "${args.frame}".`); cue.frame = look[0]; cue.text = look[1]; }
      if (args.frameTransition) cue.transition = args.frameTransition;
      if (args.start !== undefined) cue.start = frame(args.start);
      if (args.length !== undefined) cue.length = Math.max(.05, args.length);
      if (args.preset) cue.kit = {...presetStyle(args.preset), y:cue.kit?.y ?? project.captionKit?.y ?? .78};
      if (args.style) cue.kit = {...(cue.kit || {...defaultTextStyle, y:.78}), ...clean(args.style)};
      if (args.removeOwnStyle) delete cue.kit;
      return `Updated ${cue.caption ? 'caption' : 'title'} ${cue.id}.`;
    }
    case 'remove': { findTitle(project, args.titleId); project.titles = project.titles.filter(cue => cue.id !== args.titleId); return 'Removed it.'; }
    case 'clear_captions': { const before = project.titles.length; project.titles = project.titles.filter(cue => !cue.caption); return `Removed ${before - project.titles.length} captions.`; }
    case 'set_subtitle_style': {
      if (args.preset === 'classic') { delete project.captionKit; return 'Captions use the classic per-clip animations.'; }
      if (args.preset) project.captionKit = {...presetStyle(args.preset), preset:args.preset, y:project.captionKit?.y ?? .78};
      if (args.style) { project.captionKit = {...(project.captionKit || {...defaultTextStyle, y:.78}), ...clean(args.style)}; delete project.captionKit.preset; }
      if (!args.preset && !args.style) fail('set_subtitle_style needs preset or style.');
      return 'Subtitle style updated for every caption without a style of its own.';
    }
    default: fail(`Unknown text action "${action}".`);
  }
}
function captionCue(item) {
  const length = Math.max(.1, Number(item.length) || 1);
  const words = item.words?.length ? normaliseWords(item.words, length) : undefined;
  return {id:uid(), start:frame(item.start), length, text:String(item.text || words?.map(word => word.text).join(' ') || '').slice(0, 240), color:item.color || '#ffffff', caption:true, ...(words ? {words} : {})};
}
function parseSrt(text) {
  const stamp = '(\\d{2}):(\\d{2}):(\\d{2})[,.](\\d{3})';
  const timing = new RegExp('^' + stamp + ' +--> +' + stamp);
  const seconds = parts => parts[0] * 3600 + parts[1] * 60 + Number(parts[2]) + parts[3] / 1000;
  const cues = [];
  for (const pair of String(text).replace(/\r/g, '').trim().split(/\n[ \t]*\n/)) {
    const lines = pair.split('\n');
    const index = lines.findIndex(line => timing.test(line));
    if (index < 0) continue;
    const match = lines[index].match(timing);
    const start = seconds(match.slice(1, 5)), end = seconds(match.slice(5, 9));
    const body = lines.slice(index + 1).join(' ').replace(/<[^>]*>/g, '').trim().slice(0, 240);
    if (body && end > start) cues.push({id:uid(), start, length:end - start, text:body, color:'#ffffff', caption:true});
  }
  return cues;
}
// Same rule as the editor's word timing panel.
export function normaliseWords(words, length) {
  const out = words.filter(w => String(w.text || '').trim()).map(w => ({...w, text:String(w.text).trim(), start:Math.round(Math.min(Math.max(0, Number(w.start) || 0), Math.max(0, length - .04)) * 100) / 100}));
  out.sort((a, b) => a.start - b.start);
  for (let i = 1; i < out.length; i++) if (out[i].start < out[i - 1].start + .04) out[i].start = Math.round((out[i - 1].start + .04) * 100) / 100;
  return out;
}

// ---------- graphic layers ----------

export function editLayers(project, args) {
  const {action} = args;
  if (action === 'add' || action === 'add_quick_look') {
    let type = args.type, overrides = {...clean(args.props)};
    if (action === 'add_quick_look') {
      const look = quickLooks[args.quickLook] || fail(`Unknown quick look "${args.quickLook}".`);
      [type, overrides] = [look[0], {...look[1], ...overrides}];
      // Full-length looks (grain, vignette, letterbox) cover the edit instead of stretching it to 30 s.
      if (look[1].length === 30 && duration(project) > 0 && args.length === undefined) overrides.length = duration(project);
    }
    if (!type) fail('add needs type.');
    if (type === 'text' && args.textPreset) overrides = {style:presetStyle(args.textPreset), ...overrides};
    const layer = createLayer(type, frame(args.start ?? overrides.start ?? 0), overrides);
    if (args.length) layer.length = args.length;
    project.layers.push(layer);
    return `Added ${layer.name || type} layer ${layer.id}.`;
  }
  const layer = findLayer(project, args.layerId);
  switch (action) {
    case 'update': {
      const props = clean(args.props);
      if (props.style && layer.style && typeof layer.style === 'object') props.style = {...layer.style, ...props.style};
      if (props.enter) props.enter = {...layer.enter, ...props.enter};
      if (props.exit) props.exit = {...layer.exit, ...props.exit};
      if (props.mask) props.mask = {...defaultMask, w:.5, h:.5, ...layer.mask, ...props.mask};
      if (props.text !== undefined) delete layer.words;
      if (args.textPreset) props.style = presetStyle(args.textPreset);
      Object.assign(layer, props);
      if (args.start !== undefined) layer.start = frame(args.start);
      if (args.length !== undefined) layer.length = Math.max(.05, args.length);
      return `Updated layer ${layer.id}.`;
    }
    case 'keyframe': {
      layer.tracks ||= {};
      const time = Math.max(0, Number(args.time) || 0);
      const values = clean(args.props);
      if (!Object.keys(values).length) fail('keyframe needs props with one or more of x, y, scale, rotation, opacity, blur.');
      for (const [key, value] of Object.entries(values)) {
        if (!['x', 'y', 'scale', 'rotation', 'opacity', 'blur'].includes(key)) fail(`"${key}" cannot be keyframed.`);
        setKey(layer.tracks, key, time, value, args.ease || 'easeInOut');
      }
      return `Keyframed ${Object.keys(values).join(', ')} at ${time}s into the layer.`;
    }
    case 'clear_keyframes': layer.tracks = {}; return 'Keyframes cleared.';
    case 'duplicate': { const copy = {...structuredClone(layer), id:uid(), start:layer.start + layer.length}; project.layers.push(copy); return `Duplicated as ${copy.id}.`; }
    case 'remove': project.layers = project.layers.filter(item => item !== layer); return 'Layer removed.';
    default: fail(`Unknown layer action "${action}".`);
  }
}

// ---------- sound, mix and beat sync ----------

export function editAudio(project, args) {
  const {action} = args;
  switch (action) {
    case 'add_sfx': {
      // `start` is when the sound is HEARD: its attack (or a whoosh's peak) lands there, so it plays on the frame you see.
      const sound = args.sound || 'whoosh';
      const anchor = args.anchorId ? {anchor:{id:args.anchorId, ...(Number.isInteger(args.word) ? {word:args.word} : {})}} : {};
      const cue = hitCue(sound, frame(args.start ?? 0), anchor);
      if (args.gain !== undefined) cue.gain = args.gain;
      project.sounds.push(cue);
      if (args.anchorId) syncSounds(project);
      return `Added ${cue.sound} sound cue ${cue.id}, heard at ${round(cueHit(cue))}s.`;
    }
    case 'update_sound': {
      const cue = findSound(project, args.soundId);
      for (const key of ['gain', 'pan', 'fadeIn', 'fadeOut', 'duck', 'duckLevel', 'muted', 'length']) if (args[key] !== undefined) cue[key] = args[key];
      if (args.sound) cue.sound = args.sound;
      if (args.start !== undefined) { if (cue.asset) cue.start = frame(args.start); else placeCueHit(cue, frame(args.start)); }
      return `Updated sound ${cue.id}.`;
    }
    case 'remove_sound': findSound(project, args.soundId); project.sounds = project.sounds.filter(cue => cue.id !== args.soundId); return 'Sound removed.';
    case 'clip_audio': {
      const clips = targetClips(project, args.clipId);
      for (const clip of clips) for (const key of ['volume', 'pan']) if (args[key] !== undefined) clip[key] = args[key];
      for (const clip of clips) if (args.muted !== undefined) clip.muteSource = args.muted;
      return `Updated source audio on ${clips.length} clip${clips.length === 1 ? '' : 's'}.`;
    }
    case 'set_master': project.master = args.master || 'natural'; return `Master loudness: ${project.master}.`;
    case 'outro_sting': {
      const end = duration(project); if (!end) fail('Add something to the timeline first.');
      const outro = project.layers.find(layer => layer.type === 'outro');
      const at = Math.max(0, outro ? outro.start : end - 1.6);
      for (const cue of project.sounds) if (cue.asset && cue.start < at && cue.start + cue.length > at - .35) { cue.length = Math.max(.2, at - .35 - cue.start); cue.fadeOut = Math.max(cue.fadeOut || 0, .3); }
      project.sounds = [...project.sounds.filter(cue => !cue.outroSting), hitCue('sting', at, {outroSting:true})];
      return `Outro sting at ${round(at)}s; music fades out before it.`;
    }
    case 'set_onsets': {
      project.onsets = [...(args.onsets || [])].filter(Number.isFinite).sort((a, b) => a - b);
      if (args.tempo) project.tempo = args.tempo;
      return `Stored ${project.onsets.length} beat onsets.`;
    }
    case 'snap_to_onsets': {
      if (!project.onsets?.length) fail('No onsets yet: run Detect audio onsets in the editor, or pass them with set_onsets.');
      let moved = snapItems([...project.titles, ...project.layers], project.onsets, args.window ?? .18);
      // sounds snap by when they are heard, not by where their file starts
      for (const cue of project.sounds.filter(item => !item.asset)) {
        const hit = cueHit(cue), onset = project.onsets.reduce((best, x) => Math.abs(x - hit) < Math.abs(best - hit) ? x : best, Infinity);
        if (Math.abs(onset - hit) <= (args.window ?? .18) && Math.abs(onset - hit) > 1e-3) { placeCueHit(cue, onset); moved++; }
      }
      return `${moved} items snapped to the nearest onset.`;
    }
    case 'sfx_on_onsets': {
      if (!project.onsets?.length) fail('No onsets yet.');
      project.sounds = [...project.sounds.filter(cue => !cue.onset), ...project.onsets.map(time => ({...hitCue(args.sound || 'pop', time), onset:true, gain:.18}))];
      return `Added a ${args.sound || 'pop'} on ${project.onsets.length} onsets.`;
    }
    case 'sync_sounds': {
      const moved = syncSounds(project, {window:args.window ?? .25});
      return moved ? `${moved} sound${moved === 1 ? '' : 's'} moved so ${moved === 1 ? 'it is' : 'they are'} heard on the frame of ${moved === 1 ? 'its' : 'their'} caption, title, effect or cut.` : 'Every sound is already heard on its picture event.';
    }
    case 'sfx_on_captions': {
      // a tap (or any sound) on every caption as it lands, tied to that caption so it follows it when moved
      const sound = args.sound || 'tick';
      const captions = project.titles.filter(cue => cue.caption || cue.motion);
      project.sounds = [...project.sounds.filter(cue => !cue.captionSound), ...captions.map(cue => hitCue(sound, cue.start, {anchor:{id:cue.id}, captionSound:true, gain:args.gain ?? .16}))];
      return `A ${sound} on each of ${captions.length} captions and titles, heard on the frame each one lands.`;
    }
    case 'flash_on_onsets': {
      if (!project.onsets?.length) fail('No onsets yet.');
      project.layers = [...project.layers.filter(layer => !layer.onset), ...project.onsets.map(time => ({...createLayer('fx', time, {name:'Flash', fx:'flash', color:'#ffffff', amount:.55, length:.12, z:'top', enter:{preset:'none'}, exit:{preset:'none'}}), onset:true}))];
      return `Added a white flash on ${project.onsets.length} onsets.`;
    }
    case 'clear_onsets': delete project.onsets; delete project.tempo; return 'Onsets cleared.';
    case 'cut_silences': {
      const inputs=args.silences||[];
      if(!inputs.length)fail('Supply source-time silence ranges or analyze audio first.');
      const ranges=new Map();
      for(const {assetId,start,end} of inputs){
        if(end<=start)fail('Silence end must be greater than start.');
        if(!project.clips.some(clip=>clip.asset===assetId))fail('Unknown asset '+assetId);
        const list=ranges.get(assetId)||[];list.push({start,end});ranges.set(assetId,list);
      }
      const result=cutSilences(project.clips,ranges,{makeId:uid});
      if(result.removed<.05)return 'No silences long enough to cut.';
      project.clips=result.clips;project.titles=remapItems(project.titles,result.map);project.layers=remapItems(project.layers,result.map);
      project.sounds=[...project.sounds.filter(cue=>cue.asset),...remapItems(project.sounds.filter(cue=>!cue.asset),result.map)];
      delete project.onsets;delete project.tempo;
      return 'Removed '+result.removed.toFixed(2)+' seconds of silence.';
    }
    case 'silence_settings': project.silence = {threshold:-38, minSilence:.45, padding:.08, ...project.silence, ...clean({threshold:args.threshold, minSilence:args.minSilence, padding:args.padding})}; return 'Silence-removal settings saved. Run "Find and remove silences" in the editor to cut.';
    default: fail(`Unknown audio action "${action}".`);
  }
}

// ---------- whole-project styling ----------

export function applyStyle(project, args) {
  switch (args.action) {
    case 'auto_edit': {
      if (!project.clips.length) fail('Add clips before building an automatic edit.');
      const plan = planAutoCut(project, args.look || 'kinetic', {tracking:args.tracking !== false, sounds:args.sounds !== false, variation:Boolean(args.variation)});
      Object.assign(project, plan);
      const captions = project.titles.filter(cue => cue.caption).length;
      return `Automatic edit "${args.look || 'kinetic'}" applied: ${plan.titles.filter(cue => cue.autoFrame).length} frame cues, ${plan.sounds.filter(cue => cue.autoSound).length} sound cues.${captions ? '' : ' No captions yet, so subtitle styling had nothing to style: add captions first or run Transcribe in the editor.'}`;
    }
    case 'template': {
      const template = builtInTemplates.find(item => item.id === args.templateId) || fail(`Unknown template "${args.templateId}".`);
      if (!project.clips.length) fail('Add clips before applying a style template.');
      applyTemplate(project, template);
      return `${template.name} applied.`;
    }
    case 'brand': {
      const count = applyBrand(project, {...defaultBrand, ...project.brand, ...clean(args.brand)});
      return count ? `Brand applied to ${count} parts of the edit.` : 'Brand saved; add captions, text or an outro for it to style.';
    }
    case 'layout': {
      project.layout = {...defaultLayout, ...project.layout, ...clean(args.layout)};
      return `Layout set to ${project.layout.type}.`;
    }
    case 'interview_motion': {
      const sequence = editorialSequence(Boolean(args.referenceCopy));
      project.ratio = '9:16';
      project.clips = project.clips.map(clip => ({...clip, person:true, personText:'back'}));
      project.titles = project.titles.filter(cue => !cue.motion).concat(sequence.titles);
      project.sounds = sequence.sounds;
      return `Interview motion applied: ${sequence.titles.length} motion beats and ${sequence.sounds.length} sound cues.`;
    }
    case 'reel_from_script': {
      const plan = planReel(args.script || '', {platform:args.platform, wordsPerSecond:args.wordsPerSecond, addSoundCues:args.sounds !== false});
      project.titles = project.titles.filter(cue => !cue.motion).concat(plan.titles);
      project.sounds = [...project.sounds.filter(cue => cue.asset), ...plan.sounds];
      return `Script laid out as ${plan.beatCount} motion beats over ${plan.totalDuration}s.`;
    }
    default: fail(`Unknown style action "${args.action}".`);
  }
}

export function editSettings(project, args) {
  if (args.name !== undefined) project.name = String(args.name).trim().slice(0, 80) || 'Untitled project';
  if (args.ratio) project.ratio = args.ratio;
  if (args.safeZone) { project.safeZone = args.safeZone; if (args.safeZone !== 'none' && project.safeAvoid === undefined) project.safeAvoid = true; }
  if (args.safeAvoid !== undefined) project.safeAvoid = args.safeAvoid;
  if (args.whisperModel) project.whisperModel = args.whisperModel;
  if (args.deliver) project.deliver = {format:'mp4', resolution:'timeline', fps:30, bitrate:12000000, audio:true, ...project.deliver, ...clean(args.deliver)};
  return 'Project settings updated.';
}
