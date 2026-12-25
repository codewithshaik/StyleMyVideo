import type {AspectRatio, Scene, WordStamp} from '../scene-graph/types';
import type {InfoItem} from '../primitives/Infographic';
import type {Clip} from '../primitives/BeatCut';

export type SfxKit = Partial<Record<'whoosh' | 'impact' | 'pop' | 'riser' | 'click' | 'ding' | 'glitch' | 'shutter', string>>;

export type PresetContext = {
  words: WordStamp[];
  beats: number[];
  downbeats: number[];
  fps: number;
  durationInFrames: number;
  hasSubject: boolean;
  /** Photo paths (public-dir relative), in order. */
  photos: string[];
  /** Extra video clips (public-dir relative) for B-roll / beat cuts. */
  clips: Clip[];
  /** Per clip: face [cx, cy, height] every 0.1 s (normalised), so crops keep the speaker framed. */
  clipHeads?: [number, number, number][][];
  /** Named screen crops (manifest `plates`), copied without recompression. */
  plates?: Record<string, string>;
  /** Speaker ids with who is talking when (podcast). */
  speakers: string[];
  turns: {speaker: string; start: number; end: number}[];
  /** Script lines (script.txt split on lines), used for titles, collage beats, CTAs. */
  lines: string[];
  title?: string;
  subtitle?: string;
  cta?: string;
  data: InfoItem[];
  /** Indices into words of the loudest moments. */
  emphasis: number[];
  tone: string;
  sfx: SfxKit;
  /** Peak offset and length of each kit sound (s), for frame-exact alignment. */
  sfxTiming?: Partial<Record<keyof SfxKit, {peak: number; dur: number; attack?: number; start?: number; end?: number}>>;
  /** Sprite images from the library (e.g. Kenney particles), public-dir relative. */
  sprites: string[];
  hasTrack: boolean;
  /** Footage scene-change times (seconds). */
  sceneCuts: number[];
};

/**
 * A preset is configuration: which primitives it uses, their default params,
 * and how to lay analysis output onto the timeline. It never draws anything.
 */
export type Preset = {
  id: string;
  label: string;
  primitives: string[];
  aspectRatios: AspectRatio[];
  defaults: Record<string, unknown>;
  /** Which inputs a job needs (checked by the job runner). */
  needs: ('video' | 'subject' | 'photos' | 'clips' | 'music' | 'speech' | 'speakers' | 'track' | 'data')[];
  status: 'ready' | 'planned';
  build: (ctx: PresetContext, params: Record<string, unknown>) => Scene[];
};
