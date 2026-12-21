import type {SceneGraph} from './types';
import {PRESETS} from '../presets';
import type {PresetContext} from '../presets/types';

// No-footage timelines so the scaffold (and Studio) render without any job.
const words = 'This engine turns one timeline into every format'.split(' ')
  .map((word, i) => ({word, start: 0.3 + i * 0.38, end: 0.3 + i * 0.38 + 0.32}));
const fps = 30, durationInFrames = 150;
const ctx: PresetContext = {words, beats: [], downbeats: [], fps, durationInFrames, hasSubject: false, photos: [], clips: [],
  speakers: [], turns: [], lines: [], data: [], emphasis: [2], tone: 'neutral', sfx: {}, sprites: [], hasTrack: false, sceneCuts: [],
  title: 'Motion Engine', cta: 'Make yours'};

const graph = (preset: string): SceneGraph => ({version: 1, jobId: 'demo', preset, fps, durationInFrames, media: {}, words, beats: [],
  scenes: PRESETS[preset].build(ctx, {})});
export const demoTimeline = graph('word-behind-head');
export const demoAdTimeline = graph('ai-ad-reels-pro');
