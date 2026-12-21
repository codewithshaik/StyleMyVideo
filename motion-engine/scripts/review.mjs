#!/usr/bin/env node
// Review sheet for a render (Motion Design skill step: look at the frames, not just the holds):
//   node scripts/review.mjs <video.mp4> [out.jpg] [--fps=2]
// Tiles frames at --fps into one labelled sheet and prints loudness (integrated LUFS, true peak).
import {execFileSync, spawnSync} from 'node:child_process';
const [video, outArg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!video) { console.error('Usage: node scripts/review.mjs <video.mp4> [out.jpg] [--fps=2]'); process.exit(1); }
const rate = Number(process.argv.find((a) => a.startsWith('--fps='))?.split('=')[1] ?? 2);
const out = outArg ?? video.replace(/\.mp4$/i, '.sheet.jpg');
const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video]).toString());
const n = Math.max(1, Math.ceil(dur * rate)), cols = 6, rows = Math.ceil(n / cols);
// trim with -t, then tile, then -frames:v 1 (tile counts sheets, not frames)
execFileSync('ffmpeg', ['-v', 'error', '-y', '-t', String(dur), '-i', video, '-vf',
  `fps=${rate},scale=320:-2,tile=${cols}x${rows}:padding=4`, '-frames:v', '1', out]);
const loud = spawnSync('ffmpeg', ['-hide_banner', '-i', video, '-af', 'loudnorm=print_format=summary', '-f', 'null', '-']).stderr?.toString() ?? '';
const pick = (k) => (loud.match(new RegExp(`${k}:\\s*(-?[\\d.]+|-inf)`)) ?? [])[1];
console.log(JSON.stringify({sheet: out, seconds: +dur.toFixed(2), frames: n, lufs: pick('Input Integrated'), truePeak: pick('Input True Peak')}));
