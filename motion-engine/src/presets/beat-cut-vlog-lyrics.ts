import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const beatCutVlogLyrics: Preset = {
  id: 'beat-cut-vlog-lyrics',
  label: 'Beat Cut Vlog + Lyric Captions',
  primitives: ["BeatCut", "Caption(bounce)"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {},
};
