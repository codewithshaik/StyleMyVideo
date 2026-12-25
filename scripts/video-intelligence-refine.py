#!/usr/bin/env python3
"""Refine existing reference catalog without altering raw frames or pretending hidden pixels are known."""
import argparse, collections, importlib.util, json, os, sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image,ImageDraw
from video_asset_quality import frame_quality,fit_2k,isolate_roi,recover_background
ROOT=Path(__file__).resolve().parents[1]; LIB=ROOT/'out/video-intelligence/asset-library'
# Optional private source-specific review overrides, not bundled with the code.
review_path=ROOT/'out/video-intelligence/refinement-overrides.json'
review=json.loads(review_path.read_text()) if review_path.is_file() else {}
PILOT={name:{int(scene):frame for scene,frame in scenes.items()} for name,scenes in review.get('preferred_frames',{}).items()}
OVERRIDES=review.get('asset_overrides',{})
def read(p):return json.loads(p.read_text())
def write(p,x):
 t=p.with_suffix(p.suffix+'.tmp');t.write_text(json.dumps(x,indent=2,ensure_ascii=False)+'\n');t.replace(p)
def rel(p):return os.path.relpath(p,LIB)
def source_frame(job,i):return job/'frames'/f'frame-{i:08d}.png'
def load_img(job,i):return np.array(Image.open(source_frame(job,i)).convert('RGB'))
def bbox_px(box,w,h):return tuple(max(0,min(w if j%2==0 else h,round(a*(w if j%2==0 else h)))) for j,a in enumerate(box))
def refine(catalog,source):
 job=(LIB/source['ingest_manifest']).resolve().parent; comp_path=(LIB/source['candidate_manifest']).resolve(); comp=comp_path.parent
 m=read(job/'manifest.json');mapping=read(job/'frame-index.json'); scenes={s['id']:s for s in m['scenes']}
 by=collections.defaultdict(list)
 for a in read(comp_path)['assets']:
  if a['category']=='text-region':by[a['source_frame']].append(a)
 qualities={s['id']:frame_quality(job,s,mapping) for s in m['scenes']}
 for scene,q in qualities.items():
  override=PILOT.get(source['name'],{}).get(scene)
  if override in q['ranked_frames']:
   q['selected']=override;q['selection_method']='human visual comparison of full-frame candidates'
  else:q['selection_method']='automated ranking; not semantic verification'
 sd=LIB/'00_sources'/source['id'];write(sd/'frame-quality-v2.json',list(qualities.values()))
 def sal(i):
  return np.array(Image.open(comp/f'frame-{i:08d}'/'saliency-mask.png').convert('L'))
 def exclusion(i,shape):
  e=np.zeros(shape,np.uint8)
  for o in by[i]:
   if o['confidence']>=.7:cv2.fillPoly(e,[np.array(o['polygon'],np.int32)],255)
  return e
 stats=collections.Counter(); records=[r for r in catalog['records'] if r['source_id']==source['id']]
 for r in records:
  cat=r['category'];sid=r['scene'];q=qualities[sid];folder=LIB/('90_review_queue' if cat=='review_queue' else cat)/r['id'];dest=folder/'refined-v2';dest.mkdir(parents=True,exist_ok=True)
  r['artifacts']=[a for a in r['artifacts'] if not a.get('refinement_v2') and not a.get('edge_quality_v4')];r.pop('edge_quality_v4',None);r['production_eligible']=False;r['approved_asset_artifacts']=[]
  info={'version':2,'target':'QHD fit, 1440x2560 portrait / 2560x1440 landscape','status':'review-needed','selection_evidence':rel(sd/'frame-quality-v2.json'),'prior_reference_frame':r.get('reference_frame',r.get('frame'))}
  def save_img(name,img,kind):
   p=dest/name;img.save(p);r['artifacts'].append({'kind':kind,'path':rel(p),'dimensions':list(img.size),'alpha':img.mode=='RGBA','refinement_v2':True})
   stats['images']+=1
   if '2k' in name:stats['2k']+=1
  def save_2k(img,name,kind):
   save_img(name+'-2k.png',fit_2k(img),kind+'-QHD-Lanczos')
  i=q['selected']
  if q['transition_only'] or i is None:
   info.update(status='transition-evidence-only',reason='No stable standalone frame in this scene; no cross-scene substitution')
   stats['transition_only_records']+=1
  elif cat in ('01_characters','02_objects','03_motion_graphics','04_designs','05_subtitle_styles','06_backgrounds'):
   rect=r.get('bbox_normalized'); selected_reason=q['selection_method']
   if r['reference_name'] in OVERRIDES and source['name'] in PILOT:
    f,box=OVERRIDES[r['reference_name']]
    if scenes[sid]['start_frame']<=f<=scenes[sid]['end_frame'] and f in q['ranked_frames']:
     i=f;rect=box;selected_reason='visually reviewed component-specific frame and corrected ROI'
   # Keep text identity; never take a different word from a better-looking shot.
   if cat=='05_subtitle_styles':
    txt=r['reported_text'];matches=[o for f in q['ranked_frames'] for o in by[f] if o['text'].strip()==txt and o['confidence']>=.7]
    if not matches:
     info.update(status='no-stable-text-match',reason='No matching high-confidence text in eligible frames');stats['text_deferred']+=1;i=None
    else:
     best=max(matches,key=lambda o:o['confidence']+.035*q['frames'][o['source_frame']-scenes[sid]['start_frame']]['score']);i=best['source_frame'];selected_reason='same OCR string on eligible frame';rect=best['bbox'];info['ocr_confidence']=best['confidence']
   if i is not None:
    rgb=load_img(job,i);h,w=rgb.shape[:2];im=Image.fromarray(rgb);info.update(source_frame=i,source_time=mapping[i]['time'],source_frame_path=rel(source_frame(job,i)),selection_method=selected_reason)
    if cat=='06_backgrounds':
     mask=np.maximum(sal(i),exclusion(i,(h,w)));neighbors=[]
     for f in sorted(q['ranked_frames'],key=lambda f:abs(f-i)):
      if f==i or abs(f-i)<2:continue
      neighbors.append((load_img(job,f),np.maximum(sal(f),exclusion(f,(h,w)))))
      if len(neighbors)>=6:break
     plate,count=recover_background(rgb,mask,neighbors);info.update(recovered_candidate_pixels=count,remaining_transparent_pixels=int((np.array(plate)[:,:,3]==0).sum()),background_method='same-shot static-coordinate agreement; approximate, hidden content remains unknown')
     save_img('background-neighbor-candidate.png',plate,'temporal-background-candidate');save_2k(plate,'background-neighbor-candidate','temporal-background-candidate');stats['backgrounds']+=1;stats['neighbor_pixels']+=count
    else:
     box=tuple(rect) if cat=='05_subtitle_styles' else bbox_px(rect,w,h) if rect else (0,0,w,h)
     crop=im.crop(box);info['bbox_pixels']=list(box);save_img('reference.png',crop,'transition-safe-reference');save_2k(crop,'reference','transition-safe-reference')
     if cat in ('01_characters','02_objects','03_motion_graphics') and rect:
      exclude=exclusion(i,(h,w)) if cat in ('01_characters','02_objects') else None
      # Explicitly avoid assigning the trophy to the astronaut; hand/trophy overlap
      # is unresolved, not reconstructed. Preserve the original reference.
      if r['reference_name']=='astronaut-character':
       x0,y0,x1,y1=bbox_px((.71,.38,.93,.60),w,h);exclude[y0:y1,x0:x1]=255
      rgba,qa=isolate_roi(rgb,box,sal(i) if cat=='01_characters' else None,exclude);info['isolation']=qa
      if rgba is not None:
       save_img('isolated-candidate.png',rgba,'roi-alpha-candidate');save_2k(rgba,'isolated-candidate','roi-alpha-candidate');stats['alpha_candidates']+=1
      else:stats['alpha_deferred']+=1
     if cat=='05_subtitle_styles':info['glyph_status']='OCR reference only; no clean glyph alpha or font verified'
    stats['refined_visual_records']+=1
  elif cat in ('09_transitions','08_animations','10_audio','07_colors','11_edit_references','review_queue'):
   info['status']='evidence-retained';info['reason']='Non-image metadata/transition evidence retained; no artificial 2K conversion of timing data'
  r['refinement_v2']=info;write(dest/'quality.json',info);r['artifacts'].append({'kind':'quality-refinement-v2','path':rel(dest/'quality.json'),'refinement_v2':True});write(folder/'asset.json',r)
 source['refinement_v2']={'quality_index':rel(sd/'frame-quality-v2.json'),'stable_scenes':sum(q['selected'] is not None for q in qualities.values()),'transition_only_scenes':sum(q['transition_only'] for q in qualities.values()),'counts':dict(stats)}
 write(sd/'source.json',source);return dict(stats)
def main():
 p=argparse.ArgumentParser();p.add_argument('--source-prefix',default='');a=p.parse_args();catalog=read(LIB/'catalog.json');totals=collections.Counter()
 for source in catalog['sources']:
  if not source['name'].startswith(a.source_prefix):continue
  print('Refining',source['name'],flush=True);stats=refine(catalog,source);totals.update(stats);print(stats,flush=True)
  # Commit per source; preserve unchanged catalog rows.
  from video_asset_gate import apply_gate
  apply_gate(catalog,LIB,source['id'])
  from importlib import import_module
  import_module('video-intelligence-organize').save_catalog(catalog)
 write(ROOT/'out/video-intelligence/previews/batch-001-refinement-summary.json',dict(totals));print('TOTAL',dict(totals),flush=True)
if __name__=='__main__':main()
