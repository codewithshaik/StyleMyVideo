import {PRESETS} from '../presets';
import type {SceneGraph, WordStamp} from '../scene-graph/types';

export type Manifest = {
  id: string;
  preset: string;
  /** Footage path, absolute or relative to the job folder. */
  video?: string;
  /** Optional separate VO/music; defaults to the video's own audio. */
  audio?: string;
  /** Optional script; when given, its words replace Whisper's spelling. */
  script?: string;
  /** Optional "start end word" timing file (e.g. lyrics) used instead of Whisper. */
  timedWords?: string;
  aspectRatios?: string[];
  fps?: number;
  language?: string;
  whisperModel?: string;
  params?: Record<string, unknown>;
};

/**
 * Rule-based: align script words onto Whisper timings when the counts are close,
 * so captions use the writer's spelling but the speaker's timing.
 */
export function alignScript(words: WordStamp[], script?: string): WordStamp[] {
  if (!script) return words;
  const scripted = script.split(/\s+/).filter(Boolean);
  if (!scripted.length || Math.abs(scripted.length - words.length) > Math.max(2, words.length * 0.1)) return words;
  return words.map((w, i) => ({...w, word: scripted[Math.min(i, scripted.length - 1)]}));
}

export function buildSceneGraph(args: {
  manifest: Manifest; words: WordStamp[]; beats: number[]; fps: number; duration: number;
  media: SceneGraph['media']; sourceSize?: SceneGraph['sourceSize']; subjectAnchor?: SceneGraph['subjectAnchor']; script?: string;
}): SceneGraph {
  const preset = PRESETS[args.manifest.preset];
  if (!preset) throw new Error(`Unknown preset "${args.manifest.preset}". Known: ${Object.keys(PRESETS).join(', ')}`);
  if (preset.status !== 'ready' || !preset.build) throw new Error(`Preset "${preset.id}" is planned but not built yet (needs ${preset.primitives.join(', ')}).`);
  const words = alignScript(args.words, args.script);
  const durationInFrames = Math.max(1, Math.round(args.duration * args.fps));
  const scenes = preset.build({words, beats: args.beats, fps: args.fps, durationInFrames, hasSubject: Boolean(args.media.subject)},
    args.manifest.params ?? {});
  return {version: 1, jobId: args.manifest.id, preset: preset.id, fps: args.fps, durationInFrames,
    media: args.media, sourceSize: args.sourceSize, subjectAnchor: args.subjectAnchor, words, beats: args.beats, scenes};
}
