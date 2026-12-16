import {createHash} from 'node:crypto';
import {readFile,realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ALLOWED_LICENSES=new Set(['CC0-1.0','SIL-OFL-1.1']);
const ALLOWED_FORMATS=new Set(['wav','mp3','ogg','mp4','webm','gif','jpg','jpeg','png','svg','cube','ttf']);

export function parseCsv(text){
  const rows=[];
  let row=[],field='',quoted=false;
  const input=String(text).replace(/^\uFEFF/,'');
  for(let i=0;i<input.length;i++){
    const char=input[i];
    if(quoted){
      if(char==='"'&&input[i+1]==='"'){field+='"';i++;}
      else if(char==='"')quoted=false;
      else field+=char;
    }else if(char==='"'&&field==='')quoted=true;
    else if(char===','){row.push(field);field='';}
    else if(char==='\n'||char==='\r'){
      if(char==='\r'&&input[i+1]==='\n')i++;
      row.push(field);field='';
      if(row.some(value=>value!==''))rows.push(row);
      row=[];
    }else field+=char;
  }
  if(quoted)throw new Error('Asset index CSV has an unterminated quoted field.');
  if(field!==''||row.length){row.push(field);if(row.some(value=>value!==''))rows.push(row);}
  if(!rows.length)return [];
  const headers=rows.shift();
  return rows.map(values=>Object.fromEntries(headers.map((key,index)=>[key,values[index]??''])));
}

function mediaKind(category,format,relativePath=''){
  const group=category.toLowerCase();
  const ext=format.toLowerCase();
  if(group.includes('reference-previews')||/(^|\/)(previews)(\/|$)/i.test(relativePath))return 'reference';
  if(ext==='cube')return 'lut';
  if(ext==='ttf')return 'font';
  if(['wav','mp3','ogg'].includes(ext))return /music/.test(group)?'music':'sound_effect';
  if(['mp4','webm','gif'].includes(ext))return 'motion_graphic';
  if(['png','svg'].includes(ext)&&/(ui-pack|stick|graphic|icon)/.test(group))return 'design_asset';
  if(['png','svg'].includes(ext)&&group.includes('animated-type'))return 'design_asset';
  return 'reference';
}

function titleFromPath(filePath){
  const name=path.basename(filePath,path.extname(filePath));
  return name.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/[._-]+/g,' ').replace(/\s+/g,' ').trim();
}

function recordFromRow(row){
  if(!ALLOWED_LICENSES.has(row.license))return null;
  const format=String(row.format||path.extname(row.path||'').slice(1)).toLowerCase();
  if(!ALLOWED_FORMATS.has(format))return null;
  if(!/^_creative_assets\/[a-zA-Z0-9_./ -]+$/.test(row.path||'')||row.path.split('/').some(part=>part==='..'||part===''))return null;
  const category=String(row.category||'uncategorized');
  const id=createHash('sha256').update(row.path).digest('hex').slice(0,20);
  const kind=mediaKind(category,format,row.path);
  return {
    id,
    title:titleFromPath(row.path),
    kind,
    category,
    creator:String(row.creator||'Unknown creator'),
    source:String(row.source||''),
    license:row.license,
    licenseEvidence:String(row.license_evidence||''),
    format,
    sizeBytes:Number(row.size_bytes)||0,
    sha256:String(row.sha256||''),
    status:String(row.status||''),
    url:`/api/asset-library/${id}`,
    relativePath:row.path,
  };
}

export async function loadAssetLibrary(configuredRoot){
  const candidate=path.resolve(configuredRoot||path.join(path.dirname(fileURLToPath(import.meta.url)),'..','kids-shorts-studio'));
  let repoRoot,assetRoot,csvPath;
  try{
    const direct=path.join(candidate,'_creative_assets','ASSET_INDEX.csv');
    await stat(direct);
    repoRoot=await realpath(candidate);
    assetRoot=await realpath(path.join(repoRoot,'_creative_assets'));
    csvPath=direct;
  }catch{
    const nested=path.join(candidate,'ASSET_INDEX.csv');
    await stat(nested);
    const libraryDir=await realpath(candidate);
    repoRoot=path.dirname(libraryDir);
    assetRoot=libraryDir;
    csvPath=nested;
  }
  const rows=parseCsv(await readFile(csvPath,'utf8'));
  const assets=rows.map(recordFromRow).filter(Boolean);
  const ids=new Set();
  for(const asset of assets){
    if(ids.has(asset.id))throw new Error(`Duplicate creative asset identifier: ${asset.id}`);
    ids.add(asset.id);
  }
  return {repoRoot,assetRoot,assets,byId:new Map(assets.map(asset=>[asset.id,asset]))};
}

export async function resolveAssetFile(library,asset){
  if(!library||!asset)throw Object.assign(new Error('Asset is not in the local catalog.'),{status:404});
  const filePath=path.resolve(library.repoRoot,asset.relativePath);
  const relative=path.relative(library.assetRoot,filePath);
  if(!relative||relative.startsWith('..')||path.isAbsolute(relative))throw Object.assign(new Error('Asset path is outside the library root.'),{status:403});
  const actual=await realpath(filePath);
  const actualRelative=path.relative(library.assetRoot,actual);
  if(!actualRelative||actualRelative.startsWith('..')||path.isAbsolute(actualRelative))throw Object.assign(new Error('Asset path is outside the library root.'),{status:403});
  const info=await stat(actual);
  if(!info.isFile()||info.size>200*1024*1024)throw Object.assign(new Error('Asset file is unavailable or exceeds the local safety limit.'),{status:404});
  return {filePath:actual,size:info.size};
}

export async function resolveLicenseEvidence(library,asset){
  if(!library||!asset)throw Object.assign(new Error('Asset is not in the local catalog.'),{status:404});
  const evidence=String(asset.licenseEvidence||'').split(/\s+and\s+/i)[0];
  if(!/^_creative_assets\/[a-zA-Z0-9_./ -]+$/.test(evidence)||evidence.split('/').some(part=>part==='..'||part===''))throw Object.assign(new Error('License evidence is not a local file.'),{status:404});
  const filePath=path.resolve(library.repoRoot,evidence),relative=path.relative(library.assetRoot,filePath);
  if(!relative||relative.startsWith('..')||path.isAbsolute(relative))throw Object.assign(new Error('License evidence is outside the library root.'),{status:403});
  const actual=await realpath(filePath),actualRelative=path.relative(library.assetRoot,actual),info=await stat(actual);
  if(!actualRelative||actualRelative.startsWith('..')||path.isAbsolute(actualRelative)||!info.isFile()||info.size>512*1024)throw Object.assign(new Error('License evidence is unavailable.'),{status:404});
  return {filePath:actual,size:info.size};
}

export function assetContentType(asset){
  return ({wav:'audio/wav',mp3:'audio/mpeg',ogg:'audio/ogg',mp4:'video/mp4',webm:'video/webm',gif:'image/gif',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',svg:'image/svg+xml; charset=utf-8',cube:'text/plain; charset=utf-8',ttf:'font/ttf'})[asset.format]||'application/octet-stream';
}
