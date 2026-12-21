import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {ENGINE_ROOT, TOOLS, cached, log, run} from '../util';

export type BeatAnalysis = {tempo: number; beats: number[]; onsets: number[]; downbeats: number[]; energy: [number, number][]};

/** Beats/onsets/downbeats/energy via librosa (scripts/py/beats.py). Cached as JSON. */
export async function analyzeAudio(audio: string, outFile: string, force = false): Promise<BeatAnalysis> {
  if (!cached(outFile, force)) {
    log(`beat/onset analysis on ${path.basename(audio)}`);
    await run(TOOLS.python, ['-I', path.join(ENGINE_ROOT, 'scripts/py/beats.py'), audio, outFile], {quiet: true});
  }
  return JSON.parse(await readFile(outFile, 'utf8'));
}

/** Scene-change times (seconds) with ffmpeg's scdet filter. */
export async function detectScenes(video: string, threshold = 10): Promise<number[]> {
  const out = await run(TOOLS.ffmpeg, ['-v', 'info', '-i', video, '-vf', `scdet=threshold=${threshold}`, '-f', 'null', '-'], {quiet: true, stderr: true});
  return [...out.matchAll(/lavfi\.scd\.time:\s*([\d.]+)/g)].map((m) => Number(m[1]));
}

/** Indices of the loudest words (speech energy), used as "important moments" for emphasis. */
export function emphasisWords(words: {start: number; end: number}[], energy: [number, number][], share = 0.15): number[] {
  if (!energy.length || !words.length) return [];
  const at = (t: number) => energy[Math.min(energy.length - 1, Math.max(0, Math.round(t * 10)))][1];
  const scored = words.map((w, i) => ({i, e: (at(w.start) + at((w.start + w.end) / 2) + at(w.end)) / 3}));
  const n = Math.max(1, Math.round(words.length * share));
  return scored.sort((a, b) => b.e - a.e).slice(0, n).map((s) => s.i).sort((a, b) => a - b);
}

const TONES: Record<string, string[]> = {
  energetic: ['amazing', 'insane', 'crazy', 'best', 'huge', 'wow', 'fire', 'love', 'now', 'fast', 'win', 'boom', 'guys'],
  luxury: ['luxury', 'premium', 'elegant', 'exclusive', 'stunning', 'view', 'villa', 'estate', 'marble', 'pool', 'designer'],
  calm: ['calm', 'peace', 'slow', 'quiet', 'gentle', 'relax', 'home', 'cozy', 'warm'],
  serious: ['history', 'war', 'report', 'data', 'research', 'study', 'because', 'problem', 'why', 'economy'],
  festive: ['christmas', 'holiday', 'santa', 'gift', 'snow', 'merry', 'festive', 'winter', 'new year'],
};
/** Keyword tone guess from the transcript/script: a heuristic stand-in for emotion detection. */
export function guessTone(text: string): {tone: string; scores: Record<string, number>} {
  const t = text.toLowerCase();
  const scores = Object.fromEntries(Object.entries(TONES).map(([k, ws]) => [k, ws.reduce((n, w) => n + (t.split(w).length - 1), 0)]));
  const tone = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  return {tone: tone[1] > 0 ? tone[0] : 'neutral', scores};
}

export async function readTrack(file: string) {
  return JSON.parse(await readFile(file, 'utf8')) as ([number, number] | null)[];
}

export async function trackPoint(video: string, pt: {x: number; y: number; t?: number}, outFile: string, force = false) {
  if (!cached(outFile, force)) {
    log('tracking point (OpenCV LK)');
    await run(TOOLS.python, ['-I', path.join(ENGINE_ROOT, 'scripts/py/track.py'), video, String(pt.x), String(pt.y), String(pt.t ?? 0), outFile], {quiet: true});
  }
  return readTrack(outFile);
}
