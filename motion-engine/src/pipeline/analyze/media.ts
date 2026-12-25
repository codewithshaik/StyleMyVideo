import path from 'node:path';
import {TOOLS, cached, log, run} from '../util';

export type MediaInfo = {width: number; height: number; duration: number};

export async function probe(file: string): Promise<MediaInfo> {
  const json = JSON.parse(await run(TOOLS.ffprobe, ['-v', 'error', '-print_format', 'json',
    '-show_streams', '-show_format', file], {quiet: true}));
  const v = json.streams.find((s: any) => s.codec_type === 'video');
  return {width: v?.width ?? 0, height: v?.height ?? 0, duration: Number(json.format.duration)};
}

/**
 * Normalise the source into an H.264 proxy (rotation applied, long side 1920,
 * constant fps) plus a 16 kHz mono WAV for Whisper and an AAC track for the render.
 */
export async function makeProxy(source: string, outDir: string, fps: number, force = false) {
  const proxy = path.join(outDir, 'proxy.mp4');
  const wav = path.join(outDir, 'speech.wav');
  const audio = path.join(outDir, 'audio.m4a');
  if (!cached(proxy, force)) {
    log('making proxy');
    await run(TOOLS.ffmpeg, ['-y', '-v', 'error', '-i', source, '-an', '-vf',
      `scale='if(gt(iw,ih),1920,-2)':'if(gt(iw,ih),-2,1920)':flags=lanczos,fps=${fps},format=yuv420p`,
      '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', '-movflags', '+faststart', proxy]);
  }
  if (!cached(wav, force)) await run(TOOLS.ffmpeg, ['-y', '-v', 'error', '-i', source, '-vn', '-ac', '1', '-ar', '16000', wav]);
  if (!cached(audio, force)) await run(TOOLS.ffmpeg, ['-y', '-v', 'error', '-i', source, '-vn', '-c:a', 'aac', '-b:a', '192k', audio]);
  return {proxy, wav, audio, info: await probe(proxy)};
}

/** Proxy any extra clip (B-roll, a speaker camera) the same way as the main video. */
export async function proxyClip(source: string, out: string, fps: number, force = false) {
  if (!cached(out, force)) {
    await run(TOOLS.ffmpeg, ['-y', '-v', 'error', '-i', source, '-an', '-vf',
      `scale='if(gt(iw,ih),1920,-2)':'if(gt(iw,ih),-2,1920)':flags=lanczos,fps=${fps},format=yuv420p`,
      '-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-g', '10', '-bf', '0', out]); // dense keyframes: many copies of a clip seek at once
  }
  return {file: out, info: await probe(out)};
}

/** Photos are normalised to JPEG, long side <= 2160, rotation applied. */
export async function preparePhoto(source: string, out: string, force = false) {
  if (!cached(out, force)) {
    await run(TOOLS.ffmpeg, ['-y', '-v', 'error', '-i', source, '-vf',
      "scale='if(gt(iw,ih),min(2160,iw),-2)':'if(gt(iw,ih),-2,min(2160,ih))'", '-q:v', '3', '-frames:v', '1', out]);
  }
  return out;
}

/** Any audio (VO, music, a speaker's mic) -> AAC for the render + 16 kHz WAV for Whisper. */
export async function prepareAudio(source: string, base: string, force = false) {
  const m4a = `${base}.m4a`, wav = `${base}.wav`;
  if (!cached(m4a, force)) await run(TOOLS.ffmpeg, ['-y', '-v', 'error', '-i', source, '-vn', '-c:a', 'aac', '-b:a', '192k', m4a]);
  if (!cached(wav, force)) await run(TOOLS.ffmpeg, ['-y', '-v', 'error', '-i', source, '-vn', '-ac', '1', '-ar', '16000', wav]);
  const dur = Number((await run(TOOLS.ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', m4a], {quiet: true})).trim());
  return {m4a, wav, duration: dur};
}
