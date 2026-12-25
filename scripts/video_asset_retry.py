"""Conservative same-shot OCR retry using existing ranked frames; no hallucinated pixels."""
import collections
import json
import os
from pathlib import Path
from importlib import import_module
import numpy as np
from PIL import Image
from video_asset_quality import glyph_candidate,fit_2k
from video_asset_gate import technical,apply_gate
from video_asset_usage import LIB,read,write

def run(c, lib=LIB):
    sources = {s['id']:s for s in c['sources']}
    quality = {}
    for sid in sources:
        p=lib/'00_sources'/sid/'frame-quality-v2.json'
        quality[sid] = {v['scene']:v for v in read(p)} if p.exists() else {}
    pending=[r for r in c['records'] if r.get('edge_quality_v4',{}).get('status')=='blocked-retry-required']
    attempted=[];success=set(); stats=collections.Counter()
    queue=lib/'90_review_queue'/'edge-quality-v4'/'same-shot-retry.json'
    for n,r in enumerate(pending,1):
        result={'id':r['id'],'category':r['category'],'previous_reason':r['edge_quality_v4']['reason'],'attempts':[]}
        if r['category']!='05_subtitle_styles':
            result['status']='requires independent object/graphic ROI and semantic segmentation'
            stats['semantic_roi_required']+=1;attempted.append(result);continue
        src=sources[r['source_id']]
        q=quality[r['source_id']].get(r['scene'],{})
        eligible=set(q.get('ranked_frames',[]))
        p=lib/r['category']/r['id']
        if not (p/'motion.json').is_file():
            result['status']='missing OCR motion observations';stats['no_eligible_sample']+=1;attempted.append(result);continue
        obs=read(p/'motion.json').get('observations',[])
        matches=[o for o in obs if o.get('confidence',0)>=.7 and o['frame'] in eligible]
        order={f:i for i,f in enumerate(q.get('ranked_frames',[]))}
        matches=sorted(matches,key=lambda o:(order[o['frame']],-o['confidence']))
        alternatives=[];seen=set()
        for o in matches:
            if o['frame'] in seen:continue
            alternatives.append(o);seen.add(o['frame'])
            if len(alternatives)>=6:break
        if not alternatives:
            result['status']='no eligible high-confidence matching OCR sample';stats['no_eligible_sample']+=1;attempted.append(result);continue
        for o in alternatives:
            path=lib/src['original_frame_folder']/f'frame-{o["frame"]:08d}.png'
            with Image.open(path) as image:
                image=image.convert('RGB'); w,h=image.size
                x,y,x1,y1=[round(v*(w if j%2==0 else h)) for j,v in enumerate(o['bbox_normalized'])]
                # Only expand into actually visible neighboring source pixels.
                pad=max(3,min(7,round((y1-y)*.12)))
                b=(x-pad,y-pad,x1+pad,y1+pad)
                if b[0]<0 or b[1]<0 or b[2]>w or b[3]>h:
                    result['attempts'].append({'frame':o['frame'],'result':'ROI touches source border'});continue
                crop=image.crop(b)
                im,details=glyph_candidate(np.array(crop))
                if im is None:
                    result['attempts'].append({'frame':o['frame'],'result':details.get('reason','no candidate')});continue
                check=technical(im,crop,margin=True)
                if not check['passed']:
                    result['attempts'].append({'frame':o['frame'],'result':'; '.join(check['errors'])});continue
                d=p/'same-shot-retry';d.mkdir(exist_ok=True)
                for name,img in [('reference.png',crop),('reference-2k.png',fit_2k(crop)),('glyph.png',im),('glyph-2k.png',fit_2k(im))]:img.save(d/name)
                r['artifacts']=[{**a,'kind':'superseded-retry-'+a['kind']} if a['kind']=='contrast-glyph-alpha-candidate' else a for a in r['artifacts']]
                for name,kind in [('reference.png','same-shot-retry-reference'),('reference-2k.png','same-shot-retry-reference-QHD'),('glyph.png','contrast-glyph-alpha-candidate'),('glyph-2k.png','contrast-glyph-QHD-Lanczos')]:
                    with Image.open(d/name) as a:
                        r['artifacts'].append({'kind':kind,'path':os.path.relpath(d/name,lib),'dimensions':list(a.size),'alpha':a.mode=='RGBA','production_eligible':False,'qa':'technical candidate; visual review required'})
                r['same_shot_retry']={'prior_refinement':r['refinement_v2'].copy(),'selected_frame':o['frame'],'details':details,'attempts':result['attempts']}
                r['refinement_v2'].update(source_frame=o['frame'],source_time=o['time'],source_frame_path=os.path.relpath(path,lib),bbox_pixels=list(b),selection_method='same recognized text on ranked eligible frame; conservative expanded ROI retry',ocr_confidence=o['confidence'],glyph_analysis=details)
                r['preferred_reference_artifacts']=[os.path.relpath(d/'reference-2k.png',lib)]
                result['attempts'].append({'frame':o['frame'],'result':'technical candidate passed before mandatory gate'})
                stats['new_seed']+=1;success.add(r['id']);break
        result['status']='new technical seed awaiting gate' if r['id'] in success else 'no safe alternate OCR alpha; keep blocked'
        if r['id'] not in success:stats['no_safe_alpha']+=1
        attempted.append(result)
        if n%50==0:
            write(queue,{'status':'in-progress','counts':dict(stats),'records':attempted});print(f'{n}/{len(pending)} retry records examined',flush=True)
    gate=apply_gate(c,lib,record_ids=success) if success else {}
    stats['new_gate_passes']=sum(r['id'] in success and r['edge_quality_v4']['status']=='awaiting-visual-review' for r in c['records'])
    write(queue,{'status':'complete','counts':dict(stats),'records':attempted,'gate':gate})
    c['same_shot_retry']={'counts':dict(stats),'queue':os.path.relpath(queue,lib),'scope':'bounded high-confidence OCR alternatives only; semantic ROI work remains manual'}
    return stats

if __name__=='__main__':
    organizer=import_module('video-intelligence-organize')
    c=read(LIB/'catalog.json');stats=run(c);organizer.save_catalog(c);print(dict(stats),flush=True)
