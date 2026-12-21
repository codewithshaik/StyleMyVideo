import {spawn} from 'node:child_process';
import path from 'node:path';
import {ENGINE_ROOT, TOOLS, cached, log, run} from '../util';

/**
 * Person matte -> VP9 WebM with alpha (subject.webm), composited by <SubjectLayer>.
 * MediaPipe runs in scripts/py/segment.py and streams 8-bit masks into ffmpeg,
 * which merges them with the proxy's colour as the alpha channel.
 */
export async function segment(proxy: string, outFile: string, size: {width: number; height: number}, fps: number, force = false) {
  if (cached(outFile, force)) return outFile;
  log('segmenting subject (MediaPipe)');
  const py = spawn(TOOLS.python, ['-I', path.join(ENGINE_ROOT, 'scripts/py/segment.py'), proxy, TOOLS.matteModel, outFile.replace(/\.webm$/, '.anchor.json')],
    {stdio: ['ignore', 'pipe', 'pipe']});
  const ff = spawn(TOOLS.ffmpeg, ['-y', '-v', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${size.width}x${size.height}`, '-r', String(fps), '-i', 'pipe:0',
    '-i', proxy,
    '-filter_complex', '[1:v]format=rgba[c];[0:v]format=gray[m];[c][m]alphamerge,format=yuva420p[o]',
    '-map', '[o]', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '28',
    '-deadline', 'realtime', '-cpu-used', '8', '-row-mt', '1', '-auto-alt-ref', '0', outFile],
  {stdio: ['pipe', 'ignore', 'pipe']});
  py.stdout.pipe(ff.stdin);
  let pyErr = '', ffErr = '';
  py.stderr.on('data', (d) => (pyErr += d));
  ff.stderr.on('data', (d) => (ffErr += d));
  const done = (p: ReturnType<typeof spawn>, name: string, err: () => string) => new Promise<void>((res, rej) =>
    p.on('close', (c) => (c === 0 ? res() : rej(new Error(`${name} exited ${c}: ${err().slice(-1200)}`)))));
  await Promise.all([done(py, 'segment.py', () => pyErr), done(ff, 'ffmpeg', () => ffErr)]);
  return outFile;
}

/** Background with the person removed (temporal median + inpaint), for moves that separate subject and background. */
export async function cleanPlate(proxy: string, subject: string, outFile: string, force = false) {
  if (cached(outFile, force)) return outFile;
  log('building clean plate');
  await run(TOOLS.python, ['-I', path.join(ENGINE_ROOT, 'scripts/py/cleanplate.py'), proxy, subject, outFile]);
  return outFile;
}
