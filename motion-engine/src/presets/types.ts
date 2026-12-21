import type {AspectRatio, Scene, WordStamp} from '../scene-graph/types';

export type PresetContext = {
  words: WordStamp[];
  beats: number[];
  fps: number;
  durationInFrames: number;
  hasSubject: boolean;
};

/**
 * A preset is configuration: which primitives it uses, their default params,
 * and how to lay analysis output onto the timeline. It never draws anything.
 */
export type Preset = {
  id: string;
  label: string;
  primitives: string[];
  aspectRatios: AspectRatio[];
  defaults: Record<string, unknown>;
  status: 'ready' | 'planned';
  build?: (ctx: PresetContext, params: Record<string, unknown>) => Scene[];
};
