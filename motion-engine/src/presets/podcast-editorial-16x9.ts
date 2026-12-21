import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const podcastEditorial16x9: Preset = {
  id: 'podcast-editorial-16x9',
  label: 'Podcast Editorial Clips 16:9',
  primitives: ["SubjectLayer(multi)", "Caption(tracked)"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {},
};
