import {spawn} from 'node:child_process';
import {access, mkdir, open, rm} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join, delimiter, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const runtime = fileURLToPath(new URL('./.runtime/',import.meta.url));
const binary = process.env.REELCRAFT_LTX_BIN || join(runtime,'ltx-2-mlx','.venv','bin','ltx-2-mlx');
const model = process.env.REELCRAFT_LTX_MODEL || 'dgrauet/ltx-2.3-mlx-q4';
const workspace = join(runtime,'jobs');
const prepare = fileURLToPath(new URL('./prepare-model.py',import.meta.url));
let active;

export async function localEngineReady() {
  try {
    await access(binary,constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
function geometry(ratio) {
  return {'9:16':[320,576],'16:9':[576,320],'1:1':[384,384]}[ratio] ?? [576,320];
}
export async function startLocalJob(id,job,{prompt,ratio}) {
  if (active) throw Object.assign(new Error('Local AI is busy. Wait for the current render or cancel it.'),{status:409});
  active = id;
  try {
    if (!await localEngineReady()) {
      throw Object.assign(new Error('The local LTX-MLX engine is still missing. See the Style My Video README for setup.'),{status:503});
    }
    const run = join(workspace,id);
    await mkdir(run,{recursive:true});
    const output = join(run,'clip.mp4'), log = await open(join(run,'render.log'),'w');
    const [width,height] = geometry(ratio);
    const cli = resolve(binary);
    const args = [
      'generate','--prompt='+prompt,'--model',model,'--distilled','--low-ram',
      '-W',String(width),'-H',String(height),'-f','49','--frame-rate','24','-o',output,
    ];
    const command = process.env.REELCRAFT_LTX_BIN ? cli : join(dirname(cli),'python');
    const child = spawn(command,command === cli ? args : [prepare,cli,...args],{
      cwd:run,
      env:{...process.env,HF_HOME:process.env.HF_HOME || join(runtime,'huggingface'),
        PATH:[runtime,dirname(resolve(binary)),process.env.PATH].join(delimiter),
        HF_HUB_DISABLE_XET:process.env.HF_HUB_DISABLE_XET || '1',
        PYTHONUNBUFFERED:'1'},
      stdio:['ignore',log.fd,log.fd],
    });
    job.phase = 'Local AI is loading weights or rendering the draft…';
    const timeout = setTimeout(()=>child.kill('SIGTERM'),45*60*1000);
    timeout.unref();
    job.cancel = () => {
      job.cancelled = true;
      child.kill('SIGTERM');
    };
    job.cleanup = () => rm(run,{recursive:true,force:true});
    child.once('error', error => {
      job.error = 'Could not start the local AI engine.';
      console.error('Local engine:',error.message);
    });
    child.once('close', async code => {
      clearTimeout(timeout);
      try {
        await log.close();
        if (job.cancelled) job.error = 'Local generation cancelled.';
        else if (code !== 0 || job.error) throw new Error('exit ' + code);
        else {
          await access(output,constants.R_OK);
          job.localFile = output;
        }
      } catch {
        job.error ||= 'Local generation failed. See .runtime/jobs/' + id + '/render.log for details.';
      } finally {
        if (active === id) active = undefined;
        job.cancel = undefined;
      }
    });
  } catch (error) {
    active = undefined;
    throw error;
  }
}
