import type {Scene} from './types';
import type {FxKind} from '../primitives/Fx';
import type {CameraKind} from './camera';
import {GRADES} from '../primitives/grades';
import {HITS, type Hit, type SkillKind} from '../primitives/SkillFx';
import {placeSfx} from '../presets/helpers';
import type {PresetContext} from '../presets/types';

/**
 * The effects catalogue: every camera move, compositing trick, typography overlay, one-prompt skill and
 * film grade the engine can add on top of any style. `effectScenes` turns a list of requests into scenes,
 * picking the right layer and z (behind or in front of the cut-out subject) for each, and adds each
 * effect's sounds on the frames its picture changes (its `hits`, from the same timing the animation uses).
 */
export type EffectRequest = {effect: string; at?: number; duration?: number; params?: Record<string, unknown>};

type Build = (r: Required<Pick<EffectRequest, 'at' | 'duration'>> & {params: Record<string, unknown>}) => Partial<Scene>[];
export type EffectGroup = 'camera' | 'composite' | 'type' | 'grade' | 'skill' | 'transition';
type Def = {label: string; group: EffectGroup; build: Build; needsSubject?: boolean;
  /** One line on what it does, shown in the slash-command menu. */
  desc?: string;
  /** Sound hits in seconds from the effect's start (picture and sound share these times). */
  hits?: (params: Record<string, unknown>, duration: number) => Hit[];
  /** Default length in seconds. */
  duration?: number};

const cam = (kind: CameraKind): Build => ({params}) => [{layer: 'camera', z: 7, params: {kind, ...params}}];
/** pos: 'back' = between background and subject, 'front' = over everything, 'under' = below the background */
const fx = (kind: FxKind, pos: 'back' | 'front' | 'under' | 'plate' = 'front', extra: Record<string, unknown> = {}): Build =>
  ({params}) => [{layer: 'fx', z: pos === 'back' ? -0.5 : pos === 'plate' ? -0.9 : pos === 'under' ? -2 : 60, params: {kind, ...extra, ...params}}];
/** Background with the person removed, so moves that separate subject and background show no ghost. */
const plate = fx('solid', 'plate', {image: 'cleanplate.jpg', camera: true});
const both = (...b: Build[]): Build => (r) => b.flatMap((x) => x(r));
const skillHits = (k: SkillKind) => (params: Record<string, unknown>, d: number) => HITS[k](params as never, d);
const one = (at: number, role: Hit['role'], event: string, volume = 0.35): Hit[] => [{at, role, event, volume}];

export const EFFECTS: Record<string, Def> = {
  // Camera & motion
  orbit: {label: 'Orbit', group: 'camera', build: (r) => [...plate(r), ...cam('orbit')(r)], needsSubject: true, desc: 'The camera circles the speaker in 3D'},
  'zoom-through': {label: 'Zoom-through cut', group: 'camera', build: cam('zoom-through'), desc: 'Punch through the frame into the next shot'},
  'digital-zoom': {label: 'Digital zoom', group: 'camera', build: cam('digital-zoom'), desc: 'Smooth push-in on the speaker'},
  vertigo: {label: 'Vertigo (dolly zoom)', group: 'camera', build: (r) => [...plate(r), ...cam('vertigo')(r)], needsSubject: true, desc: 'Background stretches while the speaker holds'},
  'pull-back': {label: 'Pull-back reveal', group: 'camera', build: cam('pull-back'), desc: 'Start tight, pull back to reveal the scene'},
  'rack-focus': {label: 'Rack focus', group: 'camera', needsSubject: true, build: (r) => [...cam('rack-focus')(r), ...fx('bokeh', 'back')(r)], desc: 'Focus pulls from the background to the speaker'},
  'depth-scatter': {label: 'Depth scatter', group: 'camera', needsSubject: true, build: (r) => [...fx('depth-scatter', 'back', {half: 'back'})(r), ...fx('depth-scatter', 'front', {half: 'front'})(r)], desc: 'Words float around the speaker in depth'},
  blackout: {label: 'Blackout', group: 'camera', build: cam('blackout'), needsSubject: true, desc: 'Everything but the speaker drops to black', hits: () => one(0, 'impact', 'lights out', 0.3)},
  spotlight: {label: 'Spotlight', group: 'camera', build: fx('spotlight', 'back'), desc: 'A pool of light on the speaker, the rest dark'},
  shake: {label: 'Impact shake', group: 'camera', build: cam('shake'), desc: 'A punchy camera shake', hits: () => one(0, 'impact', 'shake', 0.4)},
  // Compositing, layout & 3D
  'green-screen': {label: 'Green screen (background replace)', group: 'composite', needsSubject: true, build: (r) => [{layer: 'camera', z: 7, params: {kind: 'hide-bg'}}, ...fx('green-screen-bg', 'under', {color: '#1d2433'})(r)], desc: 'Replace the background behind the speaker'},
  'frame-break': {label: 'Frame break', group: 'composite', needsSubject: true, build: (r) => [...fx('solid', 'under', {color: '#ece6da'})(r), ...cam('frame-break')(r)], desc: 'The speaker steps out of a framed picture'},
  phone: {label: 'Phone mockup', group: 'composite', build: (r) => [...fx('solid', 'under', {color: '#e9e4f5'})(r), {layer: 'camera', z: 70, params: {kind: 'phone', ...r.params}}], desc: 'The video plays inside a phone'},
  'video-wall': {label: 'Couch wall / video wall', group: 'composite', needsSubject: true, build: fx('video-wall', 'back'), desc: 'A wall of screens behind the speaker'},
  'ui-world': {label: 'UI world', group: 'composite', needsSubject: true, build: fx('ui-world', 'back'), desc: 'App screens fill the world behind the speaker'},
  clone: {label: 'Clone', group: 'composite', needsSubject: true, build: (r) => [...plate(r), ...fx('clone', 'back')(r)], desc: 'Copies of the speaker step out to the sides', hits: () => one(0, 'whoosh', 'clones slide out', 0.35)},
  shatter: {label: 'Shatter 3D', group: 'composite', build: fx('shatter', 'front'), desc: 'The shot breaks into 3D shards', hits: () => one(0.25, 'impact', 'shot shatters', 0.45)},
  'before-after': {label: 'Before + after', group: 'composite', build: fx('before-after', 'front'), desc: 'A slider wipes from before to after', hits: () => one(0.25, 'whoosh', 'slider sweeps', 0.3)},
  'freeze-sticker': {label: 'Freeze sticker + label', group: 'composite', needsSubject: true, build: fx('freeze-sticker', 'front'), desc: 'Freeze, cut the speaker out as a sticker, add a name tag',
    hits: () => [{at: 0, role: 'shutter', event: 'freeze', volume: 0.4}, {at: 0.35, role: 'pop', event: 'name tag in', volume: 0.3}]},
  // Typography & social overlays
  'headline-wall': {label: 'Headline wall', group: 'type', needsSubject: true, build: fx('headline-wall', 'back'), desc: 'A wall of headlines behind the speaker'},
  sticky: {label: 'Sticky text', group: 'type', build: fx('sticky', 'front'), desc: 'A label pinned to the speaker\'s head', hits: () => one(0, 'pop', 'label pins on', 0.3)},
  doodle: {label: 'Doodle boil', group: 'type', build: fx('doodle', 'front'), desc: 'Hand-drawn marks that wobble around the speaker'},
  'paper-cut': {label: 'Paper cut', group: 'type', needsSubject: true, build: (r) => [...fx('paper', 'under')(r), {layer: 'camera', z: 7, params: {kind: 'paper-cut'}}], desc: 'The speaker on torn paper shapes'},
  'glass-type': {label: 'Spatial glass type', group: 'type', build: fx('glass-type', 'front'), desc: 'A word on a floating glass pane'},
  stack: {label: 'The stack', group: 'type', build: fx('stack', 'front'), desc: 'Cards stack up and the top one shuffles',
    hits: (p) => [...Array.from({length: Math.min(5, ((p.photos as unknown[]) ?? (p.items as unknown[]) ?? [1, 2, 3, 4]).length)}, (_, i) => ({at: (i * 5) / 30, role: 'pop' as const, event: `card ${i + 1}`, volume: 0.25})),
      {at: 1.45, role: 'whoosh', event: 'top card shuffles', volume: 0.3}]},
  'scene-text': {label: 'Scene text', group: 'type', needsSubject: true, build: fx('scene-text', 'back'), desc: 'Huge text behind the speaker (text behind you)', hits: () => one(0, 'impact', 'text lands', 0.3)},
  'serif-flow': {label: 'Serif flow', group: 'type', build: fx('serif-flow', 'front'), desc: 'An elegant serif line flows in'},
  'cover-story': {label: 'Cover story', group: 'type', needsSubject: true, build: (r) => [...fx('cover-story', 'back', {half: 'back'})(r), ...fx('cover-story', 'front', {half: 'front'})(r)], desc: 'A magazine cover built around the speaker'},
  comments: {label: 'Comment bubbles', group: 'type', build: fx('comments', 'front'), desc: 'Viewer comments pop up one by one',
    hits: (p) => Array.from({length: ((p.items as unknown[]) ?? [1, 2, 3]).length}, (_, i) => ({at: i * 0.45, role: 'pop' as const, event: `comment ${i + 1}`, volume: 0.3}))},
  chips: {label: 'Chip row', group: 'type', build: fx('chips', 'front'), desc: 'A row of tag chips springs in',
    hits: (p) => Array.from({length: ((p.items as unknown[]) ?? [1, 2, 3, 4]).length}, (_, i) => ({at: (i * 4) / 30, role: 'pop' as const, event: `chip ${i + 1}`, volume: 0.22}))},
  'prompt-box': {label: 'Prompt box', group: 'type', build: fx('prompt-box', 'front'), desc: 'A prompt types itself into a chat box and sends',
    hits: (p) => { const text = String(p.text ?? 'Make a cinematic reel from my podcast');
      return [...Array.from({length: text.length}, (_, k) => ({at: (9 + (k + 1) * 1.4) / 30, role: 'click' as const, event: `key ${k + 1}`, volume: 0.14})),
        {at: (9 + text.length * 1.4 + 6) / 30, role: 'pop', event: 'sent', volume: 0.3}]; }},
  checklist: {label: 'Checklist', group: 'type', build: fx('checklist', 'front'), desc: 'Items appear and get ticked one by one',
    hits: (p) => Array.from({length: ((p.items as unknown[]) ?? [1, 2, 3, 4]).length}, (_, i) => ({at: 0.2 + i * 0.45 + 6 / 30, role: 'click' as const, event: `tick ${i + 1}`, volume: 0.35}))},
  'chart-grow': {label: 'Chart grow', group: 'type', build: fx('chart', 'front'), desc: 'A bar or line chart grows in', hits: () => one(0, 'pop', 'chart card in', 0.3)},
  // One-prompt skills from the effect reels
  'glass-widgets': {label: 'Glass widgets', group: 'skill', build: fx('glass-widgets', 'front'), hits: skillHits('glass-widgets'), duration: 3, desc: 'Frosted stat, progress and profile cards around you'},
  'glass-graph': {label: 'Liquid glass graph', group: 'skill', build: fx('glass-graph', 'front'), hits: skillHits('glass-graph'), duration: 3, desc: 'A glass card with a number that counts up and a line that climbs'},
  toggles: {label: 'UI toggles', group: 'skill', build: fx('toggles', 'front'), hits: skillHits('toggles'), duration: 2.6, desc: 'iOS-style switches flip on one by one'},
  'tier-list': {label: 'Tier list', group: 'skill', build: fx('tier-list', 'front'), hits: skillHits('tier-list'), duration: 3.2, desc: 'Rank anything: items drop into S to D rows'},
  'split-headline': {label: 'Split headline', group: 'skill', build: fx('split-headline', 'front'), hits: skillHits('split-headline'), duration: 2.5, desc: 'A headline panel slides over half the frame, one word highlighted'},
  'led-words': {label: 'LED screen words', group: 'skill', build: fx('led-words', 'front'), hits: skillHits('led-words'), desc: 'Pixel words pushed through an LED screen, one at a time'},
  'match-cut': {label: 'Text match cut', group: 'skill', build: fx('match-cut', 'front'), hits: skillHits('match-cut'), duration: 2.2, desc: 'One highlighted word holds still while the page behind it cuts'},
  'carousel-ring': {label: '3D carousel ring', group: 'skill', build: fx('carousel-ring', 'front'), hits: skillHits('carousel-ring'), duration: 2.5, desc: 'Your clips on a 3D ring that spins'},
  'stat-cards': {label: 'Proof cards', group: 'skill', build: fx('stat-cards', 'front'), hits: skillHits('stat-cards'), duration: 2.6, desc: 'Before/after or proof cards pop up beside your head'},
  'proof-cards-behind': {label: 'Proof cards behind you', group: 'skill', needsSubject: true, build: fx('stat-cards', 'back', {style: 'dark'}), hits: skillHits('stat-cards'), duration: 2.6, desc: 'Stat cards sit behind you, cut out in front of them'},
  'over-the-shoulder-zoom': {label: 'Over-the-shoulder zoom', group: 'skill', build: both(cam('digital-zoom'), fx('stat-cards', 'front')), hits: skillHits('stat-cards'), duration: 2.6, desc: 'Push in while a before and an after card appear'},
  'episode-timeline': {label: 'Episode timeline', group: 'skill', build: fx('episode-timeline', 'front'), hits: skillHits('episode-timeline'), duration: 2.5, desc: 'Red grade, EP title, REC timecode and an editor timeline'},
  'neon-word': {label: 'Neon word', group: 'skill', needsSubject: true, build: fx('neon-word', 'back'), hits: skillHits('neon-word'), desc: 'An outlined neon word glows behind you'},
  'spotlight-word': {label: 'Spotlight + neon word', group: 'skill', needsSubject: true, build: both(fx('spotlight', 'back'), fx('neon-word', 'back')), hits: skillHits('neon-word'), desc: 'The room goes dark and a neon word lights up behind you'},
  'slash-command': {label: 'Slash command typing', group: 'skill', build: fx('slash-command', 'front'), hits: skillHits('slash-command'), duration: 2.2, desc: 'A /command types in key by key, with a tap on every key'},
  'label-caption': {label: 'Two-line label', group: 'skill', build: fx('label-caption', 'front'), hits: skillHits('label-caption'), desc: 'A bold line with an italic serif line under it'},
  'card-frame': {label: 'Card frame', group: 'skill', build: fx('card-frame', 'front'), hits: skillHits('card-frame'), desc: 'Your shot in a rounded card over a blurred copy'},
  'end-grid': {label: 'End grid + CTA', group: 'skill', build: fx('end-grid', 'front'), hits: skillHits('end-grid'), duration: 3, desc: '"Comment WORD" over a grid of every effect, then your handle'},
  'freeze-frame': {label: 'Freeze-frame sticker', group: 'skill', needsSubject: true, build: fx('freeze-sticker', 'front'), duration: 2,
    hits: () => [{at: 0, role: 'shutter', event: 'freeze', volume: 0.4}, {at: 0.35, role: 'pop', event: 'name tag in', volume: 0.3}], desc: 'Freeze, cut out with a white outline, add a name tag'},
  'text-behind': {label: 'Text behind you', group: 'skill', needsSubject: true, build: fx('scene-text', 'back'), hits: () => one(0, 'impact', 'text lands', 0.35), desc: 'A huge number or word sits behind you'},
  'color-grade-wipe': {label: 'Colour grade wipe', group: 'skill', build: fx('before-after', 'front', {label: 'BEFORE', text: 'AFTER', delay: 0.45}),
    hits: (p) => one(Number(p.delay ?? 0.45) + 0.25, 'whoosh', 'slider sweeps', 0.3), duration: 2.4,
    desc: 'A slider wipes from the flat shot to the graded one'},
  // Transitions
  'dot-reveal': {label: 'Dot reveal', group: 'transition', build: fx('dot-reveal', 'front'), hits: skillHits('dot-reveal'), duration: 0.6, desc: 'Halftone dots shrink away to reveal the shot'},
  'scan-reveal': {label: 'Scan reveal', group: 'transition', build: fx('scan-reveal', 'front'), hits: skillHits('scan-reveal'), duration: 0.6, desc: 'A light line scans down, sharpening the shot'},
  // Film grades
  ...Object.fromEntries(Object.entries(GRADES).map(([id, g]) => [`grade:${id}`, {label: `${g.label} grade`, group: 'grade' as const,
    build: () => [{layer: 'grade', z: 90, params: {id}}], desc: `${g.label} film look`}])),
};

export const listEffects = () => Object.entries(EFFECTS).map(([id, d]) => ({id, label: d.label, group: d.group, needsSubject: !!d.needsSubject, desc: d.desc ?? '', duration: d.duration ?? 2.5,
  sounds: d.hits ? d.hits({}, d.duration ?? 2.5).length : 0}));
export const effectsNeedSubject = (reqs: EffectRequest[] = []) => reqs.some((r) => EFFECTS[r.effect]?.needsSubject);
/** Params each skill reads (shown in the slash menu and the MCP schema hints). */
const PARAMS: Record<string, string> = {
  'glass-widgets': 'stat, statLabel, name, handle, pill, pillAccent', 'glass-graph': 'label, value, suffix, from', toggles: 'items (list of labels)',
  'tier-list': 'label, items [{text, tier S-D}]', 'split-headline': 'lines (list), mark (word to highlight), handle', 'led-words': 'words (list) or text',
  'match-cut': 'word, count', 'carousel-ring': 'clips or photos', 'stat-cards': 'items [{label, text, sub}]', 'proof-cards-behind': 'items [{label, text, sub}]',
  'over-the-shoulder-zoom': 'items [{label, text, sub}]', 'episode-timeline': 'text (episode title), sub', 'neon-word': 'text, color', 'spotlight-word': 'text, color',
  'slash-command': 'text (the /command typed)', 'label-caption': 'text, sub (italic serif line)', 'card-frame': 'radius', 'end-grid': 'text, word, sub, handle, count',
  'freeze-frame': 'label (name tag)', 'text-behind': 'text, y', 'color-grade-wipe': 'label, text', 'dot-reveal': '', 'scan-reveal': '',
  'scene-text': 'text', sticky: 'text', 'glass-type': 'text', 'prompt-box': 'text', checklist: 'items (list)', comments: 'items (list)', chips: 'items (list)', stack: 'photos or items',
  'before-after': 'label, text', 'freeze-sticker': 'label', 'headline-wall': 'items (list)', 'serif-flow': 'text', 'cover-story': 'text', 'chart-grow': 'items',
};
/** Every effect as a slash skill: what the studio's / menu and the MCP list. */
export const skillCatalog = () => Object.entries(EFFECTS).map(([id, d]) => ({
  id, slash: `/${id.replace(/^grade:/, 'grade-')}`, label: d.label, group: d.group, desc: d.desc ?? '', duration: d.duration ?? 2.5,
  needsSubject: !!d.needsSubject, params: PARAMS[id] ?? '',
  hits: (d.hits ? d.hits({}, d.duration ?? 2.5) : []).map((h) => ({at: Math.round(h.at * 1000) / 1000, role: h.role, event: h.event})),
}));

/** The sound hits an effect plays, in seconds from its start. */
export const effectHits = (id: string, params: Record<string, unknown> = {}, duration?: number) => {
  const d = EFFECTS[id];
  return d?.hits ? d.hits(params, duration ?? d.duration ?? 2.5) : [];
};

/** Turn requests into scenes. `subjectZ` is the cut-out's z so 'back' pieces land just behind it. With `sound`, each effect's hits become SFX scenes. */
export function effectScenes(reqs: EffectRequest[], opts: {fps: number; durationInFrames: number; subjectZ: number; preset: string;
  sound?: Pick<PresetContext, 'sfx' | 'sfxTiming'> | null}): Scene[] {
  const out: Scene[] = [];
  let n = 0;
  reqs.forEach((r, i) => {
    const def = EFFECTS[r.effect];
    if (!def) throw new Error(`unknown effect "${r.effect}"`);
    const at = Math.max(0, r.at ?? 0);
    const duration = r.duration ?? def.duration ?? (def.group === 'grade' ? opts.durationInFrames / opts.fps - at : 2.5);
    const s = Math.min(opts.durationInFrames - 1, Math.round(at * opts.fps));
    const e = Math.min(opts.durationInFrames, Math.max(s + 1, Math.round((at + duration) * opts.fps)));
    def.build({at, duration, params: r.params ?? {}}).forEach((p, k) => {
      const z = p.z === -0.5 ? opts.subjectZ - 0.5 : p.z === -0.9 ? opts.subjectZ - 0.9 : p.z ?? 60;
      out.push({id: `fx-${i}-${r.effect.replace(/[^\w-]/g, '_')}-${k}`, layer: p.layer!, z, preset: opts.preset, startFrame: s, endFrame: e, params: p.params ?? {}});
    });
    if (opts.sound && def.hits && r.params?.sfx !== false) {
      // The effect starts on frame s: its animation's clock starts there, so its hits are measured from s, not from `at`.
      const t0 = s / opts.fps;
      for (const h of def.hits(r.params ?? {}, duration)) {
        if (h.at > duration) continue;
        const cue = placeSfx(opts.sound, h.role, t0 + h.at, h.volume ?? 0.35, 1000 + n++, `${r.effect}: ${h.event}`);
        if (cue) out.push({id: `fx-${i}-sfx-${cue.role}-${n}`, layer: 'sfx', z: 100, preset: opts.preset, startFrame: Math.round(cue.startSec * opts.fps),
          endFrame: Math.min(opts.durationInFrames, Math.round(cue.startSec * opts.fps) + opts.fps * 3), params: cue.params});
      }
    }
  });
  return out;
}
