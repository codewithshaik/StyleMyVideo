"""Resume category-routed reference extraction using local evidence only.
Run from project root with the existing isolated video-intelligence Python.
"""
import argparse, collections, fcntl, importlib, json, os, re, subprocess, sys, time
from pathlib import Path
import cv2
from PIL import Image
from video_asset_usage import LIB,read,write
from video_asset_quality import fit_2k
from video_asset_gate import apply_gate
ROOT=LIB.parents[2];OUT=LIB.parent
INV=OUT/'reels-inventory.json'; STATUS=OUT/'reels-category-progress.json'
ingest=importlib.import_module('video-intelligence')
organize=importlib.import_module('video-intelligence-organize')
components=importlib.import_module('video-intelligence-components')
ROUTES={'subs and background':(.35,False,False),'edit styles':(.5,True,True),'character speaking':(.25,True,True),'investigation':(.25,True,True),'animation':(.6,True,False),'motion graphics':(.5,True,False)}
MODEL=Path.home()/'PycharmProjects/kids-shorts-studio/data/clipper/ggml-base.bin'
def rel(p):return os.path.relpath(p,LIB)
def src_img(job,i):return job/'frames'/f'frame-{i:08d}.png'
def image(job,i):
 with Image.open(src_img(job,i)) as p:return p.convert('RGB')
def status(sha,**kw):
 d=read(STATUS) if STATUS.exists() else {'jobs':{}}
 d['jobs'].setdefault(sha,{}).update(kw,heartbeat_epoch=time.time());write(STATUS,d)
def classify_transition(text):
 patterns={'fade':r'\b(?:cross[ -]?fade|dissolve|fade)\b','slide':r'\b(?:slide|push|swipe)\b','wipe':r'\b(?:wipe|mask reveal)\b','zoom':r'\b(?:zoom|scale)\b','whip-pan':r'\b(?:whip pan|whip)\b','flash':r'\b(?:flash|white flash)\b','match-cut':r'\bmatch cut\b','spin':r'\b(?:spin|rotation)\b','hard-cut':r'\b(?:hard cut|jump cut)\b','glitch':r'\bglitch\b'}
 return [k for k,p in patterns.items() if re.search(p,text,re.I)]
def skill_recipes(source,job,records):
 # Strictly transcript mentions, never pretend a technique was visually measured.
 p=job/'transcript.json'; data=read(p) if p.exists() else {}
 mentions=[]
 for row in data.get('transcription',[]):
  for name in classify_transition(row.get('text','')):
   mentions.append({'type':name,'offsets_ms':row.get('offsets',{}),'transcript_status':'automatic transcription; mention not proof of demonstrated effect'})
 recipes={
 'fade':('opacity crossfade: outgoing 1→0, incoming 0→1','xfade: fade','Remotion TransitionSeries fade'),
 'slide':('move incoming from off-screen and optionally move outgoing opposite direction','xfade: slideleft/slideright','Remotion slide'),
 'wipe':('animate a clipping mask from edge to edge; keep underlying layers','xfade: wipeleft/wiperight','Remotion wipe'),
 'zoom':('keyframe scale and position around a chosen anchor; adjust focus at cut','custom transform','Remotion interpolate scale'),
 'whip-pan':('keyframe rapid horizontal translation and directional blur; cut during peak motion','custom transform','Remotion transform + blur'),
 'flash':('brief full-frame light overlay; control opacity; do not assume exact exposure','custom overlay','Remotion opacity overlay'),
 'match-cut':('align shared visual anchor, crop and position before making an instantaneous cut','cut','Remotion Sequence'),
 'spin':('keyframe rotation and scale around a chosen pivot','custom transform','Remotion interpolate rotation'),
 'hard-cut':('place adjacent clips on a common frame boundary, no overlap','concat','Remotion Sequence'),
 'glitch':('short original offset/opacity perturbation; keep source layers separate','custom overlay','Remotion frame-based offsets')}
 folder=LIB/'09_transitions'/'tutorial-skills'/source['id'];folder.mkdir(parents=True,exist_ok=True)
 items=[]
 for name in sorted({m['type'] for m in mentions}):
  technique,ffmpeg,remotion=recipes[name]
  items.append({'type':name,'label':name.replace('-',' ').title(),'when_to_use':'Use only where this effect supports an original shot change.','how_to_use':technique,'parameters':{'duration_frames':None,'easing':None,'direction':None,'anchor':None},'editable_suggested_defaults':{'duration_frames':0 if name in ('hard-cut','match-cut') else 8,'easing':'ease-in-out','direction':'left','anchor':'center','status':'original adjustable defaults, not measured source values'},'ffmpeg_mapping':ffmpeg,'remotion_mapping':remotion,'evidence':[m for m in mentions if m['type']==name],'template_status':'parameterized guidance; unverified exact effect; not wired to editor'})
 result={'source_id':source['id'],'source_name':source['name'],'mentions':mentions,'templates':items,'boundary_ids':[r['id'] for r in records if r['category']=='09_transitions'],'research':['https://ffmpeg.org/ffmpeg-filters.html#xfade','https://www.remotion.dev/docs/transitions/transitionseries'],'status':'transcript-derived candidate skills; exact technique and source timing not verified'}
 write(folder/'transition-templates.json',result)
 lines=['# Transition tutorial reference',f'Source: {source["name"]}',result['status'],'','## Skills']
 for item in items:lines.extend([f'### {item["label"]}',item['how_to_use'],f'FFmpeg: {item["ffmpeg_mapping"]}; Remotion: {item["remotion_mapping"]}.','Select duration, direction and easing based on authorized footage.'])
 if not items:lines.append('No confident English transition-name keyword detected. Preserve transcript and boundary references; do not invent a technique.')
 (folder/'SKILL.md').write_text('\n'.join(lines)+'\n')
 source['transition_skill']=rel(folder/'transition-templates.json')
def one(row):
 path=ROOT/row['path'];sha=row['source_sha256'];category=row['category'];interval,board,transcribe=ROUTES[category]
 c=read(LIB/'catalog.json')
 if any(s['sha256']==sha for s in c['sources']):status(sha,status='skipped-existing');return
 status(sha,status='ingest',name=path.name,category=category,folder=row['folder'])
 job,m=ingest.ingest(path,interval,False,3000,MODEL if transcribe and MODEL.exists() else None)
 mapping=read(job/'frame-index.json'); selected={a['index']:a for a in m['assets']};sid='src-'+sha[:20]
 folder=LIB/'00_sources'/sid;folder.mkdir(exist_ok=True)
 source={'id':sid,'name':path.name,'sha256':sha,'frames':len(selected),'full_frame_count':m['frame_count'],'scenes':len(m['scenes']),'frame_index':rel(job/'frame-index.json'),'original_frame_folder':rel(job/'frames'),'ingest_manifest':rel(job/'manifest.json'),'candidate_manifest':None,'counts':{'sampled_frames':len(selected)},'rights':'private-reference-only','reel_folder':row['folder'],'processing_route':category,'storyboard_required':board,'sampling_interval_seconds':interval}
 status(sha,status='extracting',scene_count=len(m['scenes']),sampled_frames=len(selected),full_frame_count=m['frame_count'])
 from rapidocr_onnxruntime import RapidOCR
 reader=RapidOCR(intra_op_num_threads=2,inter_op_num_threads=1)
 masker=components.load_session(2) if category in ('character speaking','investigation') else None
 records=[]; quality=[]; features=[]
 if board:
  features=organize.motion_features(job,[mapping[x] for x in sorted(selected)])
  write(folder/'sampled-screen-motion.json',{'frames':features,'limitations':'Sparse sampled screen motion, not continuous motion or camera pose.'})
 def entry(cat,scene,i,name,description,artifacts=None,**fields):
  key=f'{cat[3:]}-{sha[:12]}-s{scene["id"]:03d}-{organize.safe(name)}';d=LIB/cat/key;d.mkdir(exist_ok=True)
  r={'id':key,'category':cat,'reference_name':name,'source_id':sid,'source_sha256':sha,'source_name':path.name,'scene':scene['id'],'start_frame':scene['start_frame'],'end_frame':scene['end_frame'],'start_time':mapping[scene['start_frame']]['time'],'end_time':mapping[scene['end_frame']]['time'],'reference_frame':i,'source_time':mapping[i]['time'],'source_frame_path':rel(src_img(job,i)),'rights':'private-reference-only','qa':'reference-candidate','description':description,'artifacts':artifacts or [],**fields}
  records.append(r);return d,r
 def artifact(r,kind,p,alpha=False):
  r['artifacts'].append({'kind':kind,'path':rel(p),'alpha':alpha,'production_eligible':False})
 checkpoints=folder/'route-checkpoints';checkpoints.mkdir(exist_ok=True)
 for s in m['scenes']:
  cp=checkpoints/('scene-%04d.json'%s['id'])
  if cp.exists():
   saved=read(cp)
   if saved.get('version')==1 and all((LIB/a['path']).is_file() for r in saved['records'] for a in r['artifacts']):
    quality.append(saved['quality']);records.extend(saved['records'])
    status(sha,status='extracting',completed_scenes=s['id']+1,records=len(records));continue
  scene_start=len(records)
  choices=[i for i in selected if s['start_frame']<=i<=s['end_frame']]
  stable=[i for i in choices if s['start_frame']+2<=i<=s['end_frame']-2] or choices
  center=(s['start_frame']+s['end_frame'])/2
  # Prefer sharp interior sample, break ties toward center.
  i=max(stable,key=lambda x:(selected[x]['metrics'].get('sharpness_variance',0),-abs(x-center)))
  short=s['end_frame']-s['start_frame']<3
  quality.append({'scene':s['id'],'selected':i,'transition_only':short,'samples':choices,'status':'sampled same-shot selection; not full-frame semantic verification','asset_strategy':('Detailed subject matte, typography, foreground/background and composition references; individual props not confirmed.' if masker else ('Use source samples and editable shape/text layers first; separate an object only if it moves independently or needs occlusion. No exhaustive frame extraction.' if category in ('animation','motion graphics') else 'Use actual scene samples and transition tutorial evidence.'))})
  im=image(job,i)
  if board:
   d,r=entry('11_edit_references',s,i,f'{category} shot {s["id"]+1}',f'Source-folder {row["folder"]}; shot composition reference, semantic layer identity not verified.')
   artifact(r,'source-reference-crop',src_img(job,i))
   d,r=entry('04_designs',s,i,'scene-composition','Editable layout reference; use original/authorized artwork.')
   artifact(r,'source-reference-crop',src_img(job,i))
   pal=im.resize((128,128)).quantize(colors=8);p=pal.getpalette()
   colors=[{'hex':'#%02x%02x%02x'%tuple(p[k*3:k*3+3]),'fraction':round(n/16384,4)} for n,k in sorted(pal.getcolors(),reverse=True)]
   d,r=entry('07_colors',s,i,'scene-palette','Measured representative frame palette.',palette=colors);write(d/'palette.json',colors);artifact(r,'palette',d/'palette.json')
   d,r=entry('08_animations',s,i,'sampled-screen-motion','Measured sampled screen motion; exact layer keyframes unknown.')
   write(d/'motion.json',{'frames':[f for f in features if s['start_frame']<=f['frame']<=s['end_frame']],'z_depth':'unknown','easing':'unknown','measurement':'sampled global motion'})
   artifact(r,'motion-evidence',d/'motion.json')
  if not short and (category!='edit styles'):
   d,r=entry('06_backgrounds',s,i,'scene-background-reference','Full-frame background/composition reference, may contain foreground; not an isolated clean plate.')
   artifact(r,'source-reference-crop',src_img(job,i))
   if masker:
    mask=components.matte(masker,im)
    fg=im.convert('RGBA');fg.putalpha(mask)
    from PIL import ImageOps
    bg=im.convert('RGBA');bg.putalpha(ImageOps.invert(mask))
    bg.save(d/'visible-background.png',compress_level=1);artifact(r,'visible-background',d/'visible-background.png',True)
    d,r=entry('01_characters',s,i,'mixed-foreground-candidate','Saliency foreground candidate; speaker, objects and graphics may overlap; not an isolated person.')
    fg.save(d/'foreground.png',compress_level=1);artifact(r,'mixed-saliency-candidate',d/'foreground.png',True)
    fit_2k(fg).save(d/'foreground-2k.png',compress_level=1);artifact(r,'QHD-reference-candidate',d/'foreground-2k.png',True)
    import numpy as np
    alpha=np.asarray(mask);count,labels,stats,_=cv2.connectedComponentsWithStats((alpha>=128).astype(np.uint8),8)
    islands=sorted(range(1,count),key=lambda k:int(stats[k,cv2.CC_STAT_AREA]),reverse=True)
    for k in islands[1:5]:
     x,y,w,h,area=map(int,stats[k]);margin=5
     if area<max(60,im.width*im.height*.003) or min(x,y,im.width-x-w,im.height-y-h)<margin:continue
     box=(x-margin,y-margin,x+w+margin,y+h+margin)
     region=(labels==k).astype(np.uint8);support=cv2.dilate(region,np.ones((3,3),np.uint8))
     aa=np.where(support,alpha,0).astype(np.uint8);aa[aa<18]=0;aa[aa>237]=255
     crop=im.crop(box);rgba=crop.convert('RGBA');rgba.putalpha(Image.fromarray(aa).crop(box))
     d,r=entry('02_objects',s,i,f'detached-foreground-region-{k}','Independent saliency region candidate; prop versus graphic identity unknown.',refinement_v2={'bbox_pixels':list(box),'source_frame_path':rel(src_img(job,i)),'source_time':mapping[i]['time'],'selection_method':'detached connected foreground region only'})
     rgba.save(d/'candidate.png',compress_level=1);artifact(r,'split-visible-component-alpha',d/'candidate.png',True)

  # OCR only, on distinct sampled frames; no full per-frame segmenting.
  if category!='edit styles':
   tracks=collections.defaultdict(list)
   for j in choices:
    if j!=i and selected[j].get('near_duplicate_of'):continue
    for x in components.text_regions(reader,image(job,j)):
     if x.get('confidence',0)>=.55:tracks[x['text'].strip()].append((j,x))
   for n,(txt,obs) in enumerate(sorted(tracks.items(),key=lambda x:(-len(x[1]),-max(y[1]['confidence'] for y in x[1])))[:18]):
    j,x=max(obs,key=lambda y:y[1]['confidence']); d,r=entry('05_subtitle_styles',s,j,f'ocr-{n:02d}-{organize.safe(txt)[:35]}','Observed typography reference, caption/headline distinction unverified.',reported_text=txt,confidence=x['confidence'],font='unknown',observed_start_time=mapping[obs[0][0]]['time'],observed_end_time=mapping[obs[-1][0]]['time'],observation_count=len(obs),exact_entry_exit='unknown')
    p=d/'ocr.png';crop=image(job,j).crop(x['bbox']);crop.save(p,compress_level=1);artifact(r,'ocr-crop',p)
    fit_2k(crop.convert('RGBA')).save(d/'ocr-2k.png',compress_level=1);artifact(r,'QHD-reference-candidate',d/'ocr-2k.png',True)
    write(d/'motion.json',{'observations':[{'frame':j,'time':mapping[j]['time'],'bbox_normalized':[round(v/(im.width if k%2==0 else im.height),5) for k,v in enumerate(x['bbox'])],'confidence':x['confidence']} for j,x in obs],'measurement':'sampled OCR text matches only, not exact text tracking','relative_z':'unknown','entry_exit':'unverified'})
    artifact(r,'text-motion-observations',d/'motion.json')
  write(cp,{'version':1,'quality':quality[-1],'records':records[scene_start:]})
  status(sha,status='extracting',completed_scenes=s['id']+1,records=len(records))
 if board:
  for prev,s in zip(m['scenes'],m['scenes'][1:]):
   cut=s['start_frame'];pre=prev['end_frame'];d,r=entry('09_transitions',s,cut,f'boundary-{cut:05d}','Detected boundary; effect type and exact duration unknown.',transition_family='candidate boundary',outgoing_scene=prev['id'],incoming_scene=s['id'],boundary=mapping[cut]['time'],window_start=mapping[pre]['time'],window_end=mapping[cut]['time'])
   organize.make_sheet([src_img(job,pre),src_img(job,cut)],['Before','After'],d/'contact-sheet.png');artifact(r,'transition-evidence-sheet',d/'contact-sheet.png')
   write(d/'transition.json',{'outgoing_scene':prev['id'],'incoming_scene':s['id'],'boundary_frame':cut,'boundary_time':mapping[cut]['time'],'start_time':mapping[pre]['time'],'end_time':mapping[cut]['time'],'effect_type':'unknown','effect_duration':'unknown'});artifact(r,'transition-timing',d/'transition.json')
  if (job/'transcript.json').exists():
   s=m['scenes'][0];d,r=entry('10_audio',s,s['start_frame'],'source-transcript','Automatic transcript and source timing; reference only, no playback or music reproduction.')
   artifact(r,'unreviewed-transcript',job/'transcript.json')
 if category=='edit styles':skill_recipes(source,job,records)
 write(folder/'frame-quality-v2.json',quality);source['refinement_v2']={'quality_index':rel(folder/'frame-quality-v2.json'),'status':'sampled same-shot reference selection','stable_scenes':sum(not q['transition_only'] for q in quality),'transition_only_scenes':sum(q['transition_only'] for q in quality)}
 write(folder/'source.json',source)
 c['sources'].append(source);c['records'].extend(records);apply_gate(c,LIB,sid);organize.save_catalog(c)
 status(sha,status='complete',records=len(records),storyboard=board,transition_skill=source.get('transition_skill'),sampled_frames=len(selected))
def main():
 a=argparse.ArgumentParser();a.add_argument('--one');a.add_argument('--limit',type=int);a.add_argument('--status',action='store_true');a=a.parse_args()
 rows=read(INV)['videos'];queued=[r for r in rows if r['status']=='queued']
 if a.status:
  done={s['sha256'] for s in read(LIB/'catalog.json')['sources']}
  progress=read(STATUS)['jobs'] if STATUS.exists() else {}
  results=collections.defaultdict(lambda:{'new':0,'complete':0,'skipped':0,'failed':0,'active':0})
  for row in rows:
   group=results[row['category']];sha=row['source_sha256'];job=progress.get(sha,{})
   if row['status']!='queued':group['skipped']+=1;continue
   group['new']+=1
   if sha in done:group['complete']+=1
   elif job.get('status')=='failed':group['failed']+=1
   elif job.get('status') in ('starting','ingest','extracting') and time.time()-job.get('heartbeat_epoch',0)<180:group['active']+=1
  print(json.dumps(dict(results),indent=2));return
 if a.one:
  one(next(r for r in queued if r['source_sha256']==a.one));return
 order={k:i for i,k in enumerate(ROUTES)};queued.sort(key=lambda r:order[r['category']])
 with open(OUT/'reels-category.lock','a') as lock:
  fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
  n=0
  for row in queued:
   sha=row['source_sha256'];c=read(LIB/'catalog.json')
   if any(s['sha256']==sha for s in c['sources']):continue
   if a.limit is not None and n>=a.limit:break
   n+=1
   for attempt in range(2):
    status(sha,status='starting',name=Path(row['path']).name,category=row['category'],attempt=attempt)
    try:
     p=subprocess.Popen([sys.executable,'-B',__file__,'--one',sha])
     started=time.time()
     while p.poll() is None:
      time.sleep(3)
      job=read(STATUS)['jobs'][sha]
      timeout=180 if job['status']=='extracting' else 900
      if time.time()-job['heartbeat_epoch']>timeout or time.time()-started>1800:
       p.terminate()
       try:p.wait(timeout=10)
       except subprocess.TimeoutExpired:p.kill();p.wait()
       raise subprocess.TimeoutExpired(p.args,timeout)
     if p.returncode==0:break
     reason=f'worker exit {p.returncode}'
    except subprocess.TimeoutExpired:reason='worker heartbeat or per-video timeout'
    status(sha,status='failed',error=reason,attempt=attempt)
   print(f'{n}: {row["path"]} — {read(STATUS)["jobs"][sha]["status"]}',flush=True)
if __name__=='__main__':main()
