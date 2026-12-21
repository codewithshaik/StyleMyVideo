/** Word-level timestamp, in seconds, as produced by transcribe.ts (Whisper) or a lyrics file. */
export type WordStamp = {word: string; start: number; end: number};

export type Layer =
  | 'background' // video, Ken Burns photo, flat colour
  | 'cutout' // matted subject (SubjectLayer)
  | 'camera' // camera move / compositing modifier applied to footage layers (camera.tsx)
  | 'grade' // film colour grade applied to footage layers (grades.tsx)
  | 'fx' // effect overlay or compositing piece (Fx.tsx)
  | 'studio' // studio-kinetic stage, type and graphics (Studio.tsx)
  | 'promo' // app-promo product film scenes (Promo.tsx)
  | 'text' // big kinetic words (Caption)
  | 'caption' // subtitle-style captions (Caption)
  | 'infographic' // counter | bar | icon-reveal
  | 'text3d' // React Three Fiber text: static | orbit | flythrough | tracked
  | 'ribbon' // GlassRibbon lower thirds / CTAs
  | 'beatcut' // BeatCut clip sequence
  | 'collage' // CollagePaper compositor
  | 'overlay' // procedural VFX: grain, light leak, particles, snow, flash
  | 'sfx'; // a sound effect placed on the timeline

/** One entry in the timeline. Frames are absolute, at SceneGraph.fps. */
export type Scene = {
  id: string;
  startFrame: number;
  endFrame: number;
  layer: Layer;
  /** Stacking order: higher draws on top. */
  z: number;
  preset: string;
  params: Record<string, unknown>;
};

export type Speaker = {id: string; name?: string; video: string; subject?: string; anchor?: {top: number; cx: number}; headTrack?: ([number, number, number] | null)[]};

/**
 * The single source of truth for one job. Positions in params are normalised
 * (0..1 of the frame) so one graph renders to every aspect ratio.
 */
export type SceneGraph = {
  version: 1;
  jobId: string;
  preset: string;
  fps: number;
  durationInFrames: number;
  /** Paths relative to Remotion's public dir (the job's analysis folder), passed to staticFile. */
  media: {video?: string; subject?: string; audio?: string; music?: string; musicVolume?: number; photos?: string[]; clips?: string[]};
  /** Source footage size, used to cover-fit into any output frame. */
  sourceSize?: {width: number; height: number};
  /** Where the subject's head sits in the source (normalised), from segment.ts. */
  subjectAnchor?: {top: number; cx: number};
  /** Per-frame face centre + height (normalised source coords), smoothed: [cx, cy, h] | null. */
  headTrack?: ([number, number, number] | null)[];
  speakers?: Speaker[];
  words: WordStamp[];
  beats: number[];
  downbeats?: number[];
  /** Per-frame tracked point (normalised source coords) from track.py, or null where lost. */
  track?: ([number, number] | null)[];
  scenes: Scene[];
};

export const ASPECT_RATIOS = {
  '9x16': {width: 1080, height: 1920},
  '1x1': {width: 1080, height: 1080},
  '16x9': {width: 1920, height: 1080},
  '4x3': {width: 1440, height: 1080},
} as const;
export type AspectRatio = keyof typeof ASPECT_RATIOS;
