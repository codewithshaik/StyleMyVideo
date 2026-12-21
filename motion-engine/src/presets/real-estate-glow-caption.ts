import {heldPhrases, merge, palette, photoBackgrounds, scenes} from './helpers';
import type {Preset} from './types';

/** Just the glow caption variant over property footage or photos. */
export const realEstateGlowCaption: Preset = {
  id: 'real-estate-glow-caption', label: 'Real Estate Glow Caption',
  primitives: ['Caption(glow)', 'BackgroundVideo|ImageLayer'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: ['speech'], status: 'ready',
  defaults: {y: 0.7, size: 0.085},
  build: (ctx, params) => {
    const p = merge(realEstateGlowCaption.defaults, params);
    const pal = palette(ctx, {accent: '#ffcf70', ...params});
    const {out, f, end, add} = scenes('real-estate-glow-caption', ctx);
    photoBackgrounds(ctx, add, f, 0.3);
    if (!ctx.photos.length) add('background', 0, 0, end, {dim: 0.25}, 'bg');
    for (const ph of heldPhrases(ctx, 3, f)) add('caption', 30, ph.startFrame, ph.endFrame, {variant: 'glow', words: ph.words, x: 0.5, y: p.y,
      size: p.size, color: '#fff', accent: pal.accent, font: 'display', uppercase: true, maxWidth: 0.86}, `cap-${ph.index}`);
    return out;
  },
};
