import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const realEstateDynamicCaption: Preset = {
  id: 'real-estate-dynamic-caption',
  label: 'Real Estate Dynamic Caption',
  primitives: ["Caption(bounce|tracked)", "WordTimeline"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {},
};
