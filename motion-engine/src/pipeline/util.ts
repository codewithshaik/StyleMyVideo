import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const ENGINE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const jobDir = (id: string) => path.join(ENGINE_ROOT, 'jobs', id);

/** Tool locations; override with env vars on other machines. */
export const TOOLS = {
  ffmpeg: process.env.FFMPEG ?? 'ffmpeg',
  ffprobe: process.env.FFPROBE ?? 'ffprobe',
  whisper: process.env.WHISPER_BIN ?? 'whisper',
  python: process.env.MEDIAPIPE_PYTHON ?? path.join(process.env.HOME ?? '', 'AIVideoTools/mediapipe-env/bin/python'),
  matteModel: process.env.MATTE_MODEL ?? path.resolve(ENGINE_ROOT, '../public/vision/person.tflite'),
};

export const run = (cmd: string, args: string[], opts: {quiet?: boolean; stderr?: boolean} = {}) =>
  new Promise<string>((resolve, reject) => {
    const child = spawn(cmd, args, {stdio: ['ignore', 'pipe', 'pipe']});
    let out = '', err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(opts.stderr ? out + err : out)
      : reject(new Error(`${path.basename(cmd)} exited ${code}: ${err.slice(-1500)}`)));
    if (!opts.quiet) process.stderr.write(`$ ${path.basename(cmd)} ${args.slice(0, 6).join(' ')}…\n`);
  });

export const cached = (file: string, force = false) => existsSync(file) && !force;
export const log = (msg: string) => process.stderr.write(`[motion-engine] ${msg}\n`);
