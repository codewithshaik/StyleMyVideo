import {heldPhrases, merge, palette, photoBackgrounds, scenes} from './helpers';
import type {Preset} from './types';

/** Property shots (photos or footage) with soft bouncing captions over a VO. */
export const realEstateBounce: Preset = {
  id: 'real-estate-bounce', label: 'Real Estate Bounce',
  primitives: ['ImageLayer|BackgroundVideo', 'WordTimeline', 'Caption(bounce)'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: ['speech'], status: 'ready',
  defaults: {wordsPerPhrase: 3, stiffness: 110, y: 0.72, size: 0.11, dim: 0.22, sfx: true},
  build: (ctx, params) => {
    const p = merge(realEstateBounce.defaults, params);
    const pal = palette(ctx, {accent: '#ffe08a', ...params});
    const {out, f, end, add, sfx} = scenes('real-estate-bounce', ctx);
    const cuts = photoBackgrounds(ctx, add, f, p.dim);
    if (!ctx.photos.length) add('background', 0, 0, end, {dim: p.dim}, 'bg');
    cuts.slice(1).forEach((c) => sfx('whoosh', c - 0.15, 0.3));
    for (const ph of heldPhrases(ctx, p.wordsPerPhrase, f)) {
      add('caption', 30, ph.startFrame, ph.endFrame, {variant: 'bounce', stiffness: p.stiffness, words: ph.words, x: 0.5, y: p.y,
        size: p.size, color: pal.text, accent: pal.accent, font: 'display', uppercase: true, maxWidth: 0.86}, `cap-${ph.index}`);
    }
    add('overlay', 5, 0, end, {kind: 'vignette', intensity: 0.8}, 'vignette');
    return out;
  },
};
