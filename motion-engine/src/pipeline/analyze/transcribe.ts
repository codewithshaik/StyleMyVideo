import {readFile, writeFile, mkdtemp, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {WordStamp} from '../../scene-graph/types';
import {TOOLS, cached, log, run} from '../util';

/** Whisper (openai-whisper CLI) with word timestamps -> [{word,start,end}]. */
export async function transcribe(wav: string, outFile: string, opts: {model?: string; language?: string; force?: boolean} = {}) {
  if (cached(outFile, opts.force)) return JSON.parse(await readFile(outFile, 'utf8')) as WordStamp[];
  log(`transcribing with whisper ${opts.model ?? 'small'}`);
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'whisper-'));
  try {
    const args = [wav, '--model', opts.model ?? 'small', '--word_timestamps', 'True',
      '--output_format', 'json', '--output_dir', tmp, '--fp16', 'False', '--verbose', 'False'];
    if (opts.language) args.push('--language', opts.language);
    await run(TOOLS.whisper, args);
    const raw = JSON.parse(await readFile(path.join(tmp, path.basename(wav).replace(/\.[^.]+$/, '') + '.json'), 'utf8'));
    const words = parseWhisper(raw);
    await writeFile(outFile, JSON.stringify(words, null, 1));
    return words;
  } finally {
    await rm(tmp, {recursive: true, force: true});
  }
}

export function parseWhisper(raw: {segments?: {words?: {word: string; start: number; end: number}[]}[]}): WordStamp[] {
  const out: WordStamp[] = [];
  for (const seg of raw.segments ?? []) for (const w of seg.words ?? []) {
    const word = w.word.trim();
    if (word) out.push({word, start: +w.start.toFixed(3), end: +Math.max(w.end, w.start + 0.05).toFixed(3)});
  }
  return out;
}

/** A lyrics/script file with "start end word" lines can replace Whisper as the timing source. */
export function parseTimedWords(text: string): WordStamp[] {
  return text.split('\n').map((l) => l.trim().split(/\s+/)).filter((p) => p.length >= 3)
    .map(([s, e, ...w]) => ({word: w.join(' '), start: Number(s), end: Number(e)}))
    .filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end));
}

/**
 * LRC lyrics ("[mm:ss.xx] line") -> word timings: each line's words are spread
 * evenly until the next line starts (capped at 0.6 s per word).
 */
export function parseLrc(text: string, songEnd?: number): WordStamp[] {
  const lines = text.split('\n').map((l) => l.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/)).filter(Boolean)
    .map((m) => ({t: Number(m![1]) * 60 + Number(m![2]), text: m![3].trim()})).filter((l) => l.text);
  const out: WordStamp[] = [];
  lines.forEach((l, i) => {
    const next = lines[i + 1]?.t ?? songEnd ?? l.t + 3;
    const ws = l.text.split(/\s+/);
    const per = Math.min(0.6, (next - l.t) / ws.length);
    ws.forEach((word, j) => out.push({word, start: +(l.t + j * per).toFixed(3), end: +(l.t + (j + 1) * per).toFixed(3)}));
  });
  return out;
}
