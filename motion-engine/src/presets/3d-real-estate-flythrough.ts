import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const p3dRealEstateFlythrough: Preset = {
  id: '3d-real-estate-flythrough',
  label: '3D Real Estate Flythrough',
  primitives: ["Text3D(flythrough)", "Infographic"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {},
};
