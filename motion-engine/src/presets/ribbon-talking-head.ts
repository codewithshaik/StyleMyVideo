import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const ribbonTalkingHead: Preset = {
  id: 'ribbon-talking-head',
  label: 'Ribbon Talking Head',
  primitives: ["SubjectLayer", "GlassRibbon", "Caption(tracked)"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {},
};
