import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const voxStyleCollage: Preset = {
  id: 'vox-style-collage',
  label: 'Vox Style Collage Documentary',
  primitives: ["CollagePaper", "Caption"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {},
};
