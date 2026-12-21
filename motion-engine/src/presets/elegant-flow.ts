import {groupPhrases} from '../primitives/WordTimeline';
import {clean, heldPhrases, keyword, merge, scenes} from './helpers';
import type {Preset} from './types';

/** Words behind the head in a quiet serif-free style, a rotating ring, and infographics; rendered 9:16, 1:1 and 16:9. */
export const elegantFlow: Preset = {
  id: 'elegant-flow', label: 'Elegant Flow',
  primitives: ['SubjectLayer', 'Caption(ring)', 'Caption(tracked)', 'Infographic'],
  aspectRatios: ['9x16', '1x1', '16x9'], needs: ['video', 'subject', 'speech'], status: 'ready',
  defaults: {accent: '#f4d6a0', color: '#fdf8ef'},
  build: (ctx, params) => {
    const p = merge(elegantFlow.defaults, params);
    const {out, f, end, add} = scenes('elegant-flow', ctx);
    add('background', 0, 0, end, {dim: 0.3}, 'bg');
    if (ctx.hasSubject) add('cutout', 20, 0, end, {}, 'subject');
    for (const ph of heldPhrases(ctx, 1, f)) add('text', 10, ph.startFrame, ph.endFrame, {variant: 'tracked', words: clean(ph.words), x: 0.5,
      y: 0.25, anchor: 'head', headOffset: 0.08, size: 0.3, color: p.color, accent: p.accent, font: 'sans', uppercase: true, maxWidth: 0.94}, `word-${ph.index}`);
    const sentences = groupPhrases(ctx.words, 8, 0.6);
    sentences.forEach((s, i) => add('text', 15, f(s.start), sentences[i + 1] ? f(sentences[i + 1].start) : end,
      {variant: 'ring', text: keyword(s), x: 0.5, y: 0.5, size: 0.16, color: p.accent, uppercase: true, opacity: 0.85}, `ring-${i}`));
    if (ctx.data.length) {
      const at = Math.max(0, end - f(4));
      add('infographic', 30, at, end, {type: 'bar', items: ctx.data, x: 0.5, y: 0.7, width: 0.8, accent: p.accent}, 'info');
    }
    return out;
  },
};
