import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const christmasPaperCollage: Preset = {
  id: 'christmas-paper-collage',
  label: 'Christmas Paper-Collage Film',
  primitives: ["CollagePaper", "Text3D|Caption(ring)"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {},
};
