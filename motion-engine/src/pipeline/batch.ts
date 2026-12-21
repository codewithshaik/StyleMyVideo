/**
 * Batch rendering on this machine: npm run batch -- [--jobs=a,b | --all] [--parallel=2] [--frames=0-90] [--ratios=9x16]
 * Analysis runs one job at a time (it already uses every core); renders run `parallel` jobs at once,
 * splitting the CPU between them. Writes jobs/batch-report.json.
 */
import os from 'node:os';
import {readdir, writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {runJob, type JobResult} from './run-job';
import {renderTimeline} from './render';
import {PRESETS} from '../presets';
import {ENGINE_ROOT, jobDir, log} from './util';
import type {AspectRatio} from '../scene-graph/types';

export async function batch(ids: string[], opts: {parallel?: number; frames?: [number, number]; ratios?: string[]; force?: boolean} = {}) {
  const parallel = Math.max(1, opts.parallel ?? 2);
  const report: {id: string; preset?: string; ok: boolean; seconds: number; outputs?: string[]; error?: string}[] = [];
  const ready: JobResult[] = [];
  for (const id of ids) {
    const t = Date.now();
    try { ready.push(await runJob(id, {render: false, force: opts.force})); }
    catch (e) { report.push({id, ok: false, seconds: (Date.now() - t) / 1000, error: String((e as Error).message ?? e)}); log(`${id} analysis failed: ${(e as Error).message}`); }
  }
  const perJob = Math.max(1, Math.floor(os.cpus().length / parallel));
  let next = 0;
  const worker = async () => {
    while (next < ready.length) {
      const job = ready[next++];
      const t = Date.now();
      try {
        const manifest = await import(path.join(jobDir(job.id), 'manifest.json'), {with: {type: 'json'}}).then((m) => m.default);
        const ratios = (opts.ratios ?? manifest.aspectRatios ?? [PRESETS[job.preset].aspectRatios[0]]) as AspectRatio[];
        const outputs: string[] = [];
        for (const ratio of ratios) outputs.push(await renderTimeline({timeline: job.timeline, publicDir: job.analysis, ratio,
          out: path.join(jobDir(job.id), 'out', `${job.id}-${ratio}.mp4`), frames: opts.frames, concurrency: perJob, quiet: true}));
        report.push({id: job.id, preset: job.preset, ok: true, seconds: (Date.now() - t) / 1000, outputs: outputs.map((o) => path.relative(ENGINE_ROOT, o))});
      } catch (e) {
        report.push({id: job.id, preset: job.preset, ok: false, seconds: (Date.now() - t) / 1000, error: String((e as Error).message ?? e).slice(0, 600)});
        log(`${job.id} render failed: ${(e as Error).message}`);
      }
    }
  };
  await Promise.all(Array.from({length: parallel}, worker));
  await writeFile(path.join(ENGINE_ROOT, 'jobs/batch-report.json'), JSON.stringify(report, null, 1));
  log(`batch: ${report.filter((r) => r.ok).length}/${ids.length} ok`);
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
  const all = process.argv.includes('--all');
  (async () => {
    const ids = all ? (await readdir(path.join(ENGINE_ROOT, 'jobs'))).filter((d) => !d.startsWith('_') && existsSync(path.join(jobDir(d), 'manifest.json')))
      : (arg('jobs')?.split(',') ?? []);
    if (!ids.length) { console.error('Usage: npm run batch -- --jobs=a,b | --all [--parallel=2] [--frames=0-90] [--ratios=9x16]'); process.exit(1); }
    const r = await batch(ids, {parallel: Number(arg('parallel') ?? 2), frames: arg('frames')?.split('-').map(Number) as [number, number] | undefined,
      ratios: arg('ratios')?.split(','), force: process.argv.includes('--force')});
    process.exit(r.every((x) => x.ok) ? 0 : 1);
  })();
}
