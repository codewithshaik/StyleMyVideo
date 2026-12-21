import type {Preset} from './types';
import {wordBehindHead} from './word-behind-head';
import {realEstateBounce} from './real-estate-bounce';
import {textAroundSpeaker} from './3d-text-around-speaker';
import {realEstateFlythrough} from './3d-real-estate-flythrough';
import {realEstateTracked} from './real-estate-tracked-3d-text';
import {ribbonTalkingHead} from './ribbon-talking-head';
import {aiAdReelsPro} from './ai-ad-reels-pro';
import {realEstateGlowCaption} from './real-estate-glow-caption';
import {realEstateDynamicCaption} from './real-estate-dynamic-caption';
import {elegantFlow} from './elegant-flow';
import {podcastEditorial} from './podcast-editorial-16x9';
import {beatCutVlogLyrics} from './beat-cut-vlog-lyrics';
import {voxStyleCollage} from './vox-style-collage';
import {christmasPaperCollage} from './christmas-paper-collage';
import {studioKinetic} from './studio-kinetic';
import {effectReel} from './effect-reel';
import {appPromo} from './app-promo';

export const PRESETS: Record<string, Preset> = Object.fromEntries([
  wordBehindHead, realEstateBounce, textAroundSpeaker, realEstateFlythrough, realEstateTracked, ribbonTalkingHead, aiAdReelsPro,
  realEstateGlowCaption, realEstateDynamicCaption, elegantFlow, podcastEditorial, beatCutVlogLyrics, voxStyleCollage, christmasPaperCollage, studioKinetic, effectReel, appPromo,
].map((p) => [p.id, p]));
export type {Preset};
