"""Mandatory edge QA for private video assets. An automatic pass is never visual approval."""
import collections, hashlib, json, os
from pathlib import Path
import cv2
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from video_asset_quality import fit_2k

VERSION=4
ISOLATED={'01_characters','02_objects','03_motion_graphics','05_subtitle_styles'}
SEED_KINDS=('roi-alpha-candidate','contrast-glyph-alpha-candidate','split-visible-component-alpha')
def atomic(p,obj):
 p.parent.mkdir(parents=True,exist_ok=True);tmp=p.with_suffix(p.suffix+'.tmp')
 tmp.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n');tmp.replace(p)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def technical(im,source=None,margin=True):
 a=np.asarray(im);errors=[]
 if im.mode!='RGBA':return {'passed':False,'errors':['not RGBA']}
 alpha=a[:,:,3];opaque=int((alpha==255).sum());clear=int((alpha==0).sum())
 if not opaque or not clear:errors.append('no opaque foreground or no transparent background')
 if margin and any(x.any() for x in (alpha[0],alpha[-1],alpha[:,0],alpha[:,-1])):errors.append('alpha contacts crop border; possible truncation')
 if source is not None:
  src=np.asarray(source.convert('RGB'))
  if src.shape!=a[:,:,:3].shape or not np.array_equal(a[:,:,:3][alpha>0],src[alpha>0]):errors.append('source RGB mismatch')
 return {'passed':not errors,'errors':errors,'opaque_pixels':opaque,'transparent_pixels':clear,'partial_alpha_pixels':int(((alpha>0)&(alpha<255)).sum())}
def refine_seed(rgb,alpha,method):
 """Constrain retry to a narrow trimap around known component, never invent occluded content."""
 a=np.asarray(alpha,dtype=np.uint8);rgb=np.asarray(rgb,dtype=np.uint8)
 if rgb.shape[:2]!=a.shape or min(a.shape)<8:raise ValueError('invalid seed geometry')
 if any(x.any() for x in (a[0],a[-1],a[:,0],a[:,-1])):raise ValueError('seed intersects ROI border; inspect a larger frame/ROI')
 binary=(a>=128).astype(np.uint8)
 if not binary.any() or binary.all():raise ValueError('empty or fully opaque seed')
 # Fine glyphs/graphics must retain their real holes and thin strokes. Do not
 # run broad morphology on these; keep the contrast-based candidate for review.
 if method!='roi-alpha-candidate':return a.copy(),'source contrast matte retained; thin-stroke safe'
 k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3))
 core=cv2.erode(binary,k,iterations=1);outer=cv2.dilate(binary,k,iterations=2)
 if not core.any():return a.copy(),'thin candidate retained'
 labels=np.where(outer,cv2.GC_PR_BGD,cv2.GC_BGD).astype(np.uint8);labels[binary>0]=cv2.GC_PR_FGD;labels[core>0]=cv2.GC_FGD
 try:
  cv2.grabCut(rgb.copy(),labels,None,np.zeros((1,65),np.float64),np.zeros((1,65),np.float64),3,cv2.GC_INIT_WITH_MASK)
 except cv2.error:return a.copy(),'trimap refinement unavailable; original candidate retained'
 revised=((labels==cv2.GC_FGD)|(labels==cv2.GC_PR_FGD)).astype(np.uint8)
 union=(binary|revised).sum();iou=float((binary&revised).sum()/max(1,union))
 if iou<.80 or not revised.any():return a.copy(),'retry rejected: excessive silhouette change'
 # Narrow subpixel alpha edge. Preserve foreground cores and cavity interiors.
 f=cv2.GaussianBlur(revised.astype(np.float32),(3,3),.45);soft=np.round(f*255).astype(np.uint8)
 if any(x.any() for x in (soft[0],soft[-1],soft[:,0],soft[:,-1])):return a.copy(),'retry rejected: edge reaches crop boundary'
 return soft,'bounded source-image trimap GrabCut with narrow antialias'
def open_copy(p):
 with Image.open(p) as im:im.load();return im.copy()
def selected_source(lib,r,edge=False):
 q=r.get('edge_v3' if edge else 'refinement_v2',{})
 frame=q.get('source_frame_path')
 if not frame:raise ValueError('source frame provenance unavailable')
 src=open_copy(lib/frame).convert('RGB')
 if edge:src=src.crop(q['source_bbox']).crop(q['local_crop_bbox'])
 else:src=src.crop(q['bbox_pixels'])
 return src

def expanded_retry(lib,r,im,kind):
 """Retry a tight ROI with actual neighboring source pixels, not fake transparent padding."""
 q=r.get('refinement_v2',{});box=tuple(q['bbox_pixels']);full=open_copy(lib/q['source_frame_path']).convert('RGB')
 x0,y0,x1,y1=box;pad=max(4,min(12,round(min(im.size)*.10)))
 b=(max(0,x0-pad),max(0,y0-pad),min(full.width,x1+pad),min(full.height,y1+pad))
 if min(x0-b[0],y0-b[1],b[2]-x1,b[3]-y1)<2:raise ValueError('tight crop touches source frame boundary; visible completeness unresolved')
 source=full.crop(b);rgb=np.asarray(source);a=np.zeros(rgb.shape[:2],np.uint8);dx=x0-b[0];dy=y0-b[1];a[dy:dy+im.height,dx:dx+im.width]=np.asarray(im)[:,:,3]
 binary=(a>=128).astype(np.uint8)
 if not binary.any():raise ValueError('no stable foreground seed for expansion')
 # Color/edge-constrained growth only into real surrounding pixels; disconnected
 # adjacent text/graphics are excluded. This is a retry, not verified identity.
 core=cv2.erode(binary,np.ones((3,3),np.uint8))
 if not core.any():core=binary
 outer=cv2.dilate(binary,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))
 if kind=='roi-alpha-candidate':
  labels=np.where(outer,cv2.GC_PR_BGD,cv2.GC_BGD).astype(np.uint8);labels[binary>0]=cv2.GC_PR_FGD;labels[core>0]=cv2.GC_FGD
  cv2.grabCut(rgb.copy(),labels,None,np.zeros((1,65),np.float64),np.zeros((1,65),np.float64),3,cv2.GC_INIT_WITH_MASK)
  candidate=((labels==cv2.GC_FGD)|(labels==cv2.GC_PR_FGD)).astype(np.uint8)
  alpha=np.round(cv2.GaussianBlur(candidate.astype(np.float32),(3,3),.45)*255).astype(np.uint8)
 else:
  # Preserve glyph topology and subpixel alpha; grow only connected pixels of
  # compatible source color beyond the original ROI.
  color=np.median(rgb[binary>0].astype(np.float32),axis=0)
  dist=np.linalg.norm(rgb.astype(np.float32)-color,axis=2)
  allowed=(dist<52)&(outer>0);outside=np.ones(a.shape,bool);outside[dy:dy+im.height,dx:dx+im.width]=False
  grown=binary.astype(bool)
  for _ in range(3):grown|=(cv2.dilate(grown.astype(np.uint8),np.ones((3,3),np.uint8))>0)&allowed&outside
  alpha=a.copy();alpha[grown&outside]=np.clip((1-dist[grown&outside]/60)*255,0,255).astype(np.uint8)
 if not alpha.any() or any(v.any() for v in (alpha[0],alpha[-1],alpha[:,0],alpha[:,-1])):raise ValueError('expanded retry still reaches crop boundary')
 pixels=rgb.copy();pixels[alpha==0]=0
 return source,Image.fromarray(np.dstack((pixels,alpha))),b

def build_candidate(lib,r,d):
 edge=next((a for a in r['artifacts'] if a['kind']=='edge-v3-visible-alpha'),None)
 if edge:
  source=selected_source(lib,r,True);im=open_copy(lib/edge['path']);return source,im,edge,'source-inspected v3 mask preserved',{'source_bbox':r['edge_v3']['source_bbox'],'local_crop_bbox':r['edge_v3']['local_crop_bbox']}
 seed=next((a for k in SEED_KINDS for a in r['artifacts'] if a['kind']==k),None)
 if not seed:raise ValueError('no independent source-resolution alpha candidate')
 if 'reject' in str(seed.get('qa','')).lower() or 'superseded' in str(seed.get('qa','')).lower():raise ValueError('prior mask rejected or superseded; new semantic segmentation needed')
 source=selected_source(lib,r);im=open_copy(lib/seed['path']);check=technical(im,source,margin=True)
 if not check['passed']:
  if check['errors']==['alpha contacts crop border; possible truncation']:
   source,rgba,b=expanded_retry(lib,r,im,seed['kind'])
   return source,rgba,seed,'expanded source ROI retry; possible clipping still requires visual inspection',{'source_bbox':list(b)}
  raise ValueError('; '.join(check['errors']))
 a,method=refine_seed(np.asarray(source),np.asarray(im)[:,:,3],seed['kind'])
 # Keep exact RGB wherever partly or fully visible; zero transparent RGB.
 rgb=np.asarray(source).copy();rgb[a==0]=0
 rgba=Image.fromarray(np.dstack((rgb,a)));return source,rgba,seed,method,{'source_bbox':r['refinement_v2']['bbox_pixels']}
def sheet_page(items,path):
 w=1200;h=100+len(items)*182;im=Image.new('RGB',(w,h),'#1b2028');draw=ImageDraw.Draw(im)
 try:font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',18);small=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',14)
 except OSError:font=small=ImageFont.load_default()
 draw.text((12,10),'Visual QA queue — source | light matte | dark matte',font=font,fill='white')
 draw.text((12,40),'Candidate inspection only. No automatic semantic approval.',font=small,fill='#d0d4dc')
 for i,(name,status,source,rgba) in enumerate(items):
  y=75+i*182;draw.text((10,y),f'{name}  —  {status}',font=small,fill='white')
  for j,(pic,bg) in enumerate([(source,None),(rgba,'#f1f1f1'),(rgba,'#21242a')]):
   if pic is None:continue
   p=pic.copy();p.thumbnail((385,150),Image.Resampling.LANCZOS)
   if bg:
    plate=Image.new('RGBA',(390,155),bg);plate.alpha_composite(p.convert('RGBA'),((390-p.width)//2,(155-p.height)//2));p=plate.convert('RGB')
   im.paste(p,(j*400+(400-p.width)//2,y+22))
 im.save(path)
def apply_gate(catalog,lib,source_id=None,record_ids=None,page_group=None):
 lib=Path(lib);counts=collections.Counter();queues=[];pages=[];selected=[r for r in catalog['records'] if (source_id is None or r['source_id']==source_id) and (record_ids is None or r['id'] in record_ids)]
 # Existing record-level approval is never inferred from a model confidence or file check.
 for r in selected:
  cat=r['category'];folder=lib/('90_review_queue' if cat=='review_queue' else cat)/r['id'];d=folder/'edge-quality-v4';d.mkdir(parents=True,exist_ok=True)
  r['artifacts']=[a for a in r['artifacts'] if not a.get('edge_quality_v4')]
  r['production_eligible']=False;r['approved_asset_artifacts']=[]
  for a in r['artifacts']:
   if a.get('alpha'):a['production_eligible']=False
  q={'policy_version':VERSION,'status':'reference-only','production_eligible':False,'visual_review_required':True,'rights_clearance_required':True,'checks':{},'reason':'non-isolated reference or timing evidence'}
  if cat in ISOLATED:
   src=None;rgba=None
   try:
    src,rgba,seed,method,provenance=build_candidate(lib,r,d);check=technical(rgba,src,margin=True)
    q.update(checks=check,method=method,source_coordinates=provenance,seed_kind=seed['kind'],seed_sha256=sha(lib/seed['path']))
    if not check['passed']:raise ValueError('; '.join(check['errors']))
    p=d/'visible-alpha.png';rgba.save(p,compress_level=1);p2=d/'visible-alpha-2k.png';fit_2k(rgba).save(p2,compress_level=1)
    with Image.open(p2) as qhd:
     if qhd.mode!='RGBA' or max(qhd.size)>2560 or min(qhd.size)>1440:raise ValueError('invalid QHD alpha export')
     q['QHD_dimensions']=list(qhd.size)
    for pth,kind in [(p,'edge-quality-v4-visible-candidate'),(p2,'edge-quality-v4-QHD-candidate')]:
     with Image.open(pth) as im:dim=list(im.size)
     r['artifacts'].append({'kind':kind,'path':os.path.relpath(pth,lib),'dimensions':dim,'alpha':True,'edge_quality_v4':True,'production_eligible':False,'qa':'visual-review-required'})
    q.update(status='awaiting-visual-review',reason='technical checks passed; inspect actual contour, identity, occlusion, thin strokes and spill',candidate_path=os.path.relpath(p,lib),candidate_sha256=sha(p))
   except (ValueError,KeyError,FileNotFoundError,OSError,cv2.error) as ex:
    q.update(status='blocked-retry-required',reason=str(ex))
   if src is None:
    try:src=selected_source(lib,r)
    except (KeyError,ValueError,OSError):pass
   if rgba is None:
    a=next((a for a in r['artifacts'] if a['kind'] in SEED_KINDS or a['kind']=='edge-v3-visible-alpha'),None)
    if a:
     try:rgba=open_copy(lib/a['path'])
     except OSError:pass
   pages.append((r['reference_name'],q['status'],src,rgba))
  elif cat=='06_backgrounds':q.update(status='reference-only',reason='background plate is not an isolated object; hidden or synthesized regions require separate background QA')
  counts[q['status']]+=1;r['edge_quality_v4']=q
  atomic(d/'quality.json',q);atomic(folder/'asset.json',r)
  queues.append({'id':r['id'],'reference_name':r['reference_name'],'category':cat,'source_id':r['source_id'],'status':q['status'],'reason':q['reason'],'quality_path':os.path.relpath(d/'quality.json',lib),'candidate_path':q.get('candidate_path')})
 # Rebuild global index from current metadata, preserving prior sources.
 allq=[{'id':r['id'],'reference_name':r['reference_name'],'category':r['category'],'source_id':r['source_id'],'status':r.get('edge_quality_v4',{}).get('status','not-audited'),'reason':r.get('edge_quality_v4',{}).get('reason','gate pending'),'candidate_path':r.get('edge_quality_v4',{}).get('candidate_path')} for r in catalog['records']]
 overall=dict(collections.Counter(q['status'] for q in allq));qd=lib/'90_review_queue'/'edge-quality-v4';qd.mkdir(parents=True,exist_ok=True)
 page_dir=qd/(page_group or ('targeted-retry' if record_ids is not None else (source_id or 'all')));page_dir.mkdir(exist_ok=True)
 for page in page_dir.glob('page-*.png'):page.unlink()
 for j in range(0,len(pages),7):sheet_page(pages[j:j+7],page_dir/f'page-{j//7+1:03d}.png')
 atomic(qd/'queue.json',{'policy_version':VERSION,'counts':overall,'records':allq})
 catalog['edge_quality_v4']={'policy_version':VERSION,'counts':overall,'queue':os.path.relpath(qd/'queue.json',lib),'production_verified':0};catalog['verified_reusable_assets']=0
 return {'records':len(selected),'counts':dict(counts),'review_sheets':(len(pages)+6)//7,'production_verified':0}
if __name__=='__main__':
 import argparse
 p=argparse.ArgumentParser();p.add_argument('--source-id');args=p.parse_args();lib=Path(__file__).resolve().parents[1]/'out/video-intelligence/asset-library';c=json.loads((lib/'catalog.json').read_text());print(json.dumps(apply_gate(c,lib,args.source_id),indent=2));from importlib import import_module;import_module('video-intelligence-organize').save_catalog(c)
