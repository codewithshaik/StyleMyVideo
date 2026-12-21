import {groupPhrases} from '../primitives/WordTimeline';
import {keyword, merge, palette, scenes} from './helpers';
import type {Preset} from './types';

/**
 * A 3D ring of text orbits the speaker: the back half renders behind the cutout,
 * the front half in front, so the words wrap around the head.
 */
export const textAroundSpeaker: Preset = {
  id: '3d-text-around-speaker', label: '3D Text Around the Speaker',
  primitives: ['SubjectLayer', 'Text3D(orbit)', 'Caption'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: ['video', 'subject', 'speech'], status: 'ready',
  defaults: {ringY: 0.22, ringOffset: 0.115, ringSize: 0.42, phraseWords: 6, captions: true, sfx: true},
  build: (ctx, params) => {
    const p = merge(textAroundSpeaker.defaults, params);
    const pal = palette(ctx, params);
    const {out, f, end, add, sfx} = scenes('3d-text-around-speaker', ctx);
    add('background', 0, 0, end, {dim: 0.15}, 'bg');
    if (ctx.hasSubject) add('cutout', 20, 0, end, {}, 'subject');
    const sentences = groupPhrases(ctx.words, p.phraseWords, 0.6);
    sentences.forEach((s, i) => {
      const start = f(s.start), stop = sentences[i + 1] ? f(sentences[i + 1].start) : end;
      const text = (params.ringText as string) ?? keyword(s);
      const common = {mode: 'orbit', text, y: p.ringY, anchor: 'head', headOffset: p.ringOffset, size: p.ringSize, color: pal.text, side: pal.side};
      add('text3d', 10, start, stop, {...common, half: 'back'}, `ring-back-${i}`);
      add('text3d', 25, start, stop, {...common, half: 'front'}, `ring-front-${i}`);
      sfx('whoosh', s.start - 0.1, 0.25);
      if (p.captions) add('caption', 30, start, stop, {variant: 'tracked', words: s.words, x: 0.5, y: 0.82, size: 0.05, color: '#fff',
        accent: pal.accent, font: 'sans', uppercase: false, maxWidth: 0.84, fit: false}, `cap-${i}`);
    });
    return out;
  },
};
