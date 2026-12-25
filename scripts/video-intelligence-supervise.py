#!/usr/bin/env python3
"""Local watchdog for one batch. Restart only our own child; retain durable checkpoints."""
import argparse,fcntl,json,os,subprocess,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'out/video-intelligence'
def run():
 p=argparse.ArgumentParser();p.add_argument('batch',type=Path);p.add_argument('--workers',type=int,choices=(1,2,3,4),default=3);p.add_argument('--whisper-model',type=Path);p.add_argument('--stall-seconds',type=int,default=900);p.add_argument('--frame-stall-seconds',type=int,default=120);p.add_argument('--restarts',type=int,default=3);p.add_argument('--wait-for-handoff',action='store_true',help='Wait for existing supervisor/worker, then resume without duplication');a=p.parse_args();batch=a.batch.resolve();OUT.mkdir(parents=True,exist_ok=True)
 name=batch.name;status=OUT/(name+'-progress.json');health=OUT/(name+'-supervisor.json')
 def update(**d):
  tmp=health.with_suffix('.tmp');tmp.write_text(json.dumps({'batch':name,'updated_epoch':time.time(),**d},indent=2));tmp.replace(health)
 with open(OUT/(name+'.supervisor.lock'),'a') as lock:
  if a.wait_for_handoff:
   print('Waiting for any existing supervisor to release its lock...',flush=True)
   fcntl.flock(lock,fcntl.LOCK_EX)
   # An orphan worker may still hold its own lock after its supervisor exits.
   with open(OUT/(name+'.lock'),'a') as worker_lock:
    fcntl.flock(worker_lock,fcntl.LOCK_EX)
   print('Exclusive handoff ready; resuming saved checkpoints.',flush=True)
  else:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
  cmd=[sys.executable,str(ROOT/'scripts/video-intelligence-batch.py'),str(batch),'--workers',str(a.workers)]
  if a.whisper_model:cmd+=['--whisper-model',str(a.whisper_model)]
  total=len(list(batch.glob('*.mp4')))
  for attempt in range(a.restarts+1):
   start=time.time();child=subprocess.Popen(cmd,cwd=ROOT);update(state='running',attempt=attempt,pid=child.pid,workers=a.workers)
   try:
    while child.poll() is None:
     time.sleep(5);last=max(start,status.stat().st_mtime if status.exists() else start)
     timeout=a.stall_seconds;stage='startup'
     if status.exists():
      try:
       jobs=json.loads(status.read_text()).get('jobs',{});active=[j for j in jobs.values() if j.get('status') not in ('complete','failed','paused')]
       if active:
        job=max(active,key=lambda j:j.get('heartbeat_epoch',0));stage=job.get('status','unknown')
        if stage=='components' and job.get('component_progress',{}).get('stage')!='audio-cues':timeout=a.frame_stall_seconds
      except (ValueError,OSError):pass
     if time.time()-last>timeout:
      update(state='watchdog-restart',attempt=attempt,pid=child.pid,reason=f'no durable progress heartbeat in {stage} for {timeout}s');child.terminate()
      try:child.wait(timeout=20)
      except subprocess.TimeoutExpired:child.kill();child.wait()
      break
    code=child.wait()
   except KeyboardInterrupt:
    child.terminate();child.wait();update(state='paused',attempt=attempt);return 130
   complete=0
   if status.exists():
    s=json.loads(status.read_text());complete=sum(r.get('status')=='complete' for r in s['jobs'].values())
   if code==0 and complete>=total:
    update(state='processed-review-required',completed=complete,total=total,attempt=attempt);return 0
   update(state='retry-wait' if attempt<a.restarts else 'retry-limit',completed=complete,total=total,attempt=attempt,exit_code=code)
   if attempt<a.restarts:time.sleep(min(30,5*(attempt+1)))
  return 1
if __name__=='__main__':sys.exit(run())
