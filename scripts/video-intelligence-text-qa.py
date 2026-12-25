#!/usr/bin/env python3
"""Extract editable typography observations, candidate glyph alpha, and timing evidence."""
import json,os
from pathlib import Path
import numpy as np
from PIL import Image
from video_asset_quality import glyph_candidate,fit_2k
ROOT=Path(__file__).resolve().parents[1];LIB=ROOT/'out/video-intelligence/asset-library'
def write(p,x):t=p.with_suffix('.tmp');t.write_text(json.dumps(x,indent=2,ensure_ascii=False)+'\n');t.replace(p)
def refine_text(catalog,source_id=None):
 stats={'measured_text_motion_records':0,'contrast_glyph_candidates':0,'glyph_deferred':0}
 for r in catalog['records']:
  if (source_id is not None and r['source_id']!=source_id) or r['category']!='05_subtitle_styles' or 'refinement_v2' not in r:continue
  q=r['refinement_v2'];d=LIB/r['category']/r['id'];dest=d/'refined-v2';path=dest/'reference.png'
  if q.get('status') in ('no-stable-text-match','transition-evidence-only') or not path.exists():continue
  crop=np.array(Image.open(path).convert('RGB'));im,detail=glyph_candidate(crop);q['glyph_analysis']=detail
  if im:
   for label,image,kind in [('glyph-alpha-candidate.png',im,'contrast-glyph-alpha-candidate'),('glyph-alpha-candidate-2k.png',fit_2k(im),'contrast-glyph-QHD-Lanczos')]:
    p=dest/label;image.save(p);r['artifacts']=[a for a in r['artifacts'] if a['kind']!=kind];r['artifacts'].append({'kind':kind,'path':os.path.relpath(p,LIB),'dimensions':list(image.size),'alpha':True,'refinement_v2':True,'qa':'unverified contrast candidate'})
   stats['contrast_glyph_candidates']+=1
  else:stats['glyph_deferred']+=1
  motion=json.loads((d/'motion.json').read_text());obs=motion.get('observations',[]);series=[]
  for o in obs:
   if o['confidence']<.7:continue
   x,y,x1,y1=o['bbox_normalized'];series.append({'frame':o['frame'],'time':o['time'],'center_norm':[(x+x1)/2,(y+y1)/2],'size_norm':[x1-x,y1-y],'confidence':o['confidence']})
  segments=[]
  for row in series:
   if not segments:segments.append([row]);continue
   prev=segments[-1][-1]
   if row['time']-prev['time']>.30 or np.linalg.norm(np.array(row['center_norm'])-prev['center_norm'])>.20:segments.append([row])
   else:segments[-1].append(row)
  tracks=[]
  for seg in segments:
   if len(seg)<2:continue
   first=seg[0];data=[{**row,'relative_scale_x':round(row['size_norm'][0]/max(first['size_norm'][0],.00001),4),'relative_scale_y':round(row['size_norm'][1]/max(first['size_norm'][1],.00001),4)} for row in seg]
   tracks.append({'start_time':seg[0]['time'],'end_time':seg[-1]['time'],'samples':data,'identity':'same recognized text, nearby positions, not verified','rotation_xyz':'unknown','depth':'unknown','easing':'unknown','opacity':'unknown'})
  if tracks:
   p=dest/'text-motion-measured.json';write(p,{'observed_text':r['reported_text'],'tracks':tracks,'method':'consecutive OCR box association; actual screen-space position/size only','timing':'observed visibility; entry and exit may occur between samples','font':'unknown'});r['artifacts']=[a for a in r['artifacts'] if a['kind']!='measured-text-screen-motion'];r['artifacts'].append({'kind':'measured-text-screen-motion','path':os.path.relpath(p,LIB),'refinement_v2':True});stats['measured_text_motion_records']+=1
  r.pop('edge_quality_v4',None);r['production_eligible']=False;r['approved_asset_artifacts']=[];write(dest/'quality.json',q);write(d/'asset.json',r)
 return stats
if __name__=='__main__':
 c=json.loads((LIB/'catalog.json').read_text());stats=refine_text(c);from video_asset_gate import apply_gate;apply_gate(c,LIB);from importlib import import_module;import_module('video-intelligence-organize').save_catalog(c);write(ROOT/'out/video-intelligence/previews/refinement-text-qa.json',stats);print(stats)
