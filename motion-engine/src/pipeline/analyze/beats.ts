import {readFile} from 'node:fs/promises';
import {cached} from '../util';

/**
 * Beat/onset detection is build stage 5 (BeatCut). Until then a job can supply
 * analysis/beats.json ([seconds...]) by hand; otherwise no beats are used.
 */
export async function beats(file: string): Promise<number[]> {
  return cached(file) ? (JSON.parse(await readFile(file, 'utf8')) as number[]) : [];
}
