"""Transition-safe reference selection and conservative private asset refinement."""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

def frame_quality(job, scene, mapping):
    """Score every frame from the SAME scene; never substitute across cuts."""
    start,end=scene['start_frame'],scene['end_frame']
    n=end-start+1
    rows=[]; gray=[]
    for i in range(start,end+1):
        im=cv2.imread(str(job/'frames'/f'frame-{i:08d}.png'))
        if im is None: raise ValueError(f'missing frame {i}')
        g=cv2.cvtColor(cv2.resize(im,(160,270)),cv2.COLOR_BGR2GRAY)
        gray.append(g)
        rows.append(dict(frame=i,sharpness=float(cv2.Laplacian(g,cv2.CV_64F).var()),contrast=float(g.std()),clipped=float(((g<=3)|(g>=252)).mean())))
    sharp=max(1,float(np.percentile([r['sharpness'] for r in rows],90)))
    guard=min(5,max(1,n//5))
    for k,r in enumerate(rows):
        changes=[float(cv2.absdiff(gray[k],gray[j]).mean()) for j in (k-1,k+1) if 0<=j<n]
        r['neighbor_change']=max(changes,default=255)
        r['boundary_distance']=min(k,n-1-k)
        r['score']=round(min(r['sharpness']/sharp,1.4)+min(r['contrast']/45,1)*.25-r['neighbor_change']/55-r['clipped']*.35,5)
        r['eligible']=n>=6 and guard<=k<n-guard and r['contrast']>=8 and r['sharpness']>=sharp*.25 and r['neighbor_change']<38
    eligible=sorted((r for r in rows if r['eligible']),key=lambda r:r['score'],reverse=True)
    return {'scene':scene['id'],'original_midpoint':(start+end)//2,'transition_only':n<6,'guard_frames':guard,'selected':eligible[0]['frame'] if eligible else None,'ranked_frames':[r['frame'] for r in eligible],'frames':rows}

def fit_2k(im):
    """1440x2560 QHD vertical bounds (swapped for landscape); retain aspect/alpha."""
    w,h=(1440,2560) if im.height>=im.width else (2560,1440)
    k=min(w/im.width,h/im.height)
    return im.resize((max(1,round(im.width*k)),max(1,round(im.height*k))),Image.Resampling.LANCZOS)

def isolate_roi(rgb, rect, saliency=None, exclude=None):
    """Box-constrained GrabCut candidate. Uncertain or truncated masks stay review-only."""
    x,y,x1,y1=rect
    if x1-x<12 or y1-y<12:return None,{'reason':'small ROI'}
    crop=rgb[y:y1,x:x1].copy()
    h,w=crop.shape[:2]
    mask=np.full((h,w),cv2.GC_PR_BGD,np.uint8)
    pad=max(1,min(h,w)//20)
    mask[pad:-pad,pad:-pad]=cv2.GC_PR_FGD
    if saliency is not None:
        s=saliency[y:y1,x:x1]
        mask[s<24]=cv2.GC_PR_BGD
        mask[s>190]=cv2.GC_PR_FGD
        # Hard seeds only in original high-saliency interiors, not all foreground pixels.
        core=cv2.erode((s>240).astype(np.uint8),np.ones((5,5),np.uint8))>0
        mask[core]=cv2.GC_FGD
    mask[:pad,:]=mask[-pad:,:]=mask[:,:pad]=mask[:,-pad:]=cv2.GC_BGD
    if exclude is not None:mask[exclude[y:y1,x:x1]>0]=cv2.GC_BGD
    try:cv2.grabCut(crop,mask,None,np.zeros((1,65),np.float64),np.zeros((1,65),np.float64),3,cv2.GC_INIT_WITH_MASK)
    except cv2.error as e:return None,{'reason':'grabcut failed'}
    alpha=np.where((mask==cv2.GC_FGD)|(mask==cv2.GC_PR_FGD),255,0).astype(np.uint8)
    coverage=float((alpha>0).mean())
    inner=alpha[pad:h-pad,pad:w-pad]
    edge_contact=float(np.concatenate([inner[0],inner[-1],inner[:,0],inner[:,-1]]).mean()/255) if inner.size else 1
    qa={'coverage':round(coverage,4),'roi_edge_contact':round(edge_contact,4),'method':'box-constrained GrabCut candidate','semantic_identity_verified':False}
    if not .015<coverage<.85 or edge_contact>.30:return None,{**qa,'reason':'degenerate or potentially clipped mask'}
    return Image.fromarray(np.dstack([crop,alpha]),'RGBA'),qa

def recover_background(rgb, mask, neighbors):
    """Only copy previously visible pixels when same-coordinate observations agree.
    No cross-shot fusion; unobserved holes remain transparent."""
    hidden=mask>20
    base=rgb.copy(); out_mask=np.where(hidden,0,255).astype(np.uint8)
    if not neighbors:return Image.fromarray(np.dstack([base,out_mask])),0
    # Registered static backgrounds only: reject neighbors whose jointly visible
    # pixels differ substantially; agreement among at least two neighbors required.
    accepted=[]
    for im,m in neighbors:
        common=(~hidden)&(m<=20)
        if common.mean()<.15:continue
        if np.median(np.abs(im.astype(np.int16)-rgb.astype(np.int16))[common])>10:continue
        accepted.append((im,m))
    recovered=np.zeros(hidden.shape,bool)
    for k,(im,m) in enumerate(accepted):
        for other,om in accepted[k+1:]:
            same=(np.max(np.abs(im.astype(np.int16)-other.astype(np.int16)),axis=2)<=12)
            valid=hidden&~recovered&(m<=20)&(om<=20)&same
            base[valid]=im[valid];out_mask[valid]=255;recovered|=valid
    return Image.fromarray(np.dstack([base,out_mask]),'RGBA'),int(recovered.sum())

def glyph_candidate(rgb):
    """Contrast-based glyph hypothesis for flat, uniform-background OCR crops."""
    h,w=rgb.shape[:2]
    if min(h,w)<8:return None,{'reason':'small text crop'}
    # Background estimate from border pixels; refuse textured/nonuniform crops.
    edge=np.concatenate([rgb[0],rgb[-1],rgb[:,0],rgb[:,-1]]).astype(np.float32)
    bg=np.median(edge,axis=0)
    edge_delta=np.linalg.norm(edge-bg,axis=1)
    support=float((edge_delta<28).mean())
    if support<.55:return None,{'reason':'nonuniform border','background_support':support}
    delta=np.linalg.norm(rgb.astype(np.float32)-bg,axis=2)
    strong=(delta>55).astype(np.uint8);n,labels,stats,_=cv2.connectedComponentsWithStats(strong,8)
    # Reject large flat blocks and tiny compression speckles. A glyph hypothesis
    # must have contrast and nontrivial spatial extent.
    alpha=np.zeros((h,w),np.uint8)
    for i in range(1,n):
        x,y,cw,ch,area=stats[i]
        if area>=3 and ch>=max(2,h*.12) and area<h*w*.60:
            alpha[labels==i]=255
    coverage=float((alpha>0).mean())
    if not .035<coverage<.65:return None,{'reason':'degenerate glyph area','coverage':coverage}
    alpha=cv2.GaussianBlur(alpha,(3,3),.45)
    colors=np.median(rgb[alpha>150],axis=0).astype(int).tolist()
    return Image.fromarray(np.dstack([rgb,alpha])),{'method':'contrast-based glyph alpha candidate','background_support':round(support,3),'coverage':round(coverage,3),'sample_foreground_rgb':colors,'sample_background_rgb':bg.astype(int).tolist(),'font':'unknown'}
