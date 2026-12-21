import {groupPhrases} from '../primitives/WordTimeline';
import type {Scene} from '../scene-graph/types';
import type {Preset} from './types';

/** Big kinetic words sit between the background plate and the matted speaker. */
export const wordBehindHead: Preset = {
  id: 'word-behind-head',
  label: 'Word Behind the Head',
  primitives: ['SubjectLayer', 'WordTimeline', 'Caption(bounce)'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'ready',
  defaults: {
    wordsPerPhrase: 2,
    variant: 'bounce',
    y: 0.25,
    anchor: 'head',
    headOffset: 0.1,
    size: 0.34,
    color: '#ffffff',
    accent: '#ffd400',
    font: 'display',
    dim: 0.12,
    frontCaptions: true,
    frontY: 0.8,
    frontSize: 0.065,
    holdSeconds: 0.25,
  },
  build: (ctx, params) => {
    const p = {...wordBehindHead.defaults, ...params} as Record<string, any>;
    const f = (s: number) => Math.round(s * ctx.fps);
    const end = ctx.durationInFrames;
    const scenes: Scene[] = [
      {id: 'bg', startFrame: 0, endFrame: end, layer: 'background', z: 0, preset: 'word-behind-head', params: {dim: p.dim}},
    ];
    const phrases = groupPhrases(ctx.words, p.wordsPerPhrase);
    phrases.forEach((ph, i) => {
      const next = phrases[i + 1];
      const start = f(ph.start);
      // Hold until the next phrase (or a short tail) so the frame is never empty mid-sentence.
      const stop = Math.min(end, next ? f(Math.min(next.start, ph.end + 1.2)) : f(ph.end + p.holdSeconds) + 6);
      const words = ph.words.map((w) => ({...w, word: w.word.replace(/[.,!?;:"]/g, '')}));
      scenes.push({id: `word-${i}`, startFrame: start, endFrame: Math.max(start + 1, stop), layer: 'text', z: 10,
        preset: 'word-behind-head',
        params: {variant: p.variant, words, x: 0.5, y: p.y, anchor: p.anchor, headOffset: p.headOffset, size: p.size, color: p.color, accent: p.accent,
          font: p.font, maxWidth: 0.94, uppercase: true}});
      if (p.frontCaptions) {
        scenes.push({id: `cap-${i}`, startFrame: start, endFrame: Math.max(start + 1, stop), layer: 'caption', z: 30,
          preset: 'word-behind-head',
          params: {variant: 'bounce', words: ph.words, x: 0.5, y: p.frontY, size: p.frontSize, color: '#ffffff',
            accent: p.accent, font: 'sans', uppercase: false, maxWidth: 0.8, fit: false}});
      }
    });
    if (ctx.hasSubject) {
      scenes.push({id: 'subject', startFrame: 0, endFrame: end, layer: 'cutout', z: 20, preset: 'word-behind-head', params: {}});
    }
    return scenes;
  },
};
