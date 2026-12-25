#!/usr/bin/env python3
"""Build categorized, evidence-linked reference entries for completed video-intelligence jobs."""
import argparse, collections, json, math, os, re
from pathlib import Path
import cv2
from video_asset_quality import frame_quality
import numpy as np
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[1]
LIB=ROOT/'out/video-intelligence/asset-library'
# Optional local review annotations; generated reference evidence stays outside Git.
annotation_path=ROOT/'out/video-intelligence/review-annotations.json'
ANNOTATIONS=json.loads(annotation_path.read_text()) if annotation_path.is_file() else {}
ANNOTATIONS={name:{int(scene):value for scene,value in scenes.items()} for name,scenes in ANNOTATIONS.items()}

def dump(p,x):
 tmp=p.with_name(p.name+'.tmp');tmp.write_text(json.dumps(x,indent=2,ensure_ascii=False)+'\n');tmp.replace(p)
def rel(p):return os.path.relpath(p,LIB)
def frame(job,i):return job/'frames'/f'frame-{i:08d}.png'
def image(job,i):return Image.open(frame(job,i)).convert('RGB')
def safe(s):return re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-') or 'text'
def uhd(img):
 w,h=(2160,3840) if img.height>=img.width else (3840,2160);scale=min(w/img.width,h/img.height);return img.resize((round(img.width*scale),round(img.height*scale)),Image.Resampling.LANCZOS)
def make_sheet(paths,labels,dest):
 imgs=[]
 for p in paths:
  v=Image.open(p).convert('RGB');v.thumbnail((170,270));imgs.append(v)
 out=Image.new('RGB',(180*len(imgs),300),'#191b20');draw=ImageDraw.Draw(out)
 for k,(im,label) in enumerate(zip(imgs,labels)):out.paste(im,(180*k+(180-im.width)//2,5));draw.text((180*k+4,279),label,fill='white')
 out.save(dest)
def motion_features(job,mapping):
 prev=None; rows=[]
 for a in mapping:
  im=cv2.imread(str(frame(job,a['index']))); im=cv2.resize(im,(160,270)); gray=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
  d={'frame':a['index'],'time':a['time'],'luma':round(float(gray.mean()),3),'sharpness':round(float(cv2.Laplacian(gray,cv2.CV_64F).var()),3)}
  if prev is not None:
   d['mean_abs_change']=round(float(cv2.absdiff(prev,gray).mean()),3); pts=cv2.goodFeaturesToTrack(prev,maxCorners=100,qualityLevel=.02,minDistance=5)
   if pts is not None and len(pts)>=6:
    q,ok,_=cv2.calcOpticalFlowPyrLK(prev,gray,pts,None); good=ok.flatten()==1
    if np.count_nonzero(good)>=6:
     mat,inlier=cv2.estimateAffinePartial2D(pts[good],q[good],method=cv2.RANSAC,ransacReprojThreshold=2.5)
     if mat is not None:
      d['affine_estimate']={'translation_x_norm':round(float(mat[0,2]/160),5),'translation_y_norm':round(float(mat[1,2]/270),5),'scale':round(float(math.hypot(mat[0,0],mat[1,0])),5),'rotation_deg':round(float(math.degrees(math.atan2(mat[1,0],mat[0,0]))),4),'inlier_ratio':round(float(inlier.mean()),3),'warning':'screen-space global fit, unreliable across cuts; not camera pose'}
  rows.append(d);prev=gray
 return rows

def organize(job,catalog,full):
 m=json.loads((job/'manifest.json').read_text()); sha=m['source_sha256']; source_id='src-'+sha[:20]; source_name=m['source_name']; records=[]; mapping=json.loads((job/'frame-index.json').read_text()); src=LIB/'00_sources'/source_id;src.mkdir(parents=True,exist_ok=True)
 comps=[]
 for p in job.glob('components-*/manifest.json'):
  cm=json.loads(p.read_text());comps.append((p,cm))
 comp_path,comp=max(comps,key=lambda v:v[1]['counts']['frames']) if comps else (None,{'assets':[],'counts':{}})
 if full and comp.get('counts',{}).get('frames')!=m['frame_count']:raise RuntimeError(f'Full component manifest unavailable for {source_name}')
 comp_dir=comp_path.parent if comp_path else None; by_frame=collections.defaultdict(list)
 for a in comp['assets']:by_frame[a['source_frame']].append(a)
 source={'id':source_id,'name':source_name,'sha256':sha,'frames':m['frame_count'],'scenes':len(m['scenes']),'frame_index':rel(job/'frame-index.json'),'original_frame_folder':rel(job/'frames'),'ingest_manifest':rel(job/'manifest.json'),'candidate_manifest':rel(comp_path) if comp_path else None,'counts':comp['counts'],'rights':'private-reference-only'};dump(src/'source.json',source)
 features=motion_features(job,mapping);dump(src/'screen-motion.json',features)
 def entry(cat,name,scene,i,usage,artifacts=None,**extra):
  ident=f'{cat[3:]}-{sha[:12]}-s{scene["id"]:02d}-{safe(name)}';folder=LIB/cat/ident;folder.mkdir(parents=True,exist_ok=True)
  meta={'id':ident,'reference_name':name,'category':cat,'source_id':source_id,'source_sha256':sha,'source_name':source_name,'scene':scene['id'],'start_frame':scene['start_frame'],'end_frame':scene['end_frame'],'start_time':mapping[scene['start_frame']]['time'],'end_time':mapping[scene['end_frame']]['time'],'reference_frame':i,'source_time':mapping[i]['time'],'source_frame_path':rel(frame(job,i)),'rights':'private-reference-only','qa':'review-needed','when_to_use':usage,'when_to_avoid':'Do not directly reuse source pixels commercially or treat an uncertain extraction as a clean layer.','artifacts':artifacts or [],**extra};return folder,meta
 def artifact(meta,kind,path):
  assert path.is_file();meta['artifacts'].append({'kind':kind,'path':rel(path)})
 def save(folder,meta):dump(folder/'asset.json',meta);records.append(meta)
 annotations=ANNOTATIONS.get(source_name,{})
 for scene in m['scenes']:
  quality=frame_quality(job,scene,mapping); i=quality['selected'];
  if i is None:continue # Short/unstable scenes are transition evidence only.
  im=image(job,i); desc,items=annotations.get(scene['id'],('Unreviewed scene',[]));scene_ids=[]
  for cat,name,box in items:
   folder,a=entry(cat,name,scene,i,'Reference for the named composition/prop/graphic; recreate independently when matching scene intent.',separation='reference crop, surrounding pixels may remain',bbox_normalized=box)
   clip=im.crop(tuple(round(v*(im.width if j%2==0 else im.height)) for j,v in enumerate(box))) if box else im.copy(); d=folder/'original';d.mkdir(exist_ok=True);p=d/'reference.png';clip.save(p);artifact(a,'source-reference-crop',p);a['dimensions']=list(clip.size)
   e=folder/'enhanced';e.mkdir(exist_ok=True);p=e/'uhd-fit.png';uhd(clip).save(p);artifact(a,'standard-Lanczos-UHD-fit',p)
   if cat=='03_motion_graphics' and any(tag in name for tag in ('extruded','depth','floating','orbit','headline','title')):
    evidence={'role':'3D/2.5D typography or floating graphic reference; depth estimated from flattened footage','reference_frame':i,'bbox_normalized':box,'source_time':mapping[i]['time'],'appearance':{'font':'unknown','extrusion':'visually suggested for extruded title names; dimensions unknown','material':'blue luminous/chrome-like appearance when visually indicated by reference name; exact material unknown'},'motion':{'screen_space_observations':features[scene['start_frame']:scene['end_frame']+1],'relative_z':'unknown','rotation_xyz':'unknown','easing':'unknown','occlusion':'unverified; inspect subject crossings','measurement':'global screen-space estimate, not text-specific transform'},'recreation_recipe':['Create original editable text or graphic matching composition intent.','Use beveled/extruded text or planar card with soft highlights where visually appropriate.','Animate editable position, scale, opacity and rotation; anchor to measured visual cues after review.','Separate front/rear layers with subject matte for orbit and depth effects.','Check readable safe-zone and verify at matched frame timestamps.'],'qa':'review-needed','when_to_use':'Short hook, focal headline, dynamic graphic emphasis.','when_to_avoid':'Long dialogue text, small screen readability, unresolved occlusion.'}
    dump(folder/'motion.json',evidence);artifact(a,'3d-motion-reference',folder/'motion.json');a['depth_recreation_status']='candidate, no original 3D mesh or exact transform recovered'
   if cat=='01_characters':
    candidates=[x for x in by_frame[i] if x['category']=='foreground-candidate'];
    if candidates:artifact(a,'mixed-saliency-candidate',comp_dir/candidates[0]['path'])
   save(folder,a);scene_ids.append(a['id'])
  # Preserve visible background and per-scene sequence references; no recovered hidden plate.
  b=[a for a in by_frame[i] if a['category'] in ('visible-background','synthetic-clean-plate')]
  if b:
   folder,a=entry('06_backgrounds',f'{safe(desc)}-backdrop',scene,i,'Reference for stage, backdrop, lighting and visible environment; reconstruct original clean plate only with review.',separation='visible background with alpha holes; not complete background')
   for x in b:artifact(a,x['category'],comp_dir/x['path'])
   save(folder,a);scene_ids.append(a['id'])
  # Measured palette: quantized RGB colors and weights from actual full frame.
  quant=im.resize((128,128)).quantize(colors=8,method=Image.Quantize.MEDIANCUT);pal=quant.getpalette(); colors=[{'hex':'#%02x%02x%02x'%tuple(pal[k*3:k*3+3]),'fraction':round(n/(128*128),4)} for n,k in sorted(quant.getcolors(),reverse=True)]
  folder,a=entry('07_colors',f'{safe(desc)}-palette',scene,i,'Reference for scene grade, accent contrast and visual palette.',palette=colors,method='measured RGB quantization from full representative frame');dump(folder/'palette.json',colors);artifact(a,'palette',folder/'palette.json');save(folder,a);scene_ids.append(a['id'])
  # OCR samples grouped by exact recognized string; these are observations, not confirmed persistent tracks.
  text_groups=collections.defaultdict(list)
  for fi in range(scene['start_frame'],scene['end_frame']+1):
   for x in by_frame[fi]:
    if x['category']=='text-region' and x.get('confidence',0)>=.45:text_groups[x['text'].strip()].append(x)
  for j,(txt,obs) in enumerate(sorted(text_groups.items(),key=lambda x:(-len(x[1]),-max(y['confidence'] for y in x[1])))[:12]):
   best=max(obs,key=lambda x:x['confidence']); b=best['bbox']; folder,a=entry('05_subtitle_styles',f'ocr-{j:02d}-{safe(txt)[:35]}',scene,best['source_frame'],'Use as text positioning, emphasis and typography reference; replace text with original editable content.',reported_text=txt,role='visible text; caption/headline distinction unverified',font='unknown',appearance='reference crop; no isolated glyph',confidence=best['confidence'],observation_count=len(obs),observed_start_time=min(x['source_time'] for x in obs),observed_end_time=max(x['source_time'] for x in obs),exact_entry_exit='unknown')
   artifact(a,'ocr-crop',comp_dir/best['path']); track=[{'frame':x['source_frame'],'time':x['source_time'],'bbox_normalized':[round(x['bbox'][0]/im.width,5),round(x['bbox'][1]/im.height,5),round(x['bbox'][2]/im.width,5),round(x['bbox'][3]/im.height,5)],'confidence':x['confidence']} for x in sorted(obs,key=lambda y:y['source_frame'])];dump(folder/'motion.json',{'observations':track,'measurement':'OCR sample boxes; unchanged text can be multiple objects; association not confirmed','relative_z':'unknown','rotation_xyz':'unknown','font':'unknown','entry_exit':'unverified'});artifact(a,'text-motion-observations',folder/'motion.json');save(folder,a);scene_ids.append(a['id'])
  folder,a=entry('08_animations',f'{safe(desc)}-screen-motion',scene,i,'Use observed motion timing to propose editable transforms; confirm per-object tracking before applying.',method='screen-space optical flow and partial affine RANSAC; not true 3D');dump(folder/'motion.json',{'frames':features[scene['start_frame']:scene['end_frame']+1],'z_depth':'unknown','easing':'unknown','layer_depth':'unverified','when_to_use':a['when_to_use']});artifact(a,'motion-evidence',folder/'motion.json');save(folder,a);scene_ids.append(a['id'])
  folder,a=entry('11_edit_references',safe(desc)[:65],scene,i,'Use scene composition, visible timing and linked assets to build an original editable interpretation.',description=desc,links=scene_ids);save(folder,a)
 # Transitions: each candidate boundary, dense evidence window, no unsupported exact effect classification.
 for idx in range(1,len(m['scenes'])):
  incoming=m['scenes'][idx];outgoing=m['scenes'][idx-1];cut=incoming['start_frame'];start=max(0,cut-10);end=min(len(mapping)-1,cut+10); selection=sorted(set([start,max(start,cut-3),cut-1,cut,min(end,cut+3),end]));folder,a=entry('09_transitions',f'boundary-{cut:05d}',incoming,cut,'Inspect outgoing/incoming movement and timing to select a matching original cut, flash or reveal.',transition_family='candidate boundary; effect classification needs review',outgoing_scene=outgoing['id'],incoming_scene=incoming['id'],window_start=mapping[start]['time'],boundary=mapping[cut]['time'],window_end=mapping[end]['time'],window_duration=round(mapping[end]['time']-mapping[start]['time'],6))
  preview=folder/'preview';preview.mkdir(exist_ok=True);p=preview/'contact-sheet.png';make_sheet([frame(job,x) for x in selection],[f'F{x} {mapping[x]["time"]:.2f}s' for x in selection],p);artifact(a,'transition-evidence-sheet',p);p=folder/'transition.json';dump(p,{'family':a['transition_family'],'start_frame':start,'boundary_frame':cut,'end_frame':end,'start_time':mapping[start]['time'],'boundary_time':mapping[cut]['time'],'end_time':mapping[end]['time'],'outgoing_scene':outgoing['id'],'incoming_scene':incoming['id'],'evidence':[features[f] for f in range(start,end+1)],'exact_easing':'unknown','sound_sync':'unverified','frames':[rel(frame(job,x)) for x in selection]});artifact(a,'transition-timing',p);save(folder,a)
 if (job/'audio.wav').exists():
  folder,a=entry('10_audio','source-audio-and-onset-cues',m['scenes'][0],0,'Reference for beat and cut synchronization only; verify actual sound and clear rights before reuse.',audio=comp.get('audio',m.get('audio',{})));artifact(a,'source-audio',job/'audio.wav');
  if (job/'transcript.json').is_file():artifact(a,'unreviewed-transcript',job/'transcript.json')
  save(folder,a)
 catalog['sources']=[s for s in catalog.get('sources',[]) if s['id']!=source_id]+[source];catalog['records']=[r for r in catalog.get('records',[]) if r.get('source_id')!=source_id or r.get('category')=='review_queue' or (r.get('semantic_observation_id') and (LIB/r.get('source_frame_path','')).is_file())]+records
 return len(records)
def save_catalog(catalog):
 # Direct organizer runs fail closed too. Gate new records before publishing index.
 from video_asset_gate import apply_gate, VERSION
 for sid in {r['source_id'] for r in catalog['records'] if r.get('edge_quality_v4',{}).get('policy_version')!=VERSION}:
  apply_gate(catalog,LIB,sid)
 from video_asset_usage import enrich_catalog
 from video_asset_semantics import apply_semantics
 apply_semantics(catalog,LIB)
 enrich_catalog(catalog,LIB)
 records=catalog['records']; counts=collections.Counter(r['category'] for r in records); catalog.update({'source_count':len(catalog['sources']),'source_frames':sum(s['frames'] for s in catalog['sources']),'source_scenes':sum(s['scenes'] for s in catalog['sources']),'category_counts':dict(counts),'verified_reusable_assets':0,'status':'reference-candidates'})
 from video_asset_storyboards import generate
 catalog['storyboards']=generate(catalog,LIB)
 # Reference delivery does not depend on manual segmentation or visual acceptance.
 catalog['reference_delivery']={
  'mode':'automatic-private-reference',
  'sources':len(catalog['sources']),
  'sources_refined':sum(bool(s.get('refinement_v2')) for s in catalog['sources']),
  'records':len(records),
  'usage_documented':catalog.get('usage_documentation',{}).get('complete_fields',0),
  'technically_classified':sum(bool(r.get('edge_quality_v4',{}).get('status')) for r in records),
  'storyboards':catalog['storyboards']['videos'],
  'storyboards_required':sum(s.get('storyboard_required',True) for s in catalog['sources']),
  'manual_steps_required':False,
  'deferred':['manual component identification and ROI annotation','exhaustive independent motion-graphic separation','manual visual approval'],
  'production_verified':0,
 }
 dump(LIB/'catalog.json',catalog)
 lines=['# StyleMyVideo — Master Asset Library','','Private reference inventory. Candidate assets and measurements are not production-cleared or guaranteed clean layers.','',f'**Sources:** {catalog["source_count"]} | **Frames:** {catalog["source_frames"]} | **Scene candidates:** {catalog["source_scenes"]} | **Indexed entries:** {len(records)} | **Production verified:** 0','','## Categories','','| Category | Entries |','|---|---:|']+[f'| {k} | {v} |' for k,v in sorted(counts.items())]+['','## Sources','','| Reference | Frames | Scenes | Mask candidates | OCR crops |','|---|---:|---:|---:|---:|']
 for s in catalog['sources']:lines.append(f'| {s["name"]} | {s["frames"]} | {s["scenes"]} | {s.get("counts",{}).get("successful_masks",0)} | {s.get("counts",{}).get("ocr_regions",0)} |')
 semantic=catalog.get('semantic_review',{})
 if semantic:
  lines+=['','## Representative-frame semantic review','',f'{semantic["representative_scenes_inspected"]} previously unnamed scene references inspected across {semantic["sources_inspected"]} sources. Visible component observations are not individually isolated assets.']
  for category,count in semantic['observation_counts'].items():lines.append(f'- {category}: {count} visible groups — [category observations]({category}/SEMANTIC-OBSERVATIONS.json)')
 isolated=catalog.get('semantic_isolation')
 if isolated:
  lines+=['','## Semantic isolation attempts','',f'Attempt records: {isolated["attempted"]}. Status: {isolated["counts"]}. Linked ROI candidates are source-visible only, not production approved.',f'[Isolation evidence and blocked reasons]({isolated["queue"]})']
 storyboards=catalog.get('storyboards',{})
 if storyboards:
  lines+=['','## Per-video reference storyboards and planning templates','',f'{storyboards["videos"]} storyboard drafts, {storyboards["scenes"]} detected intervals, {storyboards["templates"]} original-edit planning templates. References remain private and unapproved.',f'[Open the visual storyboard gallery]({storyboards["index"]})']
 lines+=['','## Current reference delivery scope','','Automatic private reference delivery; manual object annotation, exhaustive separate motion graphics and manual visual approval are optional, not delivery blockers. Technical classifications remain unchanged. No automatic production approval.']
 lines+=['','## Reference index','','Usage instructions are original editing suggestions grounded in source observations, not verified production effects. Inspect the linked metadata for timing, placement, limitations and related records. OCR observations are not confirmed unique subtitle styles.','','| Reference name | Category | Source time | When to use | How to use | When to avoid | Quality | Metadata |','|---|---|---:|---|---|---|---|---|']
 for r in records:
  category=r['category']; d='90_review_queue' if category=='review_queue' else category; clean=lambda v: str(v).replace('|','/').replace('\n',' '); name=clean(r['reference_name']); when=clean(r['when_to_use']); how=clean(' → '.join(r['how_to_use'])); avoid=clean(r['when_to_avoid']); quality=r.get('edge_quality_v4',{}).get('status','unreviewed'); t=r.get('usage_guidance',{}).get('timing',{}).get('source_time');t=t if isinstance(t,(int,float)) else r.get('source_time',r.get('time',0));lines.append(f'| {name} | {d} | {t:.3f}s | {when} | {how} | {avoid} | {quality} | [data]({d}/{r["id"]}/asset.json) |')
 lines+=['','## Refinement v2 — transition-safe QHD candidates','', 'Use refinement_v2 metadata for selected same-shot images, 2K exports and QA. Legacy layers are reference-only.']
 for source in catalog['sources']:
  if source.get('refinement_v2'):lines.append(f'- {source["name"]}: {source["refinement_v2"]}')
 gate=catalog.get('edge_quality_v4',{})
 lines+=['','## Mandatory edge quality gate','', 'Technical candidates require visual inspection and rights clearance. No automatic approval.','',f'Status counts: {gate.get("counts",{})}',f'[Review queue]({gate.get("queue","90_review_queue/edge-quality-v4/queue.json")})']
 if (LIB/'90_review_queue/native-candidate-review/review.html').exists():
  lines+=['','[Local native source/light/dark comparison dashboard](90_review_queue/native-candidate-review/review.html). Pixel checks are not visual approval. Regenerate after candidate changes.']
 md=LIB/'MASTER-LIBRARY.md';tmp=md.with_name(md.name+'.tmp');tmp.write_text('\n'.join(lines)+'\n');tmp.replace(md)
def main():
 p=argparse.ArgumentParser();p.add_argument('jobs',type=Path,nargs='+');p.add_argument('--require-full',action='store_true');args=p.parse_args();catalog=json.loads((LIB/'catalog.json').read_text())
 for job in args.jobs:
  n=organize(job.resolve(),catalog,args.require_full);save_catalog(catalog);print(f'{job.name}: {n} categorized reference entries',flush=True)
if __name__=='__main__':main()
