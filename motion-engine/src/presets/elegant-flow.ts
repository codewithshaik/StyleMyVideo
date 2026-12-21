import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const elegantFlow: Preset = {
  id: 'elegant-flow',
  label: 'Elegant Flow',
  primitives: ["SubjectLayer", "Caption(ring)", "Infographic"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {},
};
