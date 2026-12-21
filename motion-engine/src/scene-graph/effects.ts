import type {Scene} from './types';
import type {FxKind} from '../primitives/Fx';
import type {CameraKind} from './camera';
import {GRADES} from '../primitives/grades';

/**
 * The effects catalogue: every camera move, compositing trick, typography overlay and film grade
 * the engine can add on top of any style. `effectScenes` turns a list of requests into scenes,
 * picking the right layer and z (behind or in front of the cut-out subject) for each.
 */
export type EffectRequest = {effect: string; at?: number; duration?: number; params?: Record<string, unknown>};

type Def = {label: string; group: 'camera' | 'composite' | 'type' | 'grade'; build: (r: Required<Pick<EffectRequest, 'at' | 'duration'>> & {params: Record<string, unknown>}) => Partial<Scene>[]; needsSubject?: boolean};

const cam = (kind: CameraKind): Def['build'] => ({params}) => [{layer: 'camera', z: 7, params: {kind, ...params}}];
/** pos: 'back' = between background and subject, 'front' = over everything, 'under' = below the background */
const fx = (kind: FxKind, pos: 'back' | 'front' | 'under' | 'plate' = 'front', extra: Record<string, unknown> = {}): Def['build'] =>
  ({params}) => [{layer: 'fx', z: pos === 'back' ? -0.5 : pos === 'plate' ? -0.9 : pos === 'under' ? -2 : 60, params: {kind, ...extra, ...params}}];
/** Background with the person removed, so moves that separate subject and background show no ghost. */
const plate = fx('solid', 'plate', {image: 'cleanplate.jpg', camera: true});

export const EFFECTS: Record<string, Def> = {
  // Camera & motion
  orbit: {label: 'Orbit', group: 'camera', build: (r) => [...plate(r), ...cam('orbit')(r)], needsSubject: true},
  'zoom-through': {label: 'Zoom-through cut', group: 'camera', build: cam('zoom-through')},
  'digital-zoom': {label: 'Digital zoom', group: 'camera', build: cam('digital-zoom')},
  vertigo: {label: 'Vertigo (dolly zoom)', group: 'camera', build: (r) => [...plate(r), ...cam('vertigo')(r)], needsSubject: true},
  'pull-back': {label: 'Pull-back reveal', group: 'camera', build: cam('pull-back')},
  'rack-focus': {label: 'Rack focus', group: 'camera', needsSubject: true, build: (r) => [...cam('rack-focus')(r), ...fx('bokeh', 'back')(r)]},
  'depth-scatter': {label: 'Depth scatter', group: 'camera', needsSubject: true, build: (r) => [...fx('depth-scatter', 'back', {half: 'back'})(r), ...fx('depth-scatter', 'front', {half: 'front'})(r)]},
  blackout: {label: 'Blackout', group: 'camera', build: cam('blackout'), needsSubject: true},
  spotlight: {label: 'Spotlight', group: 'camera', build: fx('spotlight', 'back')},
  shake: {label: 'Impact shake', group: 'camera', build: cam('shake')},
  // Compositing, layout & 3D
  'green-screen': {label: 'Green screen (background replace)', group: 'composite', needsSubject: true, build: (r) => [{layer: 'camera', z: 7, params: {kind: 'hide-bg'}}, ...fx('green-screen-bg', 'under', {color: '#1d2433'})(r)]},
  'frame-break': {label: 'Frame break', group: 'composite', needsSubject: true, build: (r) => [...fx('solid', 'under', {color: '#ece6da'})(r), ...cam('frame-break')(r)]},
  phone: {label: 'Phone mockup', group: 'composite', build: (r) => [...fx('solid', 'under', {color: '#e9e4f5'})(r), {layer: 'camera', z: 70, params: {kind: 'phone', ...r.params}}]},
  'video-wall': {label: 'Couch wall / video wall', group: 'composite', needsSubject: true, build: fx('video-wall', 'back')},
  'ui-world': {label: 'UI world', group: 'composite', needsSubject: true, build: fx('ui-world', 'back')},
  clone: {label: 'Clone', group: 'composite', needsSubject: true, build: (r) => [...plate(r), ...fx('clone', 'back')(r)]},
  shatter: {label: 'Shatter 3D', group: 'composite', build: fx('shatter', 'front')},
  'before-after': {label: 'Before + after', group: 'composite', build: fx('before-after', 'front')},
  'freeze-sticker': {label: 'Freeze sticker + label', group: 'composite', needsSubject: true, build: fx('freeze-sticker', 'front')},
  // Typography & social overlays
  'headline-wall': {label: 'Headline wall', group: 'type', needsSubject: true, build: fx('headline-wall', 'back')},
  sticky: {label: 'Sticky text', group: 'type', build: fx('sticky', 'front')},
  doodle: {label: 'Doodle boil', group: 'type', build: fx('doodle', 'front')},
  'paper-cut': {label: 'Paper cut', group: 'type', needsSubject: true, build: (r) => [...fx('paper', 'under')(r), {layer: 'camera', z: 7, params: {kind: 'paper-cut'}}]},
  'glass-type': {label: 'Spatial glass type', group: 'type', build: fx('glass-type', 'front')},
  stack: {label: 'The stack', group: 'type', build: fx('stack', 'front')},
  'scene-text': {label: 'Scene text', group: 'type', needsSubject: true, build: fx('scene-text', 'back')},
  'serif-flow': {label: 'Serif flow', group: 'type', build: fx('serif-flow', 'front')},
  'cover-story': {label: 'Cover story', group: 'type', needsSubject: true, build: (r) => [...fx('cover-story', 'back', {half: 'back'})(r), ...fx('cover-story', 'front', {half: 'front'})(r)]},
  comments: {label: 'Comment bubbles', group: 'type', build: fx('comments', 'front')},
  chips: {label: 'Chip row', group: 'type', build: fx('chips', 'front')},
  'prompt-box': {label: 'Prompt box', group: 'type', build: fx('prompt-box', 'front')},
  checklist: {label: 'Checklist', group: 'type', build: fx('checklist', 'front')},
  'chart-grow': {label: 'Chart grow', group: 'type', build: fx('chart', 'front')},
  // Film grades
  ...Object.fromEntries(Object.entries(GRADES).map(([id, g]) => [`grade:${id}`, {label: `${g.label} grade`, group: 'grade' as const,
    build: () => [{layer: 'grade', z: 90, params: {id}}]}])),
};

export const listEffects = () => Object.entries(EFFECTS).map(([id, d]) => ({id, label: d.label, group: d.group, needsSubject: !!d.needsSubject}));
export const effectsNeedSubject = (reqs: EffectRequest[] = []) => reqs.some((r) => EFFECTS[r.effect]?.needsSubject);

/** Turn requests into scenes. `subjectZ` is the cut-out's z so 'back' pieces land just behind it. */
export function effectScenes(reqs: EffectRequest[], opts: {fps: number; durationInFrames: number; subjectZ: number; preset: string}): Scene[] {
  const out: Scene[] = [];
  reqs.forEach((r, i) => {
    const def = EFFECTS[r.effect];
    if (!def) throw new Error(`unknown effect "${r.effect}"`);
    const at = Math.max(0, r.at ?? 0);
    const duration = r.duration ?? (def.group === 'grade' ? opts.durationInFrames / opts.fps - at : 2.5);
    const s = Math.min(opts.durationInFrames - 1, Math.round(at * opts.fps));
    const e = Math.min(opts.durationInFrames, Math.max(s + 1, Math.round((at + duration) * opts.fps)));
    def.build({at, duration, params: r.params ?? {}}).forEach((p, k) => {
      const z = p.z === -0.5 ? opts.subjectZ - 0.5 : p.z === -0.9 ? opts.subjectZ - 0.9 : p.z ?? 60;
      out.push({id: `fx-${i}-${r.effect.replace(/[^\w-]/g, '_')}-${k}`, layer: p.layer!, z, preset: opts.preset, startFrame: s, endFrame: e, params: p.params ?? {}});
    });
  });
  return out;
}
