import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {extname} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {build} from 'esbuild';
import {localEngineReady,startLocalJob} from './local-engine.mjs';
import {transcribe} from './captions.mjs';
import {byteRange, handleStudio,trustedCaller} from './studio-server.mjs';
import {loadAssetLibrary,resolveAssetFile,resolveLicenseEvidence,assetContentType} from './asset-library.mjs';

const model = {id:'wan2.5-text-to-video-fast',name:'Wan 2.5 Fast'};
const key = process.env.MUAPI_API_KEY?.trim();
const jobs = new Map();
const success = new Set(['completed','succeeded','success']);
const failure = new Set(['failed','error','cancelled','canceled']);
const mediaHosts = new Set(['cdn.muapi.ai','api.muapi.ai','d3adwkbyhxyrtq.cloudfront.net',...(process.env.MUAPI_MEDIA_HOSTS || '').split(',').map(host => host.trim()).filter(Boolean)]);
const port = Number(process.env.PORT || 4173);
const bindHost='127.0.0.1';
const host=process.env.STYLE_MY_VIDEO_HOST==='localhost'?'localhost':bindHost;
const origin = 'http://' + host + ':' + port;
// A local MCP session must load the local widget and editor, not the deployed app.
process.env.MCP_PUBLIC_SITE_URL ||= origin;
const {default:mcpHandler}=await import('./api/mcp.js');
let assetLibrary;
try {
  assetLibrary=await loadAssetLibrary(process.env.STYLE_MY_VIDEO_ASSET_LIBRARY);
  console.log(`Local creative library ready · ${assetLibrary.assets.length} license-filtered entries`);
} catch (error) {
  console.log('Local creative library unavailable · ' + error.message);
}
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.mjs':'text/javascript; charset=utf-8','.wasm':'application/wasm','.tflite':'application/octet-stream','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8','.webmanifest':'application/manifest+json','.mp4':'video/mp4','.webm':'video/webm'};

await build({
  entryPoints:[fileURLToPath(new URL('./public/elah-engine-entry.js',import.meta.url))],
  outfile:fileURLToPath(new URL('./.runtime/elah-engine.js',import.meta.url)),
  bundle:true,format:'esm',platform:'browser',target:'es2022',
});
await build({
  entryPoints:[fileURLToPath(new URL('./public/deliver-engine-entry.js',import.meta.url))],
  outfile:fileURLToPath(new URL('./.runtime/deliver-engine.js',import.meta.url)),
  bundle:true,format:'esm',platform:'browser',target:'es2022',
});

await build({
  entryPoints:[fileURLToPath(new URL('./public/render-engine-entry.js',import.meta.url))],
  outfile:fileURLToPath(new URL('./.runtime/render-engine.js',import.meta.url)),
  bundle:true,format:'esm',platform:'browser',target:'es2022',
});

const mcpWidgets={'/mcp-widget.js':'widget','/mcp-project-widget.js':'project-widget','/mcp-studio-widget.js':'studio-widget','/mcp-host.js':'host'};
for(const name of Object.values(mcpWidgets))await build({
  entryPoints:[fileURLToPath(new URL(`./mcp/${name}.js`,import.meta.url))],
  outfile:fileURLToPath(new URL(`./.runtime/mcp-${name}.js`,import.meta.url)),
  bundle:true,format:'esm',platform:'browser',target:'es2022',
});

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function json(res,status,data) {
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function provider(path, body) {
  const response = await fetch('https://api.muapi.ai/api/v1/' + path,{
    method: body ? 'POST' : 'GET',
    headers:{'x-api-key':key,'Content-Type':'application/json'},
    body:body ? JSON.stringify(body) : undefined,
    redirect:'error',
    signal:AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    const message = {
      401:'Muapi rejected the API key.',403:'Muapi denied this model request.',
      402:'Muapi requires an available credit balance.',429:'Muapi is rate limiting requests.',
    }[response.status] || 'Muapi returned HTTP ' + response.status + '.';
    throw new RequestError(502,message);
  }
  return response.json();
}
function setOutput(job, data) {
  const output = data.outputs?.[0] ?? data.url ?? data.output?.url;
  const value = typeof output === 'string' ? output : output?.url;
  if (!value) return;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !mediaHosts.has(url.hostname)) {
    throw new RequestError(502,'The provider returned a media host outside the configured allowlist.');
  }
  job.output = url;
}
async function submit(req, res) {
  if (req.headers.origin !== origin || !req.headers['content-type']?.startsWith('application/json')) {
    throw new RequestError(403,'Open Style My Video at ' + origin + ' to generate video.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > 12_000) throw new RequestError(413,'Prompt request is too large.');
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw new RequestError(400,'Invalid prompt request.'); }
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 2000) throw new RequestError(400,'Enter a prompt between 1 and 2,000 characters.');
  for (const [id, job] of jobs) {
    if (Date.now() - job.created <= 60*60*1000 || job.cancel) continue;
    jobs.delete(id);
    if (job.cleanup) void job.cleanup().catch(error => console.error(error.message));
  }
  if (jobs.size >= 100) throw new RequestError(429,'Local generation queue is full.');
  const id = randomUUID();
  const job = {created:Date.now(),engine:body.engine === 'local' ? 'local' : 'muapi'};
  jobs.set(id,job);
  try {
    if (job.engine === 'local') {
      await startLocalJob(id,job,{prompt,ratio:body.ratio});
      return json(res,202,{id});
    }
    if (!key) throw new RequestError(503,'Set MUAPI_API_KEY on the local server to use Muapi.');
    const aspect_ratio = body.ratio === '9:16' ? '9:16' : '16:9';
    const result = await provider(model.endpoint ?? model.id,{prompt,aspect_ratio,duration:5,resolution:'720p'});
    setOutput(job,result);
    job.remote = result.request_id ?? result.id;
    if (!job.remote && !job.output) throw new RequestError(502,'Muapi did not return a job or video.');
    json(res,202,{id});
  } catch (error) {
    jobs.delete(id);
    throw error;
  }
}
const server = createServer(async (req,res) => {
  try {
    if (req.headers.host !== host + ':' + port) throw new RequestError(403,'Use ' + origin + ' to open Style My Video.');
    const {pathname,searchParams} = new URL(req.url,origin);
    if(pathname==='/api/mcp'&&['GET','POST','DELETE','OPTIONS'].includes(req.method)){
      if(!trustedCaller(req.headers.origin,process.env.MCP_PUBLIC_SITE_URL))return json(res,403,{error:'Open the studio from this computer.'});
      const requestBody=['GET','HEAD'].includes(req.method)?undefined:req;
      const request=new Request(new URL(req.url,origin),{method:req.method,headers:req.headers,body:requestBody,...(requestBody?{duplex:'half'}:{})});
      const response=await mcpHandler.fetch(request);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      if(response.body)return await pipeline(response.body,res);
      return res.end();
    }
    if (await handleStudio(req,res,{pathname,searchParams,origin,json})) return;
    if (pathname === '/api/config' && req.method === 'GET') {
      return json(res,200,{studioLink:true,configured:Boolean(key),model:model.name,localReady:await localEngineReady(),assetLibraryReady:Boolean(assetLibrary),assetCount:assetLibrary?.assets.length||0});
    }
    if(pathname==='/api/asset-library'&&req.method==='GET'){
      if(!assetLibrary)throw new RequestError(503,'The local creative library is unavailable. Check STYLE_MY_VIDEO_ASSET_LIBRARY.');
      const kind=searchParams.get('kind')||'',category=searchParams.get('category')||'',query=(searchParams.get('q')||'').trim().toLowerCase();
      const page=Math.max(1,Math.min(10000,Number.parseInt(searchParams.get('page')||'1',10)||1));
      const pageSize=Math.max(1,Math.min(60,Number.parseInt(searchParams.get('pageSize')||'30',10)||30));
      if(kind&&!['sound_effect','music','motion_graphic','design_asset','lut','font','reference'].includes(kind))throw new RequestError(400,'Unknown asset type.');
      if(query.length>120||category.length>120)throw new RequestError(400,'Asset search filter is too long.');
      const matching=assetLibrary.assets.filter(asset=>(!kind||asset.kind===kind)&&(!category||asset.category===category)&&(!query||`${asset.title} ${asset.category} ${asset.creator} ${asset.source}`.toLowerCase().includes(query)));
      const categories=[...new Set(assetLibrary.assets.filter(asset=>!kind||asset.kind===kind).map(asset=>asset.category))].sort();
      const items=matching.slice((page-1)*pageSize,page*pageSize).map(({relativePath,...asset})=>asset);
      const counts=Object.fromEntries(['sound_effect','music','motion_graphic','design_asset','lut','font','reference'].map(type=>[type,assetLibrary.assets.filter(asset=>asset.kind===type).length]));
      return json(res,200,{items,total:matching.length,page,pageSize,categories,counts});
    }
    const infoAsset=pathname.match(/^\/api\/asset-library\/([a-f0-9]{20})\/info$/);
    if(infoAsset&&req.method==='GET'){
      const asset=assetLibrary?.byId.get(infoAsset[1]);
      if(!asset)throw new RequestError(assetLibrary?404:503,assetLibrary?'Creative asset not found.':'The local creative library is unavailable.');
      const {relativePath,...info}=asset;
      return json(res,200,info);
    }
    const licenseAsset=pathname.match(/^\/api\/asset-library\/([a-f0-9]{20})\/license$/);
    if(licenseAsset&&req.method==='GET'){
      const asset=assetLibrary?.byId.get(licenseAsset[1]);
      if(!asset)throw new RequestError(assetLibrary?404:503,assetLibrary?'Creative asset not found.':'The local creative library is unavailable.');
      const {filePath,size}=await resolveLicenseEvidence(assetLibrary,asset);
      res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Content-Length':size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return await pipeline(createReadStream(filePath),res);
    }
    const libraryAsset=pathname.match(/^\/api\/asset-library\/([a-f0-9]{20})$/);
    if(libraryAsset&&req.method==='GET'){
      if(!assetLibrary)throw new RequestError(503,'The local creative library is unavailable.');
      const asset=assetLibrary.byId.get(libraryAsset[1]);
      if(!asset)throw new RequestError(404,'Creative asset not found.');
      const {filePath,size}=await resolveAssetFile(assetLibrary,asset);
      const headers={'Content-Type':assetContentType(asset),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes','Content-Length':size};
      const range=req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
      if(range){
        let start=range[1]?Number(range[1]):undefined,end=range[2]?Number(range[2]):undefined;
        if(start===undefined){const suffix=end;start=Math.max(0,size-suffix);end=size-1;}
        else if(end===undefined)end=size-1;
        if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||start>=size){res.writeHead(416,{'Content-Range':`bytes */${size}`,'Cache-Control':'no-store'});return res.end();}
        end=Math.min(end,size-1);headers['Content-Range']=`bytes ${start}-${end}/${size}`;headers['Content-Length']=end-start+1;
        res.writeHead(206,headers);return await pipeline(createReadStream(filePath,{start,end}),res);
      }
      res.writeHead(200,headers);return await pipeline(createReadStream(filePath),res);
    }
    if (mcpWidgets[pathname] && req.method === 'GET') {
      const content=await readFile(new URL(`./.runtime/mcp-${mcpWidgets[pathname]}.js`,import.meta.url));
      res.writeHead(200,{'Content-Type':types['.js'],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':'*'});
      return res.end(content);
    }
    if (pathname === '/vendor/elah-engine.js' && req.method === 'GET') {
      const content=await readFile(new URL('./.runtime/elah-engine.js',import.meta.url));
      res.writeHead(200,{'Content-Type':types['.js'],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(content);
    }
    const engineFile=pathname.match(/^\/vendor\/((?:deliver|render)-engine)\.js$/)?.[1];
    if (engineFile && req.method === 'GET') {
      const content=await readFile(new URL(`./.runtime/${engineFile}.js`,import.meta.url));
      res.writeHead(200,{'Content-Type':types['.js'],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(content);
    }
    if (pathname === '/api/transcribe' && req.method === 'POST') {
      if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/octet-stream') {
        throw new RequestError(403,'Request must originate from Style My Video.');
      }
      return json(res,200,{words:await transcribe(req,searchParams.get('model')||'tiny')});
    }
    if (pathname === '/api/generate' && req.method === 'POST') return await submit(req,res);
    const match = pathname.match(/^\/api\/generate\/([a-f0-9-]+)(\/video)?$/);
    if (req.method === 'DELETE' && match && !match[2]) {
      if (req.headers.origin !== origin) throw new RequestError(403,'Request must originate from Style My Video.');
      const job = jobs.get(match[1]);
      if (!job?.cancel) throw new RequestError(409,'This job cannot be cancelled.');
      job.cancel();
      return json(res,202,{cancelled:true});
    }
    if (req.method === 'GET' && match) {
      const job = jobs.get(match[1]);
      if (!job) throw new RequestError(404,'Generation job is unavailable.');
      if (job.error) throw new RequestError(job.cancelled ? 409 : 502,job.error);
      if (job.engine === 'local') {
        if (!match[2]) return json(res,200,{ready:Boolean(job.localFile),phase:job.phase});
        if (!job.localFile) throw new RequestError(409,'Video is still generating.');
        res.writeHead(200,{'Content-Type':'video/mp4','Cache-Control':'no-store'});
        return await pipeline(createReadStream(job.localFile),res);
      }
      if (match[2]) {
        if (!job.output) throw new RequestError(409,'Video is still generating.');
        const response = await fetch(job.output,{redirect:'error',signal:AbortSignal.timeout(120_000)});
        const type = response.headers.get('content-type');
        if (!response.ok || !response.body || (type && !/^(video\/|application\/octet-stream)/i.test(type))) {
          throw new RequestError(502,'The provider video could not be downloaded.');
        }
        res.writeHead(200,{'Content-Type':type?.startsWith('video/') ? type : 'video/mp4','Cache-Control':'no-store'});
        return await pipeline(response.body,res);
      }
      if (!job.output) {
        const result = await provider('predictions/' + encodeURIComponent(job.remote) + '/result');
        const status = String(result.status).toLowerCase();
        if (failure.has(status)) throw new RequestError(502,'Muapi could not generate this video.');
        if (success.has(status)) {
          setOutput(job,result);
          if (!job.output) throw new RequestError(502,'Muapi completed the job without a video.');
        }
      }
      return json(res,200,{ready:Boolean(job.output)});
    }
    let file = pathname === '/' ? '/index.html' : pathname;
    if (pathname === '/guides' || pathname === '/guides/') file = '/guides/index.html';
    else if (/^\/(?:guides\/)?[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pathname)) file = pathname + '.html';
    if (req.method !== 'GET' || !/^\/(?:guides\/[a-z0-9]+(?:-[a-z0-9]+)*\.html|[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*\.(?:html|css|js|svg|png|jpg|txt|xml|webmanifest)|previews\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:mp4|webm|jpg)|media\/[a-z]+\.jpg|media\/demo\/[a-z]+(?:-[a-z]+)*\.(?:mp4|jpg)|ui\/[a-z]+(?:-[a-z]+)*\.(?:css|js)|fonts\/[a-z]+(?:-[a-z]+)*-[0-9]{3}-(?:normal|italic)\.woff2|vision\/(?:vision_bundle\.mjs|person\.tflite|vision_wasm_(?:nosimd_)?internal\.(?:js|wasm)))$/.test(file)) {
      throw new RequestError(404,'Page not found.');
    }
    let content = await readFile(new URL('./public' + file,import.meta.url));
    if (/\.(?:html|xml|txt)$/.test(file)) content = content.toString('utf8').replaceAll('%SITE_URL%',origin).replaceAll('%BUILD_DATE%',new Date().toISOString().slice(0,10));
    const headers={'Content-Type':types[extname(file)],'X-Content-Type-Options':'nosniff'};
    // Browsers can only seek inside a video when the server answers byte ranges.
    if (/\.(?:mp4|webm)$/.test(file)) {
      headers['Accept-Ranges']='bytes';
      const range=byteRange(req.headers.range,content.length);
      if (range===null) {res.writeHead(416,{'Content-Range':`bytes */${content.length}`});return res.end();}
      if (range) {
        headers['Content-Range']=`bytes ${range.start}-${range.end}/${content.length}`;content=content.subarray(range.start,range.end+1);
        res.writeHead(206,{...headers,'Content-Length':content.length});return res.end(content);
      }
    }
    res.writeHead(200,{...headers,'Content-Length':Buffer.byteLength(content)});
    res.end(content);
  } catch (error) {
    if (res.headersSent) { res.destroy(); return; }
    if (error.code === 'ENOENT') return json(res,404,{error:'Page not found.'});
    if (!error.status) console.error(error.message);
    json(res,error.status ?? 502,{error:error.status ? error.message : 'The local server could not finish the request.'});
  }
});
server.listen(port,bindHost,() => console.log('Style My Video is ready at ' + origin));
