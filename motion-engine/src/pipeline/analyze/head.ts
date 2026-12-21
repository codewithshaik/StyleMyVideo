import {existsSync} from 'node:fs';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {ENGINE_ROOT, TOOLS, cached, log, run} from '../util';

/** MediaPipe BlazeFace short-range (Apache-2.0). Downloaded once if missing. */
export const FACE_MODEL = process.env.FACE_MODEL ?? path.join(os.homedir(), 'AIVideoTools/models/blaze_face_short_range.tflite');
const FACE_URL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite';

async function ensureModel() {
  if (existsSync(FACE_MODEL)) return;
  log('downloading face model (BlazeFace, Apache-2.0)');
  await mkdir(path.dirname(FACE_MODEL), {recursive: true});
  const res = await fetch(FACE_URL);
  if (!res.ok) throw new Error(`face model download failed: HTTP ${res.status}`);
  await writeFile(FACE_MODEL, Buffer.from(await res.arrayBuffer()));
}

/** Smoothed per-frame face centre + height for a proxy video (cached). */
export async function headTrack(proxy: string, out: string, force = false): Promise<([number, number, number] | null)[]> {
  if (!cached(out, force)) {
    await ensureModel();
    log('tracking head (face detection)');
    await run(TOOLS.python, ['-I', path.join(ENGINE_ROOT, 'scripts/py/head.py'), proxy, FACE_MODEL, out], {quiet: true});
  }
  return JSON.parse(await readFile(out, 'utf8')).track;
}
