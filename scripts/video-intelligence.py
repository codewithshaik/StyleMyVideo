#!/usr/bin/env python3
"""Private, local reference-video ingestion and evidence-backed frame catalog."""
import argparse
import hashlib
import json
import math
import importlib.metadata
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import tempfile
from fractions import Fraction

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'out' / 'video-intelligence'
VERSION = 3

def command(args, timeout=300):
    proc = subprocess.run([str(a) for a in args], capture_output=True, text=True, timeout=timeout)
    if proc.returncode:
        raise RuntimeError(f'{Path(str(args[0])).name} failed: {proc.stderr[-1500:]}')
    return proc

def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')

def digest(path):
    sha = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            sha.update(chunk)
    return sha.hexdigest()

def probe(path):
    return json.loads(command(['ffprobe','-v','error','-show_streams','-show_format','-of','json',path]).stdout)

def frames(path):
    raw = json.loads(command(['ffprobe','-v','error','-select_streams','v:0','-show_frames','-show_entries','frame=best_effort_timestamp_time,best_effort_timestamp,key_frame,pkt_duration_time','-of','json',path], 600).stdout)['frames']
    if not raw or any('best_effort_timestamp_time' not in x for x in raw):
        raise ValueError('Video does not expose a complete presentation-time map')
    origin = float(raw[0]['best_effort_timestamp_time'])
    return [dict(index=i, source_pts=float(x['best_effort_timestamp_time']), source_pts_ticks=x.get('best_effort_timestamp'), time=round(float(x['best_effort_timestamp_time'])-origin,6), keyframe=bool(x.get('key_frame'))) for i,x in enumerate(raw)]

def detect_scenes(path, mapping):
    # FFmpeg timestamps remain evidence; use relative nearest presentation frame.
    result = command(['ffmpeg','-hide_banner','-nostdin','-i',path,'-an','-vf','scdet=t=10','-f','null','-'],600)
    times=[float(x) for x in re.findall(r'lavfi\.scd\.time:\s*(-?[\d.]+)',result.stderr)]
    # ffmpeg without -copyts normalizes timestamps, so detection times are relative.
    cuts={0}
    for t in times:
        i=min(range(len(mapping)),key=lambda j:abs(mapping[j]['time']-t))
        if i>0: cuts.add(i)
    starts=sorted(cuts)
    return [{'id':n,'start_frame':a,'end_frame':b-1,'start_time':mapping[a]['time'],'end_time':mapping[b]['time'] if b<len(mapping) else None} for n,(a,b) in enumerate(zip(starts,starts[1:]+[len(mapping)]))]

def choose_frames(mapping, scenes, interval, all_frames, max_frames):
    if all_frames:
        if len(mapping)>max_frames: raise ValueError('Full frame extraction exceeds --max-frames; raise only after checking disk use')
        return list(range(len(mapping)))
    selected=set()
    for scene in scenes:
        a,b=scene['start_frame'],scene['end_frame']; selected.update([a,(a+b)//2,b]); next_time=mapping[a]['time']+interval
        for i in range(a,b+1):
            if mapping[i]['time']>=next_time:
                selected.add(i); next_time=mapping[i]['time']+interval
    if len(selected)>max_frames: raise ValueError('Representative frame count exceeds --max-frames; raise limit or interval')
    return sorted(selected)

def extract(path, indices, folder):
    if not indices: return []
    folder.mkdir()
    # Fully decoded contiguous jobs need only ONE FFmpeg pass rather than
    # re-decoding the entire source once per 250 frames. Source timing is
    # preserved by passthrough; verify exact count before committing.
    if indices==list(range(len(indices))):
        prefix=folder/'frame-%08d.png'
        command(['ffmpeg','-v','error','-nostdin','-i',path,'-map','0:v:0','-fps_mode','passthrough','-frames:v',len(indices),'-c:v','png','-compression_level','1','-pix_fmt','rgba','-start_number','0',prefix],600)
        files=sorted(folder.glob('frame-*.png'))
        if len(files)!=len(indices):raise RuntimeError('Contiguous frame count mismatch')
        return list(zip(indices,files))
    # Sparse selection: bounded expressions preserve exact display order.
    records=[]
    for start in range(0,len(indices),250):
        chunk=indices[start:start+250]
        expr='+'.join(f'eq(n\\,{i})' for i in chunk)
        prefix=folder/f'chunk-{start:06d}-%06d.png'
        command(['ffmpeg','-v','error','-nostdin','-i',path,'-map','0:v:0','-vf',f'select={expr}', '-fps_mode','passthrough','-c:v','png','-compression_level','1','-pix_fmt','rgba','-start_number','0',prefix],600)
        files=sorted(folder.glob(f'chunk-{start:06d}-*.png'))
        if len(files)!=len(chunk): raise RuntimeError('Extracted frame count mismatch')
        for i,f in zip(chunk,files):
            dest=folder/f'frame-{i:08d}.png'; f.rename(dest); records.append((i,dest))
    return records

def image_metrics(path):
    try:
        import cv2, imagehash
        from PIL import Image
    except ImportError:
        return {'status':'unavailable','reason':'Optional vision dependencies not installed'}
    with Image.open(path) as image:
        rgb=image.convert('RGB'); ph=str(imagehash.phash(rgb))
    frame=cv2.imread(str(path),cv2.IMREAD_COLOR)
    if frame is None: raise ValueError('OpenCV cannot decode extracted image')
    grey=cv2.cvtColor(frame,cv2.COLOR_BGR2GRAY)
    return {'status':'complete','phash':ph,'width':int(frame.shape[1]),'height':int(frame.shape[0]),'mean_luma':round(float(grey.mean()),3),'sharpness_variance':round(float(cv2.Laplacian(grey,cv2.CV_64F).var()),3)}

def audio_analysis(source, meta, folder, model):
    audio=next((s for s in meta['streams'] if s['codec_type']=='audio'),None)
    if not audio: return {'status':'no_audio'}
    wav=folder/'audio.wav'
    command(['ffmpeg','-v','error','-nostdin','-i',source,'-map','0:a:0','-ac','1','-ar','16000','-c:a','pcm_s16le',wav])
    silence=command(['ffmpeg','-hide_banner','-nostdin','-i',wav,'-af','silencedetect=n=-38dB:d=0.4','-f','null','-']).stderr
    result={'status':'extracted','path':wav.name,'stream_start_time':audio.get('start_time'),'silence_events':[{'event':kind,'seconds':float(value)} for kind,value in re.findall(r'silence_(start|end):\s*([\d.]+)',silence)]}
    if model:
        try:
            command(['whisper-cli','--no-gpu','-t','4','-m',model,'-f',wav,'-l','auto','-ojf','-of',folder/'transcript'],1200)
            transcription=json.loads((folder/'transcript.json').read_text()); result.update({'transcription_status':'complete','transcript':'transcript.json','segments':len(transcription.get('transcription',[]))})
        except Exception as exc: result.update({'transcription_status':'failed','error':str(exc)})
    else: result['transcription_status']='model_not_configured'
    return result

def build_catalog(folder, manifest):
    db=sqlite3.connect(folder/'catalog.sqlite')
    try:
        db.execute('CREATE TABLE assets(id TEXT PRIMARY KEY, category TEXT, path TEXT, source_sha256 TEXT, frame_index INTEGER, time REAL, scene INTEGER, rights TEXT, metadata TEXT)')
        for asset in manifest['assets']:
            db.execute('INSERT INTO assets VALUES(?,?,?,?,?,?,?,?,?)',(asset['id'],asset['category'],asset['path'],manifest['source_sha256'],asset['index'],asset['time'],asset['scene'],asset['rights'],json.dumps(asset)))
        db.commit()
    finally: db.close()

def ingest(source, interval, all_frames, max_frames, model):
    source=source.resolve(strict=True)
    if not source.is_file(): raise ValueError('Expected a local video file')
    versions={}
    for pkg in ('numpy','opencv-python-headless','Pillow','ImageHash','scenedetect'):
        try: versions[pkg]=importlib.metadata.version(pkg)
        except importlib.metadata.PackageNotFoundError: versions[pkg]=None
    sha=digest(source); config={'version':VERSION,'interval':interval,'all_frames':all_frames,'max_frames':max_frames,'model_sha256':digest(model) if model else None,'runtime_versions':versions}
    key=hashlib.sha256(json.dumps(config,sort_keys=True).encode()).hexdigest()[:12]
    OUT.mkdir(parents=True,exist_ok=True); final=OUT/f'{sha[:20]}-{key}'
    if final.exists():
        manifest=json.loads((final/'manifest.json').read_text())
        if manifest['source_sha256']!=sha or manifest['config']!=config: raise ValueError('Existing job identity conflict')
        return final,manifest
    with tempfile.TemporaryDirectory(prefix='.stage-',dir=OUT) as temporary:
        stage=Path(temporary)/'job'; stage.mkdir(); meta=probe(source)
        stream=next((s for s in meta['streams'] if s['codec_type']=='video'),None)
        if not stream: raise ValueError('No video stream')
        mapping=frames(source); scenes=detect_scenes(source,mapping); write_json(stage/'frame-index.json',mapping); write_json(stage/'probe.json',meta)
        selection=choose_frames(mapping,scenes,interval,all_frames,max_frames)
        assets=[]; seen={}; folder=stage/'frames'
        for i,path in extract(source,selection,folder):
            scene=next(s['id'] for s in scenes if s['start_frame']<=i<=s['end_frame']); metrics=image_metrics(path)
            asset=dict(id=f'{sha[:20]}-frame-{i}',category='reference-frame',path=str(path.relative_to(stage)),index=i,time=mapping[i]['time'],source_pts=mapping[i]['source_pts'],scene=scene,rights='private-reference-only',metrics=metrics,usage='Inspect composition and style; not a rights-cleared reusable component',qa='decoded')
            if metrics.get('phash'):
                bucket=seen.setdefault(scene,[]); value=int(metrics['phash'],16)
                close=next((asset_id for other,asset_id in bucket if bin(value^other).count('1')<=4),None)
                if close: asset['near_duplicate_of']=close
                else: bucket.append((value,asset['id']))
            assets.append(asset)
        audio=audio_analysis(source,meta,stage,model)
        manifest={'schema_version':VERSION,'source_name':source.name,'source_sha256':sha,'config':config,'video':{k:stream.get(k) for k in ['width','height','avg_frame_rate','time_base','start_time','duration']},'frame_count':len(mapping),'selected_frames':len(assets),'scenes':scenes,'audio':audio,'assets':assets,'pending':['object segmentation','OCR','visual semantic tags','clean plates','AI super-resolution','native timeline application']}
        write_json(stage/'manifest.json',manifest); build_catalog(stage,manifest); stage.rename(final)
    return final,manifest

def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('video',type=Path); p.add_argument('--interval',type=float,default=1.0); p.add_argument('--all-frames',action='store_true'); p.add_argument('--max-frames',type=int,default=3000); p.add_argument('--whisper-model',type=Path); args=p.parse_args()
    if not math.isfinite(args.interval) or args.interval<=0 or args.max_frames<1: p.error('Positive finite interval and frame limit required')
    if args.whisper_model and not args.whisper_model.is_file(): p.error('Whisper model file not found')
    folder,manifest=ingest(args.video,args.interval,args.all_frames,args.max_frames,args.whisper_model)
    print(json.dumps({'job':str(folder.relative_to(ROOT)),'frames':manifest['frame_count'],'selected':manifest['selected_frames'],'scenes':len(manifest['scenes']),'audio':manifest['audio'],'pending':manifest['pending']},indent=2))

if __name__=='__main__': main()
