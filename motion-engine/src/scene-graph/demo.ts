import type {SceneGraph} from './types';
import {wordBehindHead} from '../presets/word-behind-head';

// A no-footage timeline so the scaffold renders end to end without any job.
const words = 'This engine turns one timeline into every format'.split(' ')
  .map((word, i) => ({word, start: 0.3 + i * 0.38, end: 0.3 + i * 0.38 + 0.32}));
const fps = 30, durationInFrames = 150;

export const demoTimeline: SceneGraph = {
  version: 1, jobId: 'demo', preset: 'word-behind-head', fps, durationInFrames,
  media: {}, words, beats: [],
  scenes: wordBehindHead.build!({words, beats: [], fps, durationInFrames, hasSubject: false}, {}),
};
