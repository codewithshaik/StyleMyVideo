import {groupPhrases} from '../primitives/WordTimeline';
import {keyword, merge, palette, scenes} from './helpers';
import type {Preset} from './types';

/** 3D labels pinned to a tracked point in the footage (manifest.trackPoint -> track.py). */
export const realEstateTracked: Preset = {
  id: 'real-estate-tracked-3d-text', label: 'Real Estate Tracked 3D Text',
  primitives: ['BackgroundVideo', 'Text3D(tracked)', 'Caption'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: ['video', 'track'], status: 'ready',
  defaults: {labels: null, size: 0.9, captions: true},
  build: (ctx, params) => {
    const p = merge(realEstateTracked.defaults, params);
    const pal = palette(ctx, {accent: '#e9c46a', ...params});
    const {out, f, end, add, sfx} = scenes('real-estate-tracked-3d-text', ctx);
    add('background', 0, 0, end, {dim: 0.05}, 'bg');
    // Labels: explicit list, script lines, or keywords from the VO.
    const labels: string[] = (p.labels as string[] | null) ?? (ctx.lines.length ? ctx.lines : groupPhrases(ctx.words, 5, 0.6).map(keyword));
    const per = end / Math.max(1, labels.length);
    labels.forEach((text, i) => {
      add('text3d', 10, Math.round(i * per), Math.round((i + 1) * per), {mode: 'tracked', text, size: p.size, color: pal.text, side: pal.side}, `label-${i}`);
      sfx('pop', (i * per) / ctx.fps, 0.3);
    });
    if (p.captions && ctx.words.length) for (const s of groupPhrases(ctx.words, 4)) {
      add('caption', 30, f(s.start), f(s.end + 0.3), {variant: 'glow', words: s.words, x: 0.5, y: 0.85, size: 0.05, color: '#fff', accent: pal.accent, font: 'sans', fit: false});
    }
    return out;
  },
};
