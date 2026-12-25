#!/usr/bin/env python3
"""Local component extraction from existing private frame jobs; outputs evidence, not recovered hidden layers."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import sqlite3
import tempfile
import time
import wave
import os, shutil, threading, fcntl
from concurrent.futures import ThreadPoolExecutor, wait, FIRST_COMPLETED

import cv2
import numpy as np
from PIL import Image
import onnxruntime as ort

ROOT=Path(__file__).resolve().parents[1]
MODEL=ROOT/'.external-libraries/video-intelligence/models/u2netp.onnx'
EXPECTED='8e83ca70e441ab06c318d82300c84806'
VERSION=2

def write(path, value):
    path.write_text(json.dumps(value,indent=2,ensure_ascii=False)+'\n')

def load_session(threads=2):
    if not MODEL.is_file() or hashlib.md5(MODEL.read_bytes()).hexdigest()!=EXPECTED:
        raise RuntimeError('Verified private-reference foreground model unavailable')
    opts=ort.SessionOptions(); opts.intra_op_num_threads=threads; opts.inter_op_num_threads=1
    return ort.InferenceSession(str(MODEL),sess_options=opts,providers=['CPUExecutionProvider'])

def matte(session,img):
    small=np.array(img.resize((320,320),Image.Resampling.LANCZOS),dtype=np.float32)
    scale=float(small.max()); small=small/max(scale,1.0); small=(small-np.array([.485,.456,.406],np.float32))/np.array([.229,.224,.225],np.float32)
    x=small.transpose(2,0,1)[None].astype(np.float32)
    output=session.run(None,{session.get_inputs()[0].name:x})[0][0,0]; low=float(output.min()); high=float(output.max())
    if not np.isfinite(output).all() or high-low<1e-6: raise ValueError('Degenerate saliency prediction')
    mask=Image.fromarray(np.round((output-low)/(high-low)*255).astype(np.uint8),'L').resize(img.size,Image.Resampling.LANCZOS)
    return mask

def text_regions(ocr,img):
    result,_=ocr(np.array(img)[:,:,::-1].copy()); out=[]
    for row in result or []:
        polygon,text,confidence=row
        points=[[round(float(x),2),round(float(y),2)] for x,y in polygon]
        if not str(text).strip(): continue
        x0=max(0,math.floor(min(x for x,y in points))); y0=max(0,math.floor(min(y for x,y in points))); x1=min(img.width, math.ceil(max(x for x,y in points))); y1=min(img.height,math.ceil(max(y for x,y in points)))
        if x1<=x0 or y1<=y0: continue
        out.append(dict(text=str(text),confidence=round(float(confidence),4),polygon=points,bbox=[x0,y0,x1,y1]))
    return out

def fourk(img):
    # Fit source aspect ratio to UHD portrait/landscape bounds; no cropping or invented detail.
    max_w,max_h=(2160,3840) if img.height>=img.width else (3840,2160)
    scale=min(max_w/img.width,max_h/img.height)
    return img.resize((max(1,round(img.width*scale)),max(1,round(img.height*scale))),Image.Resampling.LANCZOS)

def audio_cues(job):
    path=job/'audio.wav'
    if not path.is_file(): return {'status':'no_audio'}
    try:
        import librosa
        y,sr=librosa.load(str(path),sr=None,mono=True); hop=256
        onset=librosa.onset.onset_strength(y=y,sr=sr,hop_length=hop)
        peaks=librosa.onset.onset_detect(onset_envelope=onset,sr=sr,hop_length=hop,units='time')
        return {'status':'complete','method':'librosa spectral onset candidates','onsets_seconds':[round(float(t),4) for t in peaks],'review':'candidate timing; verify against actual audio before edits'}
    except Exception as e: return {'status':'failed','reason':str(e)}

def atomic(path,value):
    tmp=path.with_suffix(path.suffix+'.tmp')
    write(tmp,value);tmp.replace(path)

def save_png(im,path):
    # PNG is lossless at all compression levels; use fast compression.
    im.save(path,compress_level=1)

def frame_records(a,manifest,folder,stage,regions,coverage,has_uhd,has_plate):
    records=[]
    def add(typ,path,meta):
        records.append({'id':f'{a["id"]}-{typ}-{len(records)}','category':typ,'path':str(path.relative_to(stage)), 'source_sha256':manifest['source_sha256'],'source_frame':a['index'],'source_time':a['time'],'scene':a['scene'],'rights':'private-reference-only',**meta})
    with Image.open(folder/'saliency-mask.png') as im:size=list(im.size)
    add('saliency-mask',folder/'saliency-mask.png',{'method':'U2NetP saliency; not semantic person identification','coverage':round(coverage,4),'qa':'candidate-unreviewed','dimensions':size})
    add('foreground-candidate',folder/'foreground.png',{'alpha':True,'qa':'candidate-unreviewed','dimensions':size,'usage':'Potential foreground layer; verify edges, object identity and temporal continuity.'})
    add('visible-background',folder/'background-visible.png',{'alpha':True,'reconstruction':False,'qa':'candidate-unreviewed','usage':'Visible background only; hidden regions are transparent.'})
    if has_uhd:
        with Image.open(folder/'foreground-uhd-fit.png') as im:size2=list(im.size)
        add('foreground-upscaled',folder/'foreground-uhd-fit.png',{'alpha':True,'method':'Lanczos resampling, not AI detail reconstruction','dimensions':size2,'qa':'candidate-unreviewed'})
    if has_plate:add('synthetic-clean-plate',folder/'synthetic-clean-plate.png',{'reconstruction':True,'method':'OpenCV Telea small-region inpainting','qa':'candidate-unreviewed','usage':'Synthetic pixels; not original concealed background.'})
    for k,r in enumerate(regions or []):
        add('text-region',folder/f'text-region-{k:02d}.png',{**r,'alpha':False,'qa':'OCR candidate; verify lettering','usage':'Reference for caption position and typography, not a clean glyph layer.'})
    return records

def validate_frame(folder,img,needs_ocr,needs_uhd):
    # Legacy recovery must prove that every required artifact is readable and
    # matches the decoded source. No partial frame gets a checkpoint.
    try:
        with Image.open(folder/'saliency-mask.png') as m:mask=np.asarray(m.convert('L'))
        with Image.open(folder/'foreground.png') as f:fg=np.asarray(f.convert('RGBA'))
        with Image.open(folder/'background-visible.png') as b:bg=np.asarray(b.convert('RGBA'))
        rgb=np.asarray(img)
        if mask.shape!=rgb.shape[:2] or fg.shape!=(*rgb.shape[:2],4) or bg.shape!=fg.shape:return None
        if not (np.array_equal(fg[:,:,:3],rgb) and np.array_equal(bg[:,:,:3],rgb) and np.array_equal(fg[:,:,3],mask) and np.array_equal(bg[:,:,3],255-mask)):return None
        regions=None
        if needs_ocr:
            regions=json.loads((folder/'text-regions.json').read_text())
            for k,r in enumerate(regions):
                with Image.open(folder/f'text-region-{k:02d}.png') as crop:
                    x,y,x1,y1=r['bbox']
                    if not np.array_equal(np.asarray(crop.convert('RGB')),rgb[y:y1,x:x1]):return None
        if needs_uhd:
            with Image.open(folder/'foreground-uhd-fit.png') as im:im.load()
            coverage=float((mask>=128).mean())
            if .005<coverage<.22:
                with Image.open(folder/'synthetic-clean-plate.png') as im:im.load()
        return regions,float((mask>=128).mean())
    except (OSError,ValueError,KeyError,TypeError,IndexError):return None

def process(job,session,ocr,all_frames,upscale_all,workers=1,progress=None):
    manifest=json.loads((job/'manifest.json').read_text());assets=manifest['assets']
    legacy={'version':1,'all_frames':all_frames,'upscale_all':upscale_all,'model_md5':EXPECTED,'ocr':ocr is not None}
    legacy_key=hashlib.sha256(json.dumps(legacy,sort_keys=True).encode()).hexdigest()[:10]
    old_dest=job/f'components-{legacy_key}'
    if (old_dest/'manifest.json').is_file():return json.loads((old_dest/'manifest.json').read_text())
    config={**legacy,'version':VERSION,'checkpoint':'per-frame-atomic','png':'lossless-fast'}
    key=hashlib.sha256(json.dumps(config,sort_keys=True).encode()).hexdigest()[:10];dest=job/f'components-{key}';stage=job/f'.components-checkpoint-{key}'
    with open(job/f'.components-{key}.lock','a') as lock:
      fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
      if (dest/'manifest.json').is_file():return json.loads((dest/'manifest.json').read_text())
      stage.mkdir(exist_ok=True);started=time.time()
      representatives={(s['start_frame']+s['end_frame'])//2 for s in manifest['scenes']}
      selected=[a for a in assets if all_frames or a['index'] in representatives]
      # Legacy interrupted staging dirs never had a committed index. Recover
      # immutable image files only after full source/alpha/OCR validation.
      legacy_stages=[p/'complete' for p in job.glob('.components-*') if p.is_dir() and (p/'complete').is_dir()]
      local=threading.local()
      def engines():
        if workers==1:return session,ocr
        if not hasattr(local,'engines'):
            o=None
            if ocr is not None:
                from rapidocr_onnxruntime import RapidOCR
                o=RapidOCR(intra_op_num_threads=1,inter_op_num_threads=1)
            local.engines=(load_session(1),o)
        return local.engines
      def process_one(a):
        idx=a['index'];name=f'frame-{idx:08d}';folder=stage/name;need_ocr=ocr is not None and ('near_duplicate_of' not in a or idx in representatives);need_uhd=idx in representatives or upscale_all
        with Image.open(job/a['path']) as f:img=f.convert('RGB')
        if (folder/'checkpoint.json').is_file():
            info=json.loads((folder/'checkpoint.json').read_text())
            if info.get('index')==idx and validate_frame(folder,img,need_ocr,need_uhd) is not None:return info,'resumed'
        if folder.exists():shutil.rmtree(folder)
        for legacy_stage in legacy_stages:
            old=legacy_stage/name
            if not old.is_dir():continue
            validated=validate_frame(old,img,need_ocr,need_uhd)
            if validated is None:continue
            regions,coverage=validated
            tmp=stage/(name+'.partial');shutil.rmtree(tmp,ignore_errors=True);shutil.copytree(old,tmp);tmp.rename(folder)
            info={'index':idx,'records':frame_records(a,manifest,folder,stage,regions,coverage,need_uhd,(folder/'synthetic-clean-plate.png').exists()),'ocr_frames':int(regions is not None),'ocr_regions':len(regions or []),'upscaled':int(need_uhd),'errors':[]}
            atomic(folder/'checkpoint.json',info);return info,'recovered-legacy'
        tmp=stage/(name+'.partial');shutil.rmtree(tmp,ignore_errors=True);tmp.mkdir()
        sess,reader=engines()
        # Any failure leaves partial files only; retry the frame on next run.
        mask=matte(sess,img);m=np.asarray(mask);coverage=float((m>=128).mean());save_png(mask,tmp/'saliency-mask.png')
        fg=img.convert('RGBA');fg.putalpha(mask);save_png(fg,tmp/'foreground.png');bg=img.convert('RGBA');bg.putalpha(Image.fromarray(255-m));save_png(bg,tmp/'background-visible.png')
        if need_uhd:
            save_png(fourk(fg),tmp/'foreground-uhd-fit.png')
            if .005<coverage<.22:
                binary=cv2.dilate((m>=128).astype(np.uint8)*255,np.ones((5,5),np.uint8));plate=cv2.inpaint(np.array(img),binary,5,cv2.INPAINT_TELEA);save_png(Image.fromarray(plate),tmp/'synthetic-clean-plate.png')
        regions=None
        if need_ocr:
            regions=text_regions(reader,img);write(tmp/'text-regions.json',regions)
            for k,r in enumerate(regions):save_png(img.crop(r['bbox']),tmp/f'text-region-{k:02d}.png')
        # Metadata references the eventual final directory; rename is the commit.
        records=frame_records(a,manifest,tmp,stage,regions,coverage,need_uhd,(tmp/'synthetic-clean-plate.png').exists())
        for r in records:r['path']=r['path'].replace(name+'.partial/',name+'/',1)
        info={'index':idx,'records':records,'ocr_frames':int(regions is not None),'ocr_regions':len(regions or []),'upscaled':int(need_uhd),'errors':[]}
        atomic(tmp/'checkpoint.json',info);tmp.rename(folder);return info,'computed'
      stats={'frames':len(selected),'successful_masks':0,'ocr_frames':0,'ocr_regions':0,'upscaled_frames':0,'recovered_legacy':0,'resumed':0,'computed':0};results={};errors=[]
      def accept(info,mode):
        results[info['index']]=info;stats['successful_masks']+=1;stats['ocr_frames']+=info['ocr_frames'];stats['ocr_regions']+=info['ocr_regions'];stats['upscaled_frames']+=info['upscaled'];stats[mode.replace('-','_')]+=1
        n=len(results)
        if n%10==0 or n==len(selected):
            print(f'{manifest["source_name"]}: {n}/{len(selected)} durable frames; {stats["recovered_legacy"]} recovered, {stats["resumed"]} resumed, {stats["ocr_regions"]} OCR regions',flush=True)
        if progress:progress({**stats,'completed_frames':n,'last_frame':info['index']})
      if workers==1:
        for a in selected:accept(*process_one(a))
      else:
        # Bound in-flight memory. Every worker owns its OCR and ONNX sessions.
        with ThreadPoolExecutor(max_workers=workers) as pool:
            iterator=iter(selected);pending=set()
            for _ in range(workers*2):
                a=next(iterator,None)
                if a is not None:pending.add(pool.submit(process_one,a))
            while pending:
                done,pending=wait(pending,return_when=FIRST_COMPLETED)
                for f in done:
                    accept(*f.result());a=next(iterator,None)
                    if a is not None:pending.add(pool.submit(process_one,a))
      records=[r for idx in sorted(results) for r in results[idx]['records']]
      dbpath=stage/'catalog.sqlite';dbpath.unlink(missing_ok=True)
      db=sqlite3.connect(dbpath)
      try:
        db.execute('CREATE TABLE assets (id TEXT PRIMARY KEY, category TEXT, path TEXT, source_sha256 TEXT, frame_index INTEGER, time REAL, rights TEXT, metadata TEXT)')
        db.executemany('INSERT INTO assets VALUES (?,?,?,?,?,?,?,?)',[(r['id'],r['category'],r['path'],r['source_sha256'],r['source_frame'],r['source_time'],r['rights'],json.dumps(r)) for r in records]);db.commit()
      finally:db.close()
      if progress:progress({**stats,'completed_frames':len(results),'stage':'audio-cues'})
      result={'schema_version':VERSION,'config':config,'source_name':manifest['source_name'],'source_sha256':manifest['source_sha256'],'counts':stats,'audio':audio_cues(job),'errors':errors,'elapsed_seconds':round(time.time()-started,2),'assets':records,'limitations':['Foreground masks are saliency candidates, not per-object tracks.','OCR text regions are crops, not isolated glyphs.','UHD-fit is standard resampling; no AI super-resolution.','Reference-only; no commercial reuse or publication authorized.']}
      atomic(stage/'manifest.json',result);stage.rename(dest);return result

def main():
    parser=argparse.ArgumentParser(description=__doc__); parser.add_argument('jobs',type=Path,nargs='+'); parser.add_argument('--all-frames',action='store_true'); parser.add_argument('--upscale-all',action='store_true'); parser.add_argument('--no-ocr',action='store_true'); parser.add_argument('--workers',type=int,choices=(1,2,3,4),default=2); args=parser.parse_args()
    session=load_session(); ocr=None
    if not args.no_ocr:
        from rapidocr_onnxruntime import RapidOCR
        ocr=RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1)
    for job in args.jobs:
        m=process(job.resolve(),session,ocr,args.all_frames,args.upscale_all,workers=args.workers); print(json.dumps({'source':m['source_name'],'counts':m['counts'],'errors':len(m['errors']),'audio':m['audio']['status']},indent=2),flush=True)

if __name__=='__main__': main()
