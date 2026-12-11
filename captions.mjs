import {execFile} from 'node:child_process';
import {mkdir,mkdtemp,open,readFile,rm} from 'node:fs/promises';
import {delimiter,join} from 'node:path';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';

const runtime = fileURLToPath(new URL('./.runtime/',import.meta.url));
const python = join(runtime,'ltx-2-mlx','.venv','bin','python');
const script = fileURLToPath(new URL('./transcribe.py',import.meta.url));
const limit = 80 * 1024 * 1024;
const runFile = promisify(execFile);
let busy = false;
export const whisperModels = {
  tiny:'mlx-community/whisper-tiny',
  base:'mlx-community/whisper-base-mlx',
  small:'mlx-community/whisper-small-mlx',
  turbo:'mlx-community/whisper-large-v3-turbo',
};

export async function transcribe(req, model = 'tiny') {
  const repo = whisperModels[model] || whisperModels.tiny;
  if (busy) throw Object.assign(new Error('A caption job is already running.'),{status:409});
  if (Number(req.headers['content-length'] || 0) > limit) {
    throw Object.assign(new Error('Auto captions accept up to 80 MB per clip.'),{status:413});
  }
  busy = true;
  let dir;
  try {
    await mkdir(runtime,{recursive:true});
    dir = await mkdtemp(join(runtime,'caption-'));
    const input = join(dir,'clip'), output = join(dir,'words.json'), wav = join(dir,'audio.wav');
    const file = await open(input,'w');
    let size = 0;
    try {
      for await (const chunk of req.iterator({destroyOnReturn:false})) {
        size += chunk.length;
        if (size > limit) throw Object.assign(new Error('Auto captions accept up to 80 MB per clip.'),{status:413});
        await file.writeFile(chunk);
      }
    } finally { await file.close(); }
    const options = {cwd:dir,timeout:(model==='turbo'||model==='small'?20:6)*60*1000,maxBuffer:1024*1024,
      env:{...process.env,PATH:[runtime,process.env.PATH].join(delimiter),
        HF_HOME:join(runtime,'huggingface'),HF_HUB_DISABLE_XET:'1'}};
    try {
      await runFile('ffmpeg',['-v','error','-nostdin','-i',input,'-map','0:a:0','-t','600','-ac','1','-ar','16000',wav],options);
    } catch (error) {
      if (error.stderr?.includes('matches no streams')) return [];
      throw error;
    }
    await runFile(python,[script,wav,output,repo],options);
    return JSON.parse(await readFile(output,'utf8'));
  } catch (error) {
    if (error.status) throw error;
    console.error('Caption engine:',String(error.stderr || error.message).slice(-1800));
    throw Object.assign(new Error('Local transcription could not finish. Check the Style My Video server log.'),{status:502});
  } finally {
    busy = false;
    if (dir) await rm(dir,{recursive:true,force:true}).catch(error=>console.error(error.message));
  }
}
