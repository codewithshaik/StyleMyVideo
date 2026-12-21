import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const realEstateBounce: Preset = {
  id: 'real-estate-bounce',
  label: 'Real Estate Bounce',
  primitives: ["SubjectLayer", "WordTimeline", "Caption(bounce)"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {"stiffness": 120},
};
