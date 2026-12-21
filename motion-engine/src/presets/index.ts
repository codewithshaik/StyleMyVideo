import type {Preset} from './types';
import {wordBehindHead} from './word-behind-head';
import {realEstateBounce} from './real-estate-bounce';
import {p3dTextAroundSpeaker} from './3d-text-around-speaker';
import {p3dRealEstateFlythrough} from './3d-real-estate-flythrough';
import {realEstateTracked3dText} from './real-estate-tracked-3d-text';
import {ribbonTalkingHead} from './ribbon-talking-head';
import {aiAdReelsPro} from './ai-ad-reels-pro';
import {realEstateGlowCaption} from './real-estate-glow-caption';
import {realEstateDynamicCaption} from './real-estate-dynamic-caption';
import {elegantFlow} from './elegant-flow';
import {podcastEditorial16x9} from './podcast-editorial-16x9';
import {beatCutVlogLyrics} from './beat-cut-vlog-lyrics';
import {voxStyleCollage} from './vox-style-collage';
import {christmasPaperCollage} from './christmas-paper-collage';

export const PRESETS: Record<string, Preset> = Object.fromEntries(
  [wordBehindHead, realEstateBounce, p3dTextAroundSpeaker, p3dRealEstateFlythrough, realEstateTracked3dText, ribbonTalkingHead, aiAdReelsPro, realEstateGlowCaption, realEstateDynamicCaption, elegantFlow, podcastEditorial16x9, beatCutVlogLyrics, voxStyleCollage, christmasPaperCollage].map((p) => [p.id, p]),
);
export type {Preset};
