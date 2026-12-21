import type {Preset} from './types';

/** Planned: needs primitives from a later build stage. Config only for now. */
export const aiAdReelsPro: Preset = {
  id: 'ai-ad-reels-pro',
  label: 'AI Ad Reels Pro',
  primitives: ["Text3D", "Infographic", "GlassRibbon"],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'],
  status: 'planned',
  defaults: {},
};
