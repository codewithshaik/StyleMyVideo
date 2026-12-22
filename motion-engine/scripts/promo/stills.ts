/**
 * Preview stills of an app-promo job, without rendering the film: one frame per beat you name, for the preview sheet.
 *   SCALE=0.5 npx tsx scripts/promo/stills.ts <job> <9x16|16x9> <outdir> <beat,beat,...>   (writes 00.jpg, 01.jpg, ...)
 * Reads jobs/<job>/timeline.json, so build that first (run-job with --no-render, or an earlier render).
 */
import {bundle} from '@remotion/bundler'; import {selectComposition, renderStill, openBrowser} from '@remotion/renderer';
import {readFileSync, mkdirSync} from 'node:fs'; import path from 'node:path'; import {browserExecutable} from '../../src/browser';
const [job, ratio, out, list] = process.argv.slice(2); if (!list) throw new Error('Usage: stills.ts <job> <ratio> <outdir> <beats>'); const root = path.resolve('.'); mkdirSync(out, {recursive: true});
const tl = JSON.parse(readFileSync(`jobs/${job}/timeline.json`, 'utf8')); tl.scenes = tl.scenes.filter((s: any) => s.layer !== 'sfx');
const fpb: number = tl.scenes.find((x: any) => x.params?.fpb).params.fpb;
const serveUrl = await bundle({entryPoint: path.join(root, 'src/index.ts'), publicDir: path.join(root, `jobs/${job}/analysis`)});
const chromiumOptions = {gl: 'angle' as const}; const inputProps = {timeline: tl};
const browser = await openBrowser('chrome', {browserExecutable, chromiumOptions});
const composition = await selectComposition({serveUrl, id: `Job-${ratio}`, inputProps, browserExecutable, chromiumOptions, puppeteerInstance: browser});
const beats = list.split(',').map(Number); let i = 0;
await Promise.all([0, 1, 2].map(async () => { while (i < beats.length) { const k = i++; await renderStill({composition, serveUrl, inputProps, frame: Math.min(composition.durationInFrames - 1, Math.round(beats[k] * fpb)), output: path.join(out, `${String(k).padStart(2, '0')}.jpg`), imageFormat: 'jpeg', scale: Number(process.env.SCALE ?? 0.5), browserExecutable, chromiumOptions, puppeteerInstance: browser}); } }));
await browser.close({silent: true}); process.exit(0);
