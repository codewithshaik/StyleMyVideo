import {clean, heldPhrases, isEmphasis, merge, palette, scenes} from './helpers';
import type {Preset} from './types';

/** Big kinetic words sit between the background plate and the matted speaker. */
export const wordBehindHead: Preset = {
  id: 'word-behind-head', label: 'Word Behind the Head',
  primitives: ['SubjectLayer', 'WordTimeline', 'Caption(bounce)'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: ['video', 'subject', 'speech'], status: 'ready',
  defaults: {wordsPerPhrase: 2, variant: 'bounce', y: 0.25, anchor: 'head', headOffset: 0.1, size: 0.34, font: 'display',
    dim: 0.12, frontCaptions: true, frontY: 0.8, frontSize: 0.065, sfx: true},
  build: (ctx, params) => {
    const p = merge(wordBehindHead.defaults, params);
    const pal = palette(ctx, params);
    const {out, f, end, add, sfx} = scenes('word-behind-head', ctx);
    add('background', 0, 0, end, {dim: p.dim}, 'bg');
    if (ctx.hasSubject) add('cutout', 20, 0, end, {}, 'subject');
    for (const ph of heldPhrases(ctx, p.wordsPerPhrase, f)) {
      const hot = isEmphasis(ctx, ph);
      add('text', 10, ph.startFrame, ph.endFrame, {variant: p.variant, words: clean(ph.words), x: 0.5, y: p.y, anchor: p.anchor,
        headOffset: p.headOffset, size: hot ? p.size * 1.15 : p.size, color: hot ? pal.accent : pal.text, accent: pal.accent,
        font: p.font, maxWidth: 0.94, uppercase: true}, `word-${ph.index}`);
      if (p.frontCaptions) add('caption', 30, ph.startFrame, ph.endFrame, {variant: 'bounce', words: ph.words, x: 0.5, y: p.frontY,
        size: p.frontSize, color: '#ffffff', accent: pal.accent, font: 'sans', uppercase: false, maxWidth: 0.8, fit: false}, `cap-${ph.index}`);
      if (p.sfx && hot) sfx('pop', ph.start, 0.35);
    }
    return out;
  },
};
