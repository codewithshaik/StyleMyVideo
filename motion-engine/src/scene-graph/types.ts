/** Word-level timestamp, in seconds, as produced by transcribe.ts (Whisper). */
export type WordStamp = {word: string; start: number; end: number};

export type Layer =
  | 'background'
  | 'cutout'
  | 'text'
  | 'caption'
  | 'infographic'
  | 'text3d'
  | 'ribbon';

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
  /** Paths relative to Remotion's public dir (passed to staticFile). */
  media: {video?: string; subject?: string; audio?: string};
  /** Source footage size, used to cover-fit into any output frame. */
  sourceSize?: {width: number; height: number};
  /** Where the subject's head sits in the source (normalised), from segment.ts. */
  subjectAnchor?: {top: number; cx: number};
  words: WordStamp[];
  beats: number[];
  scenes: Scene[];
};

export const ASPECT_RATIOS = {
  '9x16': {width: 1080, height: 1920},
  '1x1': {width: 1080, height: 1080},
  '16x9': {width: 1920, height: 1080},
  '4x3': {width: 1440, height: 1080},
} as const;
export type AspectRatio = keyof typeof ASPECT_RATIOS;
