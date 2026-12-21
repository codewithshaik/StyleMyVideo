import {merge, scenes} from './helpers';
import type {Preset, SfxKit} from './types';

type Part = {kind: string; beats: number; text?: Record<string, string>; items?: string[]};
type Hit = [beat: number, kind: keyof SfxKit, volume: number, event: string];

/** The film, in beats. Every boundary is a cut on the grid. */
export const APP_PROMO_PARTS: Part[] = [
  {kind: 'intro', beats: 8}, {kind: 'logo', beats: 4}, {kind: 'wall', beats: 4}, {kind: 'styles', beats: 4}, {kind: 'carousel', beats: 7}, {kind: 'moments', beats: 9},
  {kind: 'layouts', beats: 12}, {kind: 'gallery', beats: 4}, {kind: 'colors', beats: 6}, {kind: 'polish', beats: 8}, {kind: 'exports', beats: 5}, {kind: 'works', beats: 7}, {kind: 'cta', beats: 14},
];

/** Sounds inside each scene, on the beat its picture event starts. */
const HITS: Record<string, (p: Part) => Hit[]> = {
  intro: () => [[2, 'pop', 0.7, 'video dropped'], ...Array.from({length: 10}, (_, i): Hit => [2.75 + i * 0.25, 'click', 0.16, 'typing']), [5.5, 'pop', 0.4, 'words light up'], [6, 'pop', 0.35, 'words swap'], [7, 'click', 0.75, 'Continue']],
  logo: () => [[0, 'impact', 0.6, 'drop'], [2, 'pop', 0.25, 'second line']],
  wall: () => [],
  styles: (p) => Array.from({length: Math.max(0, p.beats - 1)}, (_, i): Hit => [i + 1, 'click', 0.6, 'style picked']),
  carousel: () => [[1, 'pop', 0.3, 'headline']],
  moments: () => [[2, 'pop', 0.6, 'clip 1 found'], [3, 'pop', 0.6, 'clip 2 found'], [4, 'pop', 0.6, 'clip 3 found'], [5, 'whoosh', 0.3, 'clips lift out']],
  layouts: (p) => {
    const items = p.items?.length ? p.items : ['fill', 'smart', 'streamer', 'podcast', 'custom'], n = Math.min(items.length, Math.floor(p.beats / 2)), last = (n - 1) * 2;
    return [...Array.from({length: n - 1}, (_, i): Hit => [i * 2 + 2, 'click', 0.65, 'layout picked']),
      ...(items[n - 1] === 'custom' && p.beats - last >= 4 ? [[last + 1, 'click', 0.45, 'draw top'], [last + 2, 'click', 0.45, 'draw bottom'], [last + 3, 'pop', 0.4, 'split done']] as Hit[] : [])];
  },
  gallery: () => [[1, 'pop', 0.3, 'card'], [2, 'pop', 0.3, 'card'], [3, 'pop', 0.3, 'card']],
  colors: (p) => Array.from({length: Math.max(0, p.beats - 1)}, (_, i): Hit => [i + 1, 'click', 0.5, 'color picked']),
  polish: (p) => Array.from({length: Math.max(0, Math.floor(p.beats / 2) - 1)}, (_, i): Hit => [i * 2 + 2, 'click', 0.65, 'switch on']),
  exports: () => [[1, 'pop', 0.4, 'step done'], [2, 'pop', 0.4, 'step done'], [3, 'pop', 0.6, 'clips ready']],
  works: () => [1, 2, 3, 3.5, 4, 5].map((b): Hit => [b, 'pop', 0.5, 'source']),
  cta: (p) => [[2, 'pop', 0.5, 'address'], [6, 'click', 0.75, 'address clicked'], [p.beats - 4, 'impact', 0.7, 'final hit']],
};

/**
 * App promo: a dark product film for an app, cut to the beat. The app's own screens are redrawn as sharp UI (plus its screenshots on a tilted
 * wall), footage runs through its caption styles and layouts, and every cut, card and click sits on the beat grid
 * (`bpm`, first beat at 0). Default tempo 128.571 = 14 frames a beat at 30 fps, so the picture is never between frames.
 */
export const appPromo: Preset = {
  id: 'app-promo', label: 'App Promo (product film on the beat)',
  primitives: ['Promo', 'PromoUi'], aspectRatios: ['9x16', '16x9'], needs: ['clips'], status: 'ready',
  defaults: {bpm: 1800 / 14, brand: ['Auto', 'Clipper'], url: 'autoaiclipper.com', parts: APP_PROMO_PARTS, sfx: true},
  build: (ctx, params) => {
    const p = merge(appPromo.defaults, params);
    const {out, end, add, sfx} = scenes('app-promo', ctx);
    const sec = 60 / p.bpm, fpb = ctx.fps * sec, F = (beat: number) => Math.round(beat * fpb);
    const media = {clips: ctx.clips.map((c) => c.src), shots: ctx.photos, heads: ctx.clipHeads ?? []};
    const parts = p.parts as Part[];
    add('promo', 0, 0, end, {kind: 'stage', fpb, beats: end / fpb}, 'stage');
    let at = 0;
    parts.forEach((part, i) => {
      if (F(at) >= end - 1) return; // a shorter job stops the film here
      const last = i === parts.length - 1;
      add('promo', 10, F(at), last ? end : F(at + part.beats), {kind: part.kind, fpb, beats: part.beats, brand: p.brand, url: p.url, text: part.text ?? {}, items: part.items ?? [], ...media,
        cut: i > 0, enter: i ? 'zoom' : 'none', exit: last ? 'none' : 'zoom'}, `${String(i + 1).padStart(2, '0')}-${part.kind}`);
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
