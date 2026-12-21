import {heldPhrases, isEmphasis, merge, palette, photoBackgrounds, scenes} from './helpers';
import type {Preset} from './types';

/** Caption variant swaps per phrase: bounce on emphasis, tracked otherwise. */
export const realEstateDynamicCaption: Preset = {
  id: 'real-estate-dynamic-caption', label: 'Real Estate Dynamic Caption',
  primitives: ['Caption(bounce|tracked)', 'WordTimeline'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: ['speech'], status: 'ready',
  defaults: {y: 0.72},
  build: (ctx, params) => {
    const p = merge(realEstateDynamicCaption.defaults, params);
    const pal = palette(ctx, {accent: '#ffe08a', ...params});
    const {out, f, end, add, sfx} = scenes('real-estate-dynamic-caption', ctx);
    photoBackgrounds(ctx, add, f, 0.25);
    if (!ctx.photos.length) add('background', 0, 0, end, {dim: 0.2}, 'bg');
    for (const ph of heldPhrases(ctx, 3, f)) {
      const hot = isEmphasis(ctx, ph) || ph.index % 3 === 0;
      add('caption', 30, ph.startFrame, ph.endFrame, {variant: hot ? 'bounce' : 'tracked', words: ph.words, x: 0.5, y: hot ? p.y - 0.04 : p.y,
        size: hot ? 0.12 : 0.075, color: '#fff', accent: pal.accent, font: hot ? 'display' : 'sans', uppercase: hot, maxWidth: 0.88}, `cap-${ph.index}`);
      if (hot) sfx('pop', ph.start, 0.25);
    }
    return out;
  },
};
