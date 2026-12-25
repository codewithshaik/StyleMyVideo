"""Local parallel semantic ROI extraction. Independent child watchdogs; single catalog writer."""
import argparse,collections,fcntl,hashlib,json,os,subprocess,sys,time
from concurrent.futures import ThreadPoolExecutor,as_completed
from importlib import import_module
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from video_asset_usage import LIB,read,write
from video_asset_isolate_observations import sheet_box,color_mask,dominant_alpha,clean_alpha
from video_asset_quality import fit_2k
from video_asset_gate import technical,apply_gate
Q=LIB/'90_review_queue/semantic-review'
WORK=Q/'parallel-checkpoints'
CATS=('01_characters','02_objects','03_motion_graphics')
VERSION='parallel-roi-v1'
def ink_mask(rgb,engine):
    # Preserve disconnected strokes inside an annotated ROI; no hole filling.
    x=rgb.astype(np.float32)
    if engine=='white-ink':
        strength=x.min(axis=2);lo,hi=100,215
    elif engine=='red-ink':
        strength=x[:,:,0]-np.maximum(x[:,:,1],x[:,:,2]);lo,hi=65,145
    elif engine=='blue-ink':
        strength=x[:,:,2]-np.maximum(x[:,:,0],x[:,:,1]);lo,hi=40,100
    elif engine=='cyan-ink':
        strength=np.minimum(x[:,:,1],x[:,:,2])-x[:,:,0];lo,hi=35,105
    elif engine=='green-ink':
        strength=x[:,:,1]-np.maximum(x[:,:,0],x[:,:,2]);lo,hi=30,80
    elif engine=='yellow-ink':
        strength=np.minimum(x[:,:,0],x[:,:,1])-x[:,:,2];lo,hi=50,130
    elif engine=='black-ink':
        strength=255-x.max(axis=2);lo,hi=130,205
    else:raise ValueError('unknown ink mode')
    return np.round(np.clip((strength-lo)/(hi-lo),0,1)*255).astype(np.uint8)

def save_png(img,path):
    tmp=path.with_suffix('.tmp.png');img.save(tmp,compress_level=1);tmp.replace(path)
def tasks(annotations):
    idx={r['index']:r for r in read(Q/'index.json')}
    obs={(r['scene_reference_id'],cat,r['reference_name']):r for cat in CATS for r in read(LIB/cat/'SEMANTIC-OBSERVATIONS.json')['records']}
    for line in annotations.read_text().splitlines():
        if not line.strip() or line.startswith('#'):continue
        n,cat,name,box,engine,note=line.split('|');i=idx[int(n)];ob=obs[i['id'],cat,name]
        sig=hashlib.sha256((VERSION+'|'+line+'|'+i['frame_path']).encode()).hexdigest()[:12]
        yield dict(id=ob['id']+'-parallel-'+sig,observation_id=ob['id'],reference_name=name,category=cat,source_id=ob['source_id'],scene=ob['scene'],source_frame_path=i['frame_path'],parent=i['id'],source_time=i['source_time'],index=int(n),box=list(map(int,box.split(','))),engine=engine,note=note,signature=sig)
def worker(task,threads):
    cv2.setNumThreads(1)
    d=LIB/task['category']/task['id'];d.mkdir(exist_ok=True)
    state={**task,'method':task['engine'],'status':'blocked'}
    try:
        with Image.open(LIB/task['source_frame_path']) as im:source=im.convert('RGB')
        b=sheet_box(task['index'],source.size,task['box']);session=None;reasons=[]
        engine_order=[task['engine']] if task['engine'].endswith('-ink') else [task['engine'], 'saliency' if task['engine']=='color' else 'color']
        for engine in engine_order:
            for pad in (0,max(6,round(min(b[2]-b[0],b[3]-b[1])*.15))):
                bb=(max(0,b[0]-pad),max(0,b[1]-pad),min(source.width,b[2]+pad),min(source.height,b[3]+pad))
                crop=source.crop(bb);rgb=np.asarray(crop)
                try:
                    if engine.endswith('-ink'):raw=ink_mask(rgb,engine)
                    elif engine=='color':raw=color_mask(rgb)
                    else:
                        mod=import_module('video-intelligence-components')
                        if session is None:session=mod.load_session(threads)
                        raw=np.asarray(mod.matte(session,crop))
                    alpha=clean_alpha(raw if engine.endswith('-ink') else dominant_alpha(raw));pixels=rgb.copy();pixels[alpha==0]=0
                    rgba=Image.fromarray(np.dstack([pixels,alpha]));check=technical(rgba,crop)
                    if not check['passed']:raise ValueError('; '.join(check['errors']))
                    for name,img in [('source-roi.png',crop),('candidate-alpha.png',rgba),('candidate-alpha-2k.png',fit_2k(rgba))]:save_png(img,d/name)
                    state.update(status='seed-ready',bbox_pixels=list(bb),technical=check,method=engine,retry_reasons=reasons)
                    return state
                except (ValueError,OSError,cv2.error) as e:reasons.append(f'{engine}, pad {pad}: {e}')
        state['reason']='; '.join(reasons)
    except (ValueError,OSError,RuntimeError,cv2.error) as e:state['reason']=str(e)
    return state
def run_child(task,threads,timeout,retries):
    job=WORK/(task['id']+'.task.json');result=WORK/(task['id']+'.result.json')
    if result.exists():
        r=read(result)
        if r['signature']==task['signature'] and r['status']=='blocked':return r
        if r['signature']==task['signature'] and r['status']=='seed-ready':
            d=LIB/task['category']/task['id']
            try:
                with Image.open(d/'source-roi.png') as src, Image.open(d/'candidate-alpha.png') as rgba, Image.open(d/'candidate-alpha-2k.png') as qhd:
                    if technical(rgba,src)['passed'] and qhd.mode=='RGBA':qhd.load();return r
            except (OSError,ValueError):pass
            result.unlink()
    write(job,task)
    for attempt in range(retries+1):
        try:
            p=subprocess.run([sys.executable,__file__,'--child',str(job),'--threads',str(threads)],timeout=timeout,capture_output=True,text=True)
            if p.returncode==0 and result.exists():return read(result)
            reason=f'exit {p.returncode}: {p.stderr[-500:]}'
        except subprocess.TimeoutExpired:reason=f'worker timed out after {timeout}s'
    r={**task,'status':'worker-failed','reason':reason,'attempts':retries+1};write(result,r);return r
def publish(rows):
    c=read(LIB/'catalog.json');records={r['id']:r for r in c['records']};p=Q/'isolation-progress.json'
    progress=read(p) if p.exists() else {'records':{}};new=set()
    for state in rows:
        key=state['id']
        if key in records:continue
        if state['status']=='seed-ready':
            parent=records[state['parent']];cat=state['category'];d=LIB/cat/key
            r={k:parent[k] for k in ('source_id','source_sha256','source_name','scene','start_frame','end_frame','start_time','end_time','reference_frame','source_time','source_frame_path')}
            r.update(id=key,category=cat,reference_name=state['reference_name']+' — ROI-visible candidate',rights='private-reference-only',qa='review-needed',production_eligible=False,approved_asset_artifacts=[],semantic_observation_id=state['observation_id'],separation='source-visible candidate; partial group possible; no hidden reconstruction',description=state['note'],refinement_v2={'version':2,'status':'review-needed','source_frame':parent['reference_frame'],'source_frame_path':state['source_frame_path'],'source_time':state['source_time'],'bbox_pixels':state['bbox_pixels'],'selection_method':'visually annotated representative-frame ROI; bounded parallel same-frame expanded crop retry','limitations':state['note']},preferred_reference_artifacts=[str((d/'source-roi.png').relative_to(LIB))],artifacts=[])
            for f,k in [('source-roi.png','source-reference-crop'),('candidate-alpha.png','split-visible-component-alpha'),('candidate-alpha-2k.png','semantic-candidate-QHD-Lanczos')]:
                with Image.open(d/f) as im:r['artifacts'].append({'kind':k,'path':str((d/f).relative_to(LIB)),'dimensions':list(im.size),'alpha':im.mode=='RGBA','production_eligible':False,'qa':'review-needed'})
            c['records'].append(r);new.add(key);records[key]=r
        progress['records'][key]=state
    if new:
        apply_gate(c,LIB,record_ids=new,page_group='parallel-isolation-'+str(int(time.time())))
        for key in new:progress['records'][key]['status']=records[key]['edge_quality_v4']['status']
    write(p,progress);r=progress['records'];c['semantic_isolation']={**c.get('semantic_isolation',{}),'attempted':len(r),'counts':dict(collections.Counter(x['status'] for x in r.values())),'distinct_observations_attempted':len({x['observation_id'] for x in r.values()}),'queue':str(p.relative_to(LIB)),'scope':'visually selected source ROIs; not production approved or exhaustive'}
    import_module('video-intelligence-organize').save_catalog(c)
    return c['semantic_isolation']
def main():
    p=argparse.ArgumentParser();p.add_argument('--annotations',type=Path,default=Q/'parallel-rois.tsv');p.add_argument('--workers',type=int,default=4);p.add_argument('--threads',type=int,default=2);p.add_argument('--timeout',type=int,default=75);p.add_argument('--retries',type=int,default=1);p.add_argument('--child',type=Path);a=p.parse_args()
    WORK.mkdir(exist_ok=True)
    if a.child:
        t=read(a.child);r=worker(t,a.threads);write(WORK/(t['id']+'.result.json'),r);return
    if a.workers<1 or a.threads<1 or a.workers*a.threads>max(1,os.cpu_count() or 1):p.error('worker thread budget exceeds logical CPU count')
    with open(WORK/'run.lock','a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        jobs=list(tasks(a.annotations));status=WORK/'progress.json';done=[];started=time.monotonic()
        def update(stage):
            write(status,{'stage':stage,'total':len(jobs),'completed':len(done),'counts':dict(collections.Counter(r['status'] for r in done)),'workers':a.workers,'threads_per_worker':a.threads,'seconds':round(time.monotonic()-started,2),'heartbeat_epoch':time.time(),'production_approved':0})
        update('running')
        with ThreadPoolExecutor(max_workers=a.workers) as pool:
            futures=[pool.submit(run_child,t,a.threads,a.timeout,a.retries) for t in jobs]
            for future in as_completed(futures):
                r=future.result();done.append(r);update('running');print(f"{len(done)}/{len(jobs)} {r['reference_name']}: {r['status']}",flush=True)
        update('publishing');summary=publish(done);update('complete')
        history=WORK/'runs';history.mkdir(exist_ok=True);write(history/(str(time.time_ns())+'.json'),{**read(status),'annotation_file':a.annotations.name,'summary':summary});print(json.dumps(summary),flush=True)
if __name__=='__main__':main()
