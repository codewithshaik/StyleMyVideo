import {PRESETS} from '../presets';
import {effectScenes, effectsNeedSubject, type EffectRequest} from '../scene-graph/effects';
import type {PresetContext} from '../presets/types';
import type {SceneGraph, Speaker, WordStamp} from '../scene-graph/types';
import type {InfoItem} from '../primitives/Infographic';

export type Manifest = {
  id: string;
  /** A preset id, or "auto" to pick one from the inputs and tone. */
  preset: string;
  /** Footage path, absolute or relative to the job folder. */
  video?: string;
  /** Voice-over; defaults to the video's own audio. */
  audio?: string;
  /** Music bed: drives beats for cuts and pulses. */
  music?: string;
  musicVolume?: number;
  /** Script: its words replace Whisper's spelling; its lines feed titles, labels and collage sections. */
  script?: string;
  /** "start end word" timing file used instead of Whisper. */
  timedWords?: string;
  /** LRC lyrics file (beat-cut vlog). */
  lyrics?: string;
  /** Photo files, or one folder of photos. */
  photos?: string[] | string;
  /** B-roll clips. */
  clips?: string[];
  /** Named interface crops for app-promo (home, subs, layouts, color, polish, detect, preview, post), copied losslessly. */
  plates?: Record<string, string>;
  /** Podcast speakers, one camera (and optional mic) each. */
  speakers?: {id: string; name?: string; video: string; audio?: string}[];
  /** Point to track for tracked 3D text (normalised, at time t). */
  trackPoint?: {x: number; y: number; t?: number};
  title?: string;
  subtitle?: string;
  cta?: string;
  data?: InfoItem[];
  aspectRatios?: string[];
  fps?: number;
  /** Seconds, for jobs without footage or audio. */
  duration?: number;
  language?: string;
  whisperModel?: string;
  /** Add library SFX (whoosh, pops, impacts) automatically. Default true. */
  sfx?: boolean;
  params?: Record<string, unknown>;
  /** Extra effects on top of the style: camera moves, compositing, typography, grades (see effects.ts). */
  effects?: EffectRequest[];
  /** Film grade for the whole video, e.g. "dune" (same as an effect "grade:dune"). */
  grade?: string;
  /** Green-screen footage: key this colour out instead of AI matting, e.g. "#00ff00". */
  chromaKey?: string;
  /** Replacement background image for green screen / background replace. */
  background?: string;
};

/** Use the script's spelling on the speaker's timing when word counts are close. */
export function alignScript(words: WordStamp[], script?: string): WordStamp[] {
  if (!script) return words;
  const scripted = script.split(/\s+/).filter(Boolean);
  if (!scripted.length || Math.abs(scripted.length - words.length) > Math.max(2, words.length * 0.1)) return words;
  return words.map((w, i) => ({...w, word: scripted[Math.min(i, scripted.length - 1)]}));
}

/** Rule-based style choice from what the job contains (the "choose motion style" step). */
export function pickPreset(m: Manifest, has: {photos: number; clips: number; music: boolean; speech: boolean; speakers: number; track: boolean}, tone: string): string {
  if (has.speakers > 1) return 'podcast-editorial-16x9';
  if (has.clips >= 2 && has.music) return 'beat-cut-vlog-lyrics';
  if (tone === 'festive' && has.photos) return 'christmas-paper-collage';
  if (has.track) return 'real-estate-tracked-3d-text';
  if (has.photos && !m.video) {
    if (tone === 'serious' || (m.title && /history|story|documentary/i.test(m.title))) return 'vox-style-collage';
    if (m.data?.length || tone === 'luxury') return '3d-real-estate-flythrough';
    return has.speech ? 'real-estate-bounce' : 'vox-style-collage';
  }
  if (m.data?.length && m.cta) return 'ai-ad-reels-pro';
  if (tone === 'luxury' || tone === 'calm') return 'elegant-flow';
  return 'word-behind-head';
}

export function buildSceneGraph(args: {
  manifest: Manifest; preset: string; ctx: Omit<PresetContext, 'durationInFrames'>; duration: number;
  media: SceneGraph['media']; sourceSize?: SceneGraph['sourceSize']; subjectAnchor?: SceneGraph['subjectAnchor']; headTrack?: SceneGraph['headTrack'];
  speakers?: Speaker[]; track?: SceneGraph['track'];
}): SceneGraph {
  const preset = PRESETS[args.preset];
  if (!preset) throw new Error(`Unknown preset "${args.preset}". Known: ${Object.keys(PRESETS).join(', ')}`);
  const durationInFrames = Math.max(1, Math.round(args.duration * args.ctx.fps));
  const scenes = preset.build({...args.ctx, durationInFrames}, args.manifest.params ?? {});
  const reqs = [...(args.manifest.effects ?? []), ...(args.manifest.grade ? [{effect: `grade:${args.manifest.grade}`}] : [])];
  if (reqs.length) {
    const subjectZ = scenes.find((x) => x.layer === 'cutout')?.z ?? 20;
    const extra = effectScenes(reqs, {fps: args.ctx.fps, durationInFrames, subjectZ, preset: preset.id,
      sound: args.manifest.sfx === false ? null : {sfx: args.ctx.sfx, sfxTiming: args.ctx.sfxTiming}});
    // Effects that composite behind the subject need a cut-out layer even if the style has none.
    if (effectsNeedSubject(reqs) && args.media.subject && !scenes.some((x) => x.layer === 'cutout'))
      scenes.push({id: 'fx-subject', layer: 'cutout', z: subjectZ, preset: preset.id, startFrame: 0, endFrame: durationInFrames, params: {}});
    for (const x of extra) if (x.params.kind === 'green-screen-bg' && args.manifest.background) x.params.image = 'background.jpg';
    scenes.push(...extra);
  }
  return {version: 1, jobId: args.manifest.id, preset: preset.id, fps: args.ctx.fps, durationInFrames, media: args.media,
    sourceSize: args.sourceSize, subjectAnchor: args.subjectAnchor, headTrack: args.headTrack, speakers: args.speakers, words: args.ctx.words,
    beats: args.ctx.beats, downbeats: args.ctx.downbeats, track: args.track, scenes};
}

/** Who is talking when: loudest speaker per 0.1 s window, smoothed, with a minimum turn length. */
export function speakerTurns(energies: {speaker: string; energy: [number, number][]}[], duration: number, minTurn = 1.2) {
  if (energies.length < 2) return energies.length ? [{speaker: energies[0].speaker, start: 0, end: duration}] : [];
  const steps = Math.ceil(duration * 10);
  const loud: string[] = [];
  for (let i = 0; i < steps; i++) {
    // 1 s moving average so breaths and short "mm" don't flip the camera
    let best = energies[0].speaker, bestV = -1;
    for (const e of energies) {
      let v = 0; for (let k = Math.max(0, i - 5); k <= Math.min(e.energy.length - 1, i + 5); k++) v += e.energy[k]?.[1] ?? 0;
      if (v > bestV) { bestV = v; best = e.speaker; }
    }
    loud.push(best);
  }
  const turns: {speaker: string; start: number; end: number}[] = [];
  loud.forEach((s, i) => {
    const t = i / 10;
    const last = turns[turns.length - 1];
    if (last && last.speaker === s) last.end = t + 0.1; else turns.push({speaker: s, start: t, end: t + 0.1});
  });
  // Merge turns shorter than minTurn into the previous one.
  const merged: typeof turns = [];
  for (const t of turns) {
    const last = merged[merged.length - 1];
    if (last && (t.end - t.start < minTurn || last.speaker === t.speaker)) last.end = t.end; else merged.push({...t});
  }
  return merged;
}
