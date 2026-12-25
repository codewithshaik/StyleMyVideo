#!/usr/bin/env python3
"""Sequential, resumable private reference batch runner with durable per-clip progress."""
import argparse, hashlib, importlib.util, json, os, sys, time, traceback, fcntl
from pathlib import Path
from video_asset_gate import apply_gate, VERSION as EDGE_GATE_VERSION
ROOT=Path(__file__).resolve().parents[1]
OUTPUT=ROOT/'out/video-intelligence'
def load(name,file):
 spec=importlib.util.spec_from_file_location(name,ROOT/'scripts'/file);mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod
def atomic(path,data):
 temp=path.with_suffix('.tmp');temp.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n');temp.replace(path)
def main():
 p=argparse.ArgumentParser();p.add_argument('batch',type=Path);p.add_argument('--whisper-model',type=Path);p.add_argument('--max-frames',type=int,default=4000);p.add_argument('--workers',type=int,choices=(1,2,3,4),default=3);args=p.parse_args();batch=args.batch.resolve();files=sorted(batch.glob('*.mp4'));assert files,'No MP4 sources'
 OUTPUT.mkdir(parents=True,exist_ok=True);batch_lock=open(OUTPUT/(batch.name+'.lock'),'a');fcntl.flock(batch_lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
 statusfile=OUTPUT/(batch.name+'-progress.json'); status=json.loads(statusfile.read_text()) if statusfile.exists() else {'batch':batch.name,'jobs':{}}
 ingest=load('ingest','video-intelligence.py');components=load('components','video-intelligence-components.py');organize=load('organizer','video-intelligence-organize.py');refiner=load('refiner','video-intelligence-refine.py');text_qa=load('text_qa','video-intelligence-text-qa.py')
 from rapidocr_onnxruntime import RapidOCR
 session=components.load_session();ocr=RapidOCR(intra_op_num_threads=2,inter_op_num_threads=1)
 for i,source in enumerate(files,1):
  sha=ingest.digest(source);old=status['jobs'].get(sha)
  if old and old.get('status')=='complete':
   if old.get('edge_gate_version')==EDGE_GATE_VERSION:continue
   catalog=json.loads((organize.LIB/'catalog.json').read_text())
   existing=next((s for s in catalog['sources'] if s['sha256']==sha),None)
   if existing:
    gate=apply_gate(catalog,organize.LIB,existing['id']);organize.save_catalog(catalog)
    old.update(edge_gate_version=EDGE_GATE_VERSION,edge_quality_v4=gate,quality_status='review-required',production_verified=0);atomic(statusfile,status)
    print(f'[{i}/{len(files)}] Existing source quality gate: {gate}',flush=True);continue
  record={'name':source.name,'sha256':sha,'status':'ingest','heartbeat_epoch':time.time(),'index':i,'total_files':len(files)};status['jobs'][sha]=record;atomic(statusfile,status);print(f'[{i}/{len(files)}] {source.name}: ingest',flush=True)
  try:
   job,m=ingest.ingest(source,1,True,args.max_frames,args.whisper_model);record.update({'status':'components','job':str(job.relative_to(ROOT)),'frames':m['frame_count'],'scenes':len(m['scenes'])});atomic(statusfile,status)
   def heartbeat(detail):
    record['component_progress']=detail;record['heartbeat_epoch']=time.time();atomic(statusfile,status)
   c=components.process(job,session,ocr,True,False,workers=args.workers,progress=heartbeat);record.update({'status':'catalog','counts':c['counts'],'component_errors':len(c['errors'])});atomic(statusfile,status)
   catalog=json.loads((organize.LIB/'catalog.json').read_text());num=organize.organize(job,catalog,True);record['status']='refinement';atomic(statusfile,status);source_entry=next(s for s in catalog['sources'] if s['sha256']==sha);quality=refiner.refine(catalog,source_entry);quality.update(text_qa.refine_text(catalog,source_entry['id']));record['status']='edge-quality-gate';atomic(statusfile,status);gate=apply_gate(catalog,organize.LIB,source_entry['id']);organize.save_catalog(catalog);record.update({'status':'complete','catalog_entries':num,'refinement_v2':quality,'edge_gate_version':EDGE_GATE_VERSION,'edge_quality_v4':gate,'quality_status':'review-required','production_verified':0});atomic(statusfile,status);print(f'[{i}/{len(files)}] processed {num} reference records; visual review required: {gate}',flush=True)
  except KeyboardInterrupt:
   record['status']='paused';atomic(statusfile,status);raise
  except Exception as e:
   record.update({'status':'failed','error':str(e)});atomic(statusfile,status);traceback.print_exc();print('Continuing to next source; failed source retained in queue',flush=True)
 print('Batch finished',flush=True)
if __name__=='__main__':main()
