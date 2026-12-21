import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const realEstateGlowCaption: Preset = {
  id: 'real-estate-glow-caption',
  label: 'Real Estate Glow Caption',
  primitives: ["Caption(glow)"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {"variant": "glow"},
};
