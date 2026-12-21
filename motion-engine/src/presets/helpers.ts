import {groupPhrases, type Phrase} from '../primitives/WordTimeline';
import type {Layer, Scene, WordStamp} from '../scene-graph/types';
import type {PresetContext, SfxKit} from './types';

export const merge = <T extends Record<string, unknown>>(defaults: T, params: Record<string, unknown>) => ({...defaults, ...params}) as T & Record<string, any>;

/** Small scene factory bound to one preset and fps. */
export function scenes(preset: string, ctx: PresetContext) {
  const out: Scene[] = [];
  const f = (s: number) => Math.max(0, Math.round(s * ctx.fps));
  const end = ctx.durationInFrames;
  let n = 0;
  const add = (layer: Layer, z: number, start: number, stop: number, params: Record<string, unknown>, id?: string) => {
    const s = Math.max(0, Math.min(end - 1, start));
    out.push({id: id ?? `${layer}-${n++}`, layer, z, preset, startFrame: s, endFrame: Math.max(s + 1, Math.min(end, stop)), params});
  };
  // Sound rules (Motion Design skill): never repeat a sample identically (vary pitch and level a little),
  // whooshes only for movement, and no dings: a ding request plays the softer pop instead.
  const sfx = (kind: keyof SfxKit, atSec: number, volume = 0.5, event?: string) => {
    const cue = placeSfx(ctx, kind, atSec, volume, n++, event);
    if (cue) add('sfx', 100, f(cue.startSec), f(cue.startSec) + ctx.fps * 3, cue.params, `sfx-${cue.role}-${n - 1}`);
  };
  return {out, f, end, add, sfx};
}

/**
 * Place one sound so its transient lands on `atSec` (the frame its picture event happens on).
 * Sound rules (Motion Design skill): never repeat a sample identically (vary pitch and level a little),
 * whooshes only for movement, and no dings: a ding request plays the softer pop instead.
 * Hits (pop, click, impact, shutter, glitch) put their ATTACK on the event, whooshes and risers their
 * PEAK. Only the one sound in the file is played: its quiet lead-in is skipped and anything after it
 * (packs of several clicks, debris tails) is cut, so no stray tap is heard off the picture.
 */
export function placeSfx(ctx: Pick<PresetContext, 'sfx' | 'sfxTiming'>, kind: keyof SfxKit, atSec: number, volume = 0.5, i = 0, event?: string) {
  const role = kind === 'ding' ? 'pop' : kind;
  const src = ctx.sfx[role];
  if (!src || atSec < 0) return null;
  const jitter = ((i * 7919) % 13) / 12; // 0..1, deterministic
  const rate = 0.92 + 0.16 * jitter;
  const tm = ctx.sfxTiming?.[role];
  const swell = role === 'whoosh' || role === 'riser';
  const hitInFile = !tm ? 0 : swell ? tm.peak : tm.attack ?? tm.peak;
  const from = Math.min(hitInFile, tm?.start ?? 0); // where the sound's own material starts in the file
  const lead = (hitInFile - from) / rate; // playback time from the first sample played to the hit
  const startSec = Math.max(0, atSec - lead);
  const extra = Math.max(0, lead - atSec) * rate; // event earlier than the lead: start further into the file
  const params = {src, volume: volume * (0.85 + 0.3 * jitter), rate, trimSec: +(from + extra).toFixed(4), exactSec: +startSec.toFixed(4),
    ...(tm?.end ? {endSec: +tm.end.toFixed(4)} : {}), role, eventSec: +atSec.toFixed(4), ...(event ? {event} : {})};
  return {role, startSec, params};
}

/** Phrases with a hold: each stays up until the next starts (max +1.2 s), so mid-sentence frames are never empty. */
export function heldPhrases(ctx: PresetContext, maxWords: number, f: (s: number) => number) {
  const ph = groupPhrases(ctx.words, maxWords);
  return ph.map((p, i) => {
    const next = ph[i + 1];
    const start = f(p.start);
    const stop = next ? f(Math.min(next.start, p.end + 1.2)) : f(p.end + 0.4);
    return {...p, startFrame: start, endFrame: Math.max(start + 1, stop), index: i};
  });
}

export const clean = (w: WordStamp[]) => w.map((x) => ({...x, word: x.word.replace(/[.,!?;:"]/g, '')}));
export const isEmphasis = (ctx: PresetContext, p: Phrase) => p.words.some((w) => ctx.emphasis.includes(ctx.words.indexOf(w)));

/** Pick the most "headline" word of a phrase: longest non-stopword. */
const STOP = new Set(("the a an and or but to of in on at for with is are was were be been being it it's its this that these those i i'm you you're we we're they they're he she my your our so just very " +
  "don't doesn't didn't can't won't isn't aren't wasn't do does did have has had can will would could should what's there's here's like going get got gonna want know think really").split(' '));
export const keyword = (p: Phrase) => [...p.words].map((w) => w.word.replace(/[^\w'$%-]/g, ''))
  .filter((w) => !STOP.has(w.toLowerCase()) && w.length > 1).sort((a, b) => b.length - a.length)[0] ?? p.words[0]?.word ?? '';

export const PALETTES: Record<string, {accent: string; text: string; side: string}> = {
  energetic: {accent: '#ffd400', text: '#ffffff', side: '#ff5a1f'},
  luxury: {accent: '#e9c46a', text: '#fffaf0', side: '#b08d57'},
  calm: {accent: '#9be7d8', text: '#ffffff', side: '#3d8b7d'},
  serious: {accent: '#ff4d4d', text: '#ffffff', side: '#7a1f1f'},
  festive: {accent: '#ff3b3b', text: '#fff8e7', side: '#1f7a3a'},
  neutral: {accent: '#ffd400', text: '#ffffff', side: '#ff9f1c'},
};
export const palette = (ctx: PresetContext, params: Record<string, unknown>) => {
  const p = PALETTES[ctx.tone] ?? PALETTES.neutral;
  return {accent: (params.accent as string) ?? p.accent, text: (params.color as string) ?? p.text, side: (params.side as string) ?? p.side};
};

/** Spread photos over the duration as Ken Burns backgrounds, cutting on beats when there are any. */
export function photoBackgrounds(ctx: PresetContext, add: ReturnType<typeof scenes>['add'], f: (s: number) => number, dim = 0.25, z = 0) {
  if (!ctx.photos.length) return [] as number[];
  const total = ctx.durationInFrames / ctx.fps;
  const per = total / ctx.photos.length;
  const cuts = ctx.photos.map((_, i) => {
    const want = i * per;
    if (!i || !ctx.beats.length) return want;
    return ctx.beats.reduce((b, x) => (Math.abs(x - want) < Math.abs(b - want) ? x : b), want);
  });
  ctx.photos.forEach((src, i) => {
    const s = f(cuts[i]), e = i + 1 < cuts.length ? f(cuts[i + 1]) : ctx.durationInFrames;
    add('background', z, s, e, {image: src, dim, zoom: i % 2 ? [1.18, 1.05] : [1.05, 1.18], pan: i % 2 ? [0.02, -0.02] : [-0.02, 0.02]}, `photo-${i}`);
  });
  return cuts;
}
