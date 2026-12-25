import {PROMO_STEPS} from './app-promo-steps';
import {merge, scenes} from './helpers';
import type {Preset, SfxKit} from './types';

type Part = {kind: string; beats: number; text?: Record<string, string>; items?: string[]};
type Hit = [beat: number, kind: keyof SfxKit, volume: number, event: string];

/** The film, in beats. Every boundary is a cut on the grid; the long scenes start on the first beat of an 8-beat bar (9, 17, 25, 33...). */
export const APP_PROMO_PARTS: Part[] = [
  {kind: 'intro', beats: 9}, {kind: 'logo', beats: 3}, {kind: 'wall', beats: 5}, {kind: 'moments', beats: 8}, {kind: 'styles', beats: 8}, {kind: 'carousel', beats: 5}, {kind: 'colors', beats: 3},
  {kind: 'layouts', beats: 12}, {kind: 'gallery', beats: 4}, {kind: 'polish', beats: 8}, {kind: 'create', beats: 5}, {kind: 'library', beats: 8}, {kind: 'post', beats: 5}, {kind: 'views', beats: 5}, {kind: 'earn', beats: 6}, {kind: 'cta', beats: 9},
];

const picks = (beats: number[], n: number, vol: number, event: string): Hit[] => beats.slice(1, n).map((b): Hit => [b, 'click', vol, event]);
/** Sounds inside each scene, on the beat its picture event starts. */
const HITS: Record<string, (p: Part) => Hit[]> = {
  intro: () => [[3, 'pop', 0.7, 'video dropped'], [5, 'pop', 0.35, 'words swap'], [6, 'pop', 0.35, 'words swap'], [7, 'pop', 0.35, 'words swap'], [8, 'click', 0.75, 'Continue']],
  logo: () => [[0, 'impact', 0.6, 'drop']],
  moments: () => [[1, 'click', 0.5, 'clip count'], [2, 'pop', 0.6, 'moment 1'], [3, 'pop', 0.6, 'moment 2'], [4, 'pop', 0.6, 'moment 3'], [5, 'whoosh', 0.3, 'clips lift out']],
  styles: (p) => picks(PROMO_STEPS.styles, p.items?.length || 4, 0.6, 'style picked'),
  colors: (p) => picks(PROMO_STEPS.colors, p.items?.length || 3, 0.5, 'color picked'),
  layouts: (p) => [...picks(PROMO_STEPS.layouts, p.items?.length || 4, 0.65, 'layout picked'), ...((p.items?.[3] ?? 'custom') === 'custom' && p.beats >= 12 ? [[9, 'click', 0.45, 'draw top'], [10, 'click', 0.45, 'draw bottom']] as Hit[] : [])],
  gallery: () => [[1, 'pop', 0.3, 'card'], [2, 'pop', 0.3, 'card'], [3, 'pop', 0.3, 'card']],
  polish: (p) => picks(PROMO_STEPS.polish, p.items?.length || 4, 0.65, 'switch on'),
  create: () => [[1, 'click', 0.8, 'Create clips'], [2, 'pop', 0.4, 'step done'], [3, 'pop', 0.4, 'step done'], [4, 'pop', 0.6, 'clips ready']],
  library: () => [[3, 'click', 0.65, 'clip picked'], [5, 'click', 0.7, 'download'], [6, 'pop', 0.4, 'post to']],
  post: () => [1, 1.5, 2, 2.5, 3, 3.5].map((b): Hit => [b, 'pop', 0.45, 'posted']),
  views: () => [1, 2, 3, 4].map((b): Hit => [b, 'pop', 0.5, 'clip climbs']),
  earn: () => [[3, 'click', 0.75, 'Explore campaigns'], [3, 'pop', 0.4, 'coin'], [4, 'pop', 0.55, 'coin'], [5, 'pop', 0.55, 'coin']],
  cta: (p) => [[3, 'pop', 0.5, 'address'], [4.5, 'click', 0.75, 'address clicked'], [p.beats - 3, 'impact', 0.7, 'final hit']],
};
const MOVES = ['push', 'left', 'push', 'up'] as const;

/**
 * App promo: a dark product film for an app, cut to the beat. The app's own screens (manifest `plates`) sit in space with live selection,
 * switches and footage on top, and every cut, card and click sits on the beat grid (`bpm`, first beat at 0).
 * Default tempo 128.571 = 14 frames a beat at 30 fps; any other tempo works and lands within half a frame.
 */
export const appPromo: Preset = {
  id: 'app-promo', label: 'App Promo (product film on the beat)',
  primitives: ['Promo', 'PromoUi'], aspectRatios: ['9x16', '16x9'], needs: ['clips'], status: 'ready',
  defaults: {bpm: 1800 / 14, brand: ['Auto', 'Clipper'], url: 'autoaiclipper.com', parts: APP_PROMO_PARTS, sfx: true},
  build: (ctx, params) => {
    const p = merge(appPromo.defaults, params);
    const {out, end, add, sfx} = scenes('app-promo', ctx);
    const sec = 60 / p.bpm, fpb = ctx.fps * sec, F = (beat: number) => Math.round(beat * fpb);
    const media = {clips: ctx.clips.map((c) => c.src), shots: ctx.photos, plates: ctx.plates ?? {}, heads: ctx.clipHeads ?? []};
    const parts = p.parts as Part[];
    add('promo', 0, 0, end, {kind: 'stage', fpb, beats: end / fpb}, 'stage');
    let at = 0;
    parts.forEach((part, i) => {
      if (F(at) >= end - 1) return; // a shorter job stops the film here
      const last = i === parts.length - 1;
      add('promo', 10, F(at), last ? end : F(at + part.beats), {kind: part.kind, fpb, beats: part.beats, brand: p.brand, url: p.url, text: part.text ?? {}, items: part.items ?? [], ...media,
        cut: i > 0, enter: i ? MOVES[(i - 1) % 4] : 'none', exit: last ? 'none' : MOVES[i % 4]}, `${String(i + 1).padStart(2, '0')}-${part.kind}`);
      if (p.sfx) {
        if (i > 0) sfx('whoosh', at * sec, 0.42, `cut to ${part.kind}`);
        for (const [b, kind, vol, event] of HITS[part.kind]?.(part) ?? []) if (b < part.beats && F(at + b) < end) sfx(kind, (at + b) * sec, vol, event);
      }
      at += part.beats;
    });
    // these sounds sit on the music's grid, so the picture-snapping pass must not pull them off it
    for (const s of out) if (s.layer === 'sfx') s.params.snap = false;
    return out;
  },
};
