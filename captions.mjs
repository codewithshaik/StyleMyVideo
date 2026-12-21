import {execFile} from 'node:child_process';
import {access,mkdir,mkdtemp,open,readFile,readdir,rm} from 'node:fs/promises';
import {homedir} from 'node:os';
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

// whisper.cpp is the fallback when the MLX engine is not set up. Models are looked up, never downloaded here.
const modelFolders = () => [process.env.WHISPER_CPP_MODEL_DIR,join(runtime,'whisper'),join(homedir(),'.cache','whisper.cpp'),join(homedir(),'.cache','eyes','models'),'/opt/homebrew/share/whisper-cpp'].filter(Boolean);
export async function findCppModel(folders = modelFolders()) {
  if (process.env.WHISPER_CPP_MODEL) return process.env.WHISPER_CPP_MODEL;
  for (const folder of folders) {
    const names = (await readdir(folder).catch(()=>[])).filter(name=>/^ggml-(?!silero).*\.bin$/.test(name));
    const best = ['large-v3-turbo','large','medium','small','base','tiny'].map(size=>names.find(name=>name.includes(size))).find(Boolean) || names[0];
    if (best) return join(folder,best);
  }
  return null;
}
/** Joins whisper.cpp tokens into words with start and end seconds. */
export function wordsFromCpp(result) {
  const words = [];
  for (const token of (result.transcription || []).flatMap(segment=>segment.tokens || [])) {
    const text = token.text || '';
    if (/^\s*\[_/.test(text) || !text.trim()) continue;
    const start = token.offsets.from/1000, end = token.offsets.to/1000, last = words.at(-1);
    if (last && !/^\s/.test(text)) { last.text += text; last.end = Math.max(last.end,end); }
    else words.push({text:text.trim(),start,end});
  }
  return words.filter(word=>/[\p{L}\p{N}]/u.test(word.text)).map((word,index,all)=>({text:word.text,start:word.start,end:Math.max(word.start+.06,Math.min(word.end,all[index+1]?.start ?? word.end))}));
}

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
    if (await access(python).then(()=>true,()=>false)) {
      await runFile(python,[script,wav,output,repo],options);
      return JSON.parse(await readFile(output,'utf8'));
    }
    const cpp = await findCppModel();
    if (!cpp) throw Object.assign(new Error('No speech model is set up on this computer. Install whisper.cpp and a ggml model, or import an SRT file.'),{status:503});
    try { await runFile('whisper-cli',['-m',cpp,'-f',wav,'-l','auto','-ojf','-of',join(dir,'cpp'),'-np'],{...options,env:{...options.env,PATH:[options.env.PATH,'/opt/homebrew/bin','/usr/local/bin'].join(delimiter)}}); }
    catch (error) { if (error.code === 'ENOENT') throw Object.assign(new Error('whisper-cli is not installed. Run: brew install whisper-cpp'),{status:503}); throw error; }
    return wordsFromCpp(JSON.parse(await readFile(join(dir,'cpp.json'),'utf8')));
  } catch (error) {
    if (error.status) throw error;
    console.error('Caption engine:',String(error.stderr || error.message).slice(-1800));
    throw Object.assign(new Error('Local transcription could not finish. Check the Style My Video server log.'),{status:502});
  } finally {
    busy = false;
    if (dir) await rm(dir,{recursive:true,force:true}).catch(error=>console.error(error.message));
  }
}
