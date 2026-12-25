"""Bounded, resumable ROI extraction from visually identified semantic observations."""
import collections
import hashlib
import json
import os
from importlib import import_module
from pathlib import Path
import numpy as np
import cv2
from PIL import Image
from video_asset_usage import LIB,read,write
from video_asset_quality import fit_2k
from video_asset_gate import technical,apply_gate

Q=LIB/'90_review_queue'/'semantic-review'
def sheet_box(index, size, box):
    thumb=Image.new('L',size);thumb.thumbnail((190,250))
    cell=(index-1)%20
    left=(cell%5)*200+(200-thumb.width)//2;top=cell//5*280
    x,y,x1,y1=box
    result=(max(0,int((x-left)*size[0]/thumb.width)),max(0,int((y-top)*size[1]/thumb.height)),
            min(size[0],int(np.ceil((x1-left)*size[0]/thumb.width))),min(size[1],int(np.ceil((y1-top)*size[1]/thumb.height))))
    if min(result[2]-result[0],result[3]-result[1])<12:raise ValueError('ROI too small or outside observed frame')
    return result

def color_mask(rgb):
    # Color distance to the actually observed ROI border. No inpainting.
    edge=np.concatenate([rgb[0],rgb[-1],rgb[:,0],rgb[:,-1]]).astype(np.float32)
    bg=np.median(edge,axis=0);distance=np.linalg.norm(rgb.astype(np.float32)-bg,axis=2)
    support=np.mean(np.linalg.norm(edge-bg,axis=1)<35)
    if support<.60:raise ValueError('background not sufficiently uniform')
    return np.round(np.clip((distance-25)/40,0,1)*255).astype(np.uint8)

def dominant_alpha(alpha):
    # Retain the largest connected strong foreground and only nearby soft alpha.
    # Do not erase a foreground component that intersects the actual crop edge.
    a=np.asarray(alpha,dtype=np.uint8)
    count,labels,stats,_=cv2.connectedComponentsWithStats((a>=96).astype(np.uint8),8)
    if count<2:raise ValueError('no strong connected foreground')
    index=1+int(np.argmax(stats[1:,cv2.CC_STAT_AREA]))
    region=(labels==index).astype(np.uint8)
    near=cv2.dilate(region,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))
    return np.where(near,a,0).astype(np.uint8)

def clean_alpha(alpha):
    alpha=np.asarray(alpha,dtype=np.uint8).copy()
    # Do not force a transparent border: if the candidate touches an edge, reject.
    alpha[alpha<18]=0;alpha[alpha>237]=255
    if np.any(alpha[0]) or np.any(alpha[-1]) or np.any(alpha[:,0]) or np.any(alpha[:,-1]):
        raise ValueError('mask touches ROI edge; potential clipping')
    if np.count_nonzero(alpha==255)<20:raise ValueError('insufficient opaque foreground')
    coverage=np.count_nonzero(alpha)/alpha.size
    if not .015<coverage<.9:raise ValueError('degenerate mask coverage')
    return alpha

def isolate(lib=LIB,rework=False,batch2=False):
    catalog=read(lib/'catalog.json');recs={r['id']:r for r in catalog['records']}
    idx={r['index']:r for r in read(Q/'index.json')}
    obs={}
    for cat in ('01_characters','02_objects','03_motion_graphics'):
        for r in read(lib/cat/'SEMANTIC-OBSERVATIONS.json')['records']:
            obs[(r['scene_reference_id'],cat,r['reference_name'])]=r
    worker=import_module('video-intelligence-components')
    sess=worker.load_session(2)
    progress=Q/'isolation-progress.json'
    existing=read(progress) if progress.exists() else {'records':{}}
    rows=existing['records'];new_ids=set()
    for line in (Q/'isolation-rois.tsv').read_text().splitlines():
        if not line.strip() or line.startswith('#'):continue
        num,cat,name,box,engine,note=line.split('|'); num=int(num); i=idx[num]
        if batch2 and num not in {4,8,71,80,83,94,96,117,124,147}:continue
        ob=obs[(i['id'],cat,name)];id=ob['id']+'-isolated-candidate'
        if rework:
            if num not in {73,92,95,98,99,100,111}:continue
            id+='-rework'
        if id in recs:continue
        sig=hashlib.sha256(('v2-actual-roi-retry|'+line).encode()).hexdigest()
        if rows.get(id,{}).get('signature')==sig and rows[id].get('status')=='blocked':continue
        d=lib/cat/id;d.mkdir(exist_ok=True)
        state={'signature':sig,'observation_id':ob['id'],'reference_name':name,'source_id':ob['source_id'],'scene':ob['scene'],'source_frame_path':i['frame_path'],'method':engine,'note':note}
        try:
            with Image.open(lib/i['frame_path']) as source:
                source=source.convert('RGB')
                b=sheet_box(num,source.size,tuple(map(int,box.split(','))))
                # Try the annotated crop, then an expanded actual-source ROI.
                err=None
                for pad in (0,max(6,round(min(b[2]-b[0],b[3]-b[1])*.15))):
                    bb=(max(0,b[0]-pad),max(0,b[1]-pad),min(source.width,b[2]+pad),min(source.height,b[3]+pad))
                    crop=source.crop(bb);rgb=np.array(crop)
                    try:
                        if engine=='convex-eye':
                            white=((rgb.min(axis=2)>185)&((rgb.max(axis=2)-rgb.min(axis=2))<65)).astype(np.uint8)
                            pts=cv2.findNonZero(white)
                            if pts is None or len(pts)<20:raise ValueError('outer eye edge unavailable')
                            hull=cv2.convexHull(pts);raw=np.zeros(white.shape,np.uint8)
                            cv2.fillConvexPoly(raw,hull,255,lineType=cv2.LINE_AA)
                        else:raw=color_mask(rgb) if engine=='color' else np.array(worker.matte(sess,crop))
                        alpha=clean_alpha(dominant_alpha(raw))
                        b=bb;err=None;break
                    except ValueError as e:err=e
                if err is not None:raise err
                pixels=rgb.copy();pixels[alpha==0]=0
                rgba=Image.fromarray(np.dstack([pixels,alpha]))
                check=technical(rgba,crop)
                if not check['passed']:raise ValueError('; '.join(check['errors']))
                for filename,image in [('source-roi.png',crop),('candidate-alpha.png',rgba),('candidate-alpha-2k.png',fit_2k(rgba))]:image.save(d/filename)
            parent=recs[i['id']]
            r={k:parent[k] for k in ('source_id','source_sha256','source_name','scene','start_frame','end_frame','start_time','end_time','reference_frame','source_time','source_frame_path')}
            r.update(id=id,category=cat,reference_name=('upper shuttle member' if num==147 else name)+' — visible candidate',rights='private-reference-only',qa='review-needed',production_eligible=False,approved_asset_artifacts=[],semantic_observation_id=ob['id'],
                     separation='source-visible matte proposal; no hidden parts reconstructed',description=note,
                     refinement_v2={'version':2,'status':'review-needed','source_frame':parent['reference_frame'],'source_frame_path':i['frame_path'],'source_time':i['source_time'],'bbox_pixels':list(b),'selection_method':'human-inspected sheet ROI; source saliency or measured border color','limitations':note},
                     preferred_reference_artifacts=[os.path.relpath(d/'source-roi.png',lib)],artifacts=[])
            for f,k in [('source-roi.png','source-reference-crop'),('candidate-alpha.png','split-visible-component-alpha'),('candidate-alpha-2k.png','semantic-candidate-QHD-Lanczos')]:
                with Image.open(d/f) as im:r['artifacts'].append({'kind':k,'path':os.path.relpath(d/f,lib),'dimensions':list(im.size),'alpha':im.mode=='RGBA','production_eligible':False,'qa':'review-needed'})
            write(d/'asset.json',r);catalog['records'].append(r);new_ids.add(id)
            state.update(status='seed-ready',bbox_pixels=list(b),technical=check)
        except (ValueError,OSError,cv2.error) as e:
            state.update(status='blocked',reason=str(e))
        rows[id]=state;write(progress,existing);print(num,name,state['status'],flush=True)
    if new_ids:
        apply_gate(catalog,lib,record_ids=new_ids,page_group='semantic-isolation-batch2' if batch2 else ('semantic-isolation-v3' if rework else 'semantic-isolation-v2'))
        for r in catalog['records']:
            if r['id'] in new_ids:rows[r['id']]['status']=r['edge_quality_v4']['status']
        write(progress,existing)
        catalog['semantic_isolation']={**catalog.get('semantic_isolation',{}),'attempted':len(rows),'counts':dict(collections.Counter(x['status'] for x in rows.values())),'queue':os.path.relpath(progress,lib),'scope':'visually selected source ROIs; not production approved or exhaustive'}
        import_module('video-intelligence-organize').save_catalog(catalog)
    print(dict(collections.Counter(x['status'] for x in rows.values())),flush=True)
if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser();parser.add_argument('--rework',action='store_true');parser.add_argument('--batch2',action='store_true');args=parser.parse_args();isolate(rework=args.rework,batch2=args.batch2)
