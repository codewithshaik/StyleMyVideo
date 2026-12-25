"""Source-bound dense manual contour retry. Coordinates are actual native source ROI pixels."""
import json,os,copy
from importlib import import_module
import cv2
import numpy as np
from scipy.interpolate import PchipInterpolator
from PIL import Image
from video_asset_usage import LIB,read,write
from video_asset_quality import fit_2k
from video_asset_gate import technical,apply_gate

def traced_alpha(size, points):
    p=np.array(points,float);p=np.vstack([p,p[0]])
    t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    f=PchipInterpolator(t,p,axis=0);scale=4
    poly=np.round(f(np.linspace(0,t[-1],max(300,int(t[-1]*3)),endpoint=False))*scale).astype(np.int32)
    w,h=size;mask=np.zeros((h*scale,w*scale),np.uint8);cv2.fillPoly(mask,[poly],255)
    return cv2.resize(mask,size,interpolation=cv2.INTER_AREA)

def main():
    c=read(LIB/'catalog.json');r=next(x for x in c['records'] if x.get('semantic_observation_id') and x['reference_name']=='takeaway cup — visible candidate' and x['id'].endswith('isolated-candidate'))
    new=copy.deepcopy(r);new['id']+='-trace';new['reference_name']='takeaway cup — traced visible candidate'
    if any(x['id']==new['id'] for x in c['records']):return
    # Inspected actual 196x301 source ROI at 3x magnification; no generated RGB.
    points=[(24,57),(26,54),(31,52),(35,49),(37,41),(39,34),(43,30),(50,27),(62,24),(76,22),(92,20),(109,19),(126,20),(140,22),(145,25),(148,30),(151,39),(156,41),(159,44),(160,48),(155,50),(154,54),(153,59),(153,90),(153,130),(153,160),(153,200),(154,240),(154,252),(153,256),(150,259),(144,261),(132,263),(118,265),(103,267),(89,268),(77,268),(73,266),(71,263),(69,255),(64,233),(60,211),(55,188),(51,166),(47,143),(43,120),(40,100),(36,81),(33,68),(30,61),(26,60)]
    d=LIB/new['category']/new['id'];d.mkdir(exist_ok=True);source=Image.open(LIB/r['category']/r['id']/'source-roi.png').convert('RGB')
    if source.size!=(196,301):raise RuntimeError('source ROI geometry changed; trace invalid')
    a=traced_alpha(source.size,points);rgb=np.array(source);rgb[a==0]=0;rgba=Image.fromarray(np.dstack((rgb,a)))
    check=technical(rgba,source)
    if not check['passed']:raise ValueError(check)
    for fn,im in [('source-roi.png',source),('traced-alpha.png',rgba),('traced-alpha-2k.png',fit_2k(rgba))]:im.save(d/fn)
    new['artifacts']=[];new.pop('edge_quality_v4',None);new.pop('native_screening',None);new.pop('semantic_screening',None)
    new['description']='Source-visible cup lid and body traced together; soft boundaries remain estimates.'
    new['refinement_v2']['selection_method']='native source-inspected dense curved contour; no hidden pixels synthesized'
    new['manual_trace']={'points_native_roi':points,'source_size':list(source.size),'previous_rejected_candidate':r['id'],'status':'approximate source-observed contour'}
    new['preferred_reference_artifacts']=[os.path.relpath(d/'source-roi.png',LIB)]
    for f,k in [('source-roi.png','source-reference-crop'),('traced-alpha.png','split-visible-component-alpha'),('traced-alpha-2k.png','semantic-candidate-QHD-Lanczos')]:
        with Image.open(d/f) as im:new['artifacts'].append({'kind':k,'path':os.path.relpath(d/f,LIB),'dimensions':list(im.size),'alpha':im.mode=='RGBA','production_eligible':False,'qa':'review-needed'})
    write(d/'asset.json',new);c['records'].append(new)
    apply_gate(c,LIB,record_ids={new['id']},page_group='semantic-isolation-cup-trace')
    p=LIB/'90_review_queue/semantic-review/isolation-progress.json';progress=read(p);progress['records'][new['id']]={'observation_id':new['semantic_observation_id'],'reference_name':new['reference_name'],'source_id':new['source_id'],'scene':new['scene'],'method':'source-inspected curved contour','status':new['edge_quality_v4']['status'],'note':new['description']};write(p,progress)
    import collections
    c['semantic_isolation'].update(attempted=len(progress['records']),counts=dict(collections.Counter(x['status'] for x in progress['records'].values())))
    import_module('video-intelligence-organize').save_catalog(c);print(new['edge_quality_v4']['status'])
if __name__=='__main__':main()
