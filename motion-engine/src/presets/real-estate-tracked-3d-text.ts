import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const realEstateTracked3dText: Preset = {
  id: 'real-estate-tracked-3d-text',
  label: 'Real Estate Tracked 3D Text',
  primitives: ["Text3D(tracked)"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {},
};
