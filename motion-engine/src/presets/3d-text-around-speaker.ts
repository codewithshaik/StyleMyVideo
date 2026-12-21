import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const p3dTextAroundSpeaker: Preset = {
  id: '3d-text-around-speaker',
  label: '3D Text Around the Speaker',
  primitives: ["SubjectLayer", "Text3D(orbit)"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {},
};
