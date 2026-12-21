/**
 * Remotion Lambda (AWS) for batch / parallel renders. Needs AWS credentials
 * (REMOTION_AWS_ACCESS_KEY_ID / REMOTION_AWS_SECRET_ACCESS_KEY, see
 * https://www.remotion.dev/docs/lambda/setup) and costs money per render, so
 * every command that creates AWS resources requires --confirm.
 *
 *   npm run lambda -- deploy --region=us-east-1 --confirm        # bucket + function (once)
 *   npm run lambda -- render --job=<id> [--ratios=9x16,1x1] --confirm
 *
 * Each job is deployed as its own site because the job's analysis folder is the public dir.
 */
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {deployFunction, deploySite, getOrCreateBucket, getRenderProgress, renderMediaOnLambda} from '@remotion/lambda';
import type {AwsRegion} from '@remotion/lambda';
import {ENGINE_ROOT, jobDir, log} from './util';
import type {SceneGraph} from '../scene-graph/types';

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const region = (arg('region') ?? process.env.REMOTION_AWS_REGION ?? 'us-east-1') as AwsRegion;
const cmd = process.argv[2];

async function main() {
  if (!process.argv.includes('--confirm')) {
    console.log(`Dry run (${cmd ?? 'no command'} in ${region}). This creates AWS resources and bills your account; re-run with --confirm.`);
    return;
  }
  if (!process.env.REMOTION_AWS_ACCESS_KEY_ID && !process.env.AWS_ACCESS_KEY_ID) throw new Error('No AWS credentials in the environment.');
  const {bucketName} = await getOrCreateBucket({region});
  if (cmd === 'deploy') {
    const fn = await deployFunction({region, timeoutInSeconds: 240, memorySizeInMb: 3009, diskSizeInMb: 10240, createCloudWatchLogGroup: true});
    log(`function ${fn.functionName} (${fn.alreadyExisted ? 'existing' : 'new'}), bucket ${bucketName}`);
    return;
  }
  if (cmd === 'render') {
    const id = arg('job');
    if (!id) throw new Error('--job=<id> is required');
    const timeline: SceneGraph = JSON.parse(await readFile(path.join(jobDir(id), 'timeline.json'), 'utf8'));
    const {serveUrl} = await deploySite({region, bucketName, entryPoint: path.join(ENGINE_ROOT, 'src/index.ts'), siteName: `job-${id}`,
      options: {publicDir: path.join(jobDir(id), 'analysis')}});
    const functionName = arg('function') ?? process.env.REMOTION_LAMBDA_FUNCTION;
    if (!functionName) throw new Error('--function=<name> (from `deploy`) or REMOTION_LAMBDA_FUNCTION is required');
    for (const ratio of arg('ratios')?.split(',') ?? ['9x16']) {
      const {renderId, bucketName: outBucket} = await renderMediaOnLambda({region, functionName, serveUrl, composition: `Job-${ratio}`,
        inputProps: {timeline}, codec: 'h264', chromiumOptions: {gl: 'swangle'}, framesPerLambda: 60});
      for (;;) {
        const p = await getRenderProgress({renderId, bucketName: outBucket, functionName, region});
        if (p.fatalErrorEncountered) throw new Error(p.errors.map((e) => e.message).join('\n'));
        if (p.done) { log(`${id} ${ratio}: ${p.outputFile}`); break; }
        log(`${id} ${ratio} ${Math.round(p.overallProgress * 100)}%`);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
    return;
  }
  throw new Error('Commands: deploy | render');
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
