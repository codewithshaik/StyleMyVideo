#!/usr/bin/env python3
"""Source-resolved, smooth subpixel pilot mattes; never invent occluded pixels."""
import json, os
from pathlib import Path
import numpy as np
import cv2
from scipy.interpolate import PchipInterpolator
from PIL import Image, ImageDraw, ImageFont
from video_asset_quality import fit_2k
ROOT=Path(__file__).resolve().parents[1];LIB=ROOT/'out/video-intelligence/asset-library';PRE=ROOT/'out/video-intelligence/previews'
# Coordinates refer to a 3x inspection view of the specified unmodified source crops.
# Closed splines are sampled at subpixel precision, not straight coarse polygons.
CUP=[(88,295),(89,259),(98,224),(118,192),(149,167),(190,150),(229,144),(270,150),(311,164),(347,187),(374,218),(393,255),(403,298),(401,336),(393,369),(379,398),(397,409),(422,426),(438,448),(450,472),(446,493),(432,515),(412,529),(389,531),(362,525),(331,512),(306,493),(288,476),(277,456),(269,444),(235,442),(197,435),(164,423),(137,406),(115,382),(100,353),(91,324)]
# The opening of the handle reveals underlying desk/shadow. Preserve it as transparent.
CUP_HOLE=[(314,449),(336,454),(358,465),(381,479),(400,496),(402,507),(387,514),(366,509),(343,500),(325,486),(316,469)]
ROCKET=[(36,185),(62,161),(94,141),(119,131),(137,135),(148,146),(170,126),(199,110),(230,95),(258,85),(286,80),(316,80),(341,85),(345,91),(338,117),(328,145),(313,167),(290,193),(260,212),(234,229),(209,241),(212,254),(202,274),(181,289),(154,303),(118,321),(135,307),(155,288),(171,270),(178,250),(162,257),(140,262),(132,251),(119,230),(82,256),(76,249),(114,223),(97,197),(108,180),(120,165),(134,155),(117,156),(94,162),(70,173)]
# Traced from the enlarged original, with dense landmarks around small glove tips
# and earpieces. The bottom of the suit is naturally concealed behind the desk props.
TOP=[(54,781),(58,751),(72,728),(99,707),(126,680),(157,657),(165,632),(181,603),(204,576),(225,551),(253,532),(284,518),(320,508),(354,502),(361,478),(367,451),(382,428),(399,410),(383,402),(358,397),(347,386),(344,365),(344,329),(350,311),(365,298),(387,292),(401,269),(414,241),(438,211),(466,184),(499,160),(530,143),(566,128),(597,127),(633,136),(666,151),(699,174),(724,199),(739,228),(751,257),(759,284),(777,298),(791,309),(798,328),(797,363),(791,384),(777,397),(750,406),(757,421),(773,445),(782,477),(792,502),(822,510),(851,524),(880,545),(903,569),(927,599),(953,623),(979,646),(1005,670),(1027,697),(1046,727),(1060,751),(1075,781),(1085,812),(1091,846),(1091,873)]
# Composite silhouette keeps all visible character / peripheral device pixels.
COMPOSITE=TOP+[(1093,921),(1092,954),(1087,971),(1040,973),(350,973),(338,968),(338,944),(338,922),(315,918),(300,938),(270,945),(150,945),(134,936),(113,934),(92,928),(77,916),(62,895),(55,871),(55,845),(62,821)]
# Character-only visible pixels: follow fingertips and mouse opening rather than
# cutting a straight line through the gloves. No hidden lower suit is synthesized.
ASTRO=TOP+[(1090,893),(1078,905),(1065,902),(1050,895),(1046,880),(1037,893),(1022,903),(1002,904),(987,896),(978,880),(972,867),(970,891),(959,903),(939,907),(920,903),(907,891),(902,870),(897,851),(893,878),(882,894),(867,903),(845,906),(825,902),(812,891),(811,865),(806,851),(799,870),(787,890),(774,900),(750,901),(730,897),(710,888),(700,878),(704,857),(710,847),(679,850),(649,855),(600,857),(560,858),(524,866),(483,879),(445,887),(414,886),(392,891),(380,901),(363,906),(350,896),(344,877),(342,860),(331,845),(326,856),(314,868),(298,874),(278,874),(263,863),(252,844),(249,819),(242,802),(234,796),(226,802),(216,827),(205,850),(192,866),(174,879),(158,882),(143,873),(135,859),(128,872),(124,894),(128,918),(116,933),(102,930),(86,922),(73,909),(63,890),(55,869),(55,846),(62,823)]
# Keyboard coordinates in same large astronaut crop; fingers occlude its top keys.
KEYBOARD=[(338,945),(342,927),(355,918),(376,902),(400,890),(430,884),(462,884),(500,887),(545,886),(585,886),(626,884),(671,884),(701,887),(714,896),(739,903),(763,903),(786,895),(802,892),(813,901),(837,909),(862,907),(881,901),(893,894),(906,902),(929,911),(951,910),(972,904),(985,900),(1000,908),(1024,909),(1042,902),(1054,896),(1068,905),(1089,910),(1091,925),(1093,952),(1088,970),(1078,972),(350,972),(339,968)]
# Segmentation may have pixel uncertainty, especially the source's blurred matte.
SPECS={
'desk-coffee-cup':((190,324,384,551),CUP,[CUP_HOLE],'visible-object; includes handle, excludes handle opening and cast shadow'),
'rocket-icon':((11,316,144,446),ROCKET,[],'visible-graphic; retained border and fins'),
'astronaut-at-keyboard':((15,324,410,672),ASTRO,[],'visible-character only; lower suit occluded, gloves preserved'),
'keyboard-prop':((15,324,410,672),KEYBOARD,[],'visible keyboard only; upper keys occluded by gloves; not complete standalone keyboard'),
}
def closed_curve(points,scale=4):
 pts=np.array(points,float);pts=np.vstack([pts,pts[0]])
 t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
 cs=PchipInterpolator(t,pts,axis=0)
 sampled=cs(np.linspace(0,t[-1],max(300,round(t[-1]*2)),endpoint=False))
 return np.round(sampled*scale/3).astype(np.int32)
def rgba_matte(im,points,holes=(),recover_dark_border=False):
 w,h=im.size;scale=6;mask=np.zeros((h*scale,w*scale),np.uint8)
 cv2.fillPoly(mask,[closed_curve(points,scale)],255)
 for hole in holes:cv2.fillPoly(mask,[closed_curve(hole,scale)],0)
 a=cv2.resize(mask,(w,h),interpolation=cv2.INTER_AREA)
 # Subpixel antialiasing only, no broad blur or opaque black/gray backdrop.
 # Remove source RGB in fully transparent pixels (avoid hidden background spill).
 rgb=np.array(im.convert('RGB'))
 if recover_dark_border:
  # Rocket's original black contour is one or two source pixels wide.
  # Restore dark source pixels connected to the traced boundary only.
  near=cv2.dilate(a,np.ones((5,5),np.uint8));lum=cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY)
  ink=np.clip((180-lum.astype(np.float32))/75,0,1)
  a=np.maximum(a,np.round(near*ink).astype(np.uint8))
 rgb[a==0]=0
 rgba=Image.fromarray(np.dstack((rgb,a)));bbox=rgba.getchannel('A').getbbox()
 # Retain a transparent safety margin, never trim the opaque component against edge.
 x,y,x1,y1=bbox;out=(max(0,x-3),max(0,y-3),min(w,x1+3),min(h,y1+3))
 return rgba.crop(out),a,out
def write(p,obj):t=p.with_suffix('.tmp');t.write_text(json.dumps(obj,indent=2,ensure_ascii=False)+'\n');t.replace(p)
def run():
 catalog=json.loads((LIB/'catalog.json').read_text());rows=[]
 for name,(box,points,holes,note) in SPECS.items():
  r=next(r for r in catalog['records'] if r['reference_name']==name);old=r['refinement_v2'];source=(LIB/old['source_frame_path']).resolve();im=Image.open(source).convert('RGB').crop(box);rgba,a,bb=rgba_matte(im,points,holes,recover_dark_border=(name=="rocket-icon"))
  d=LIB/r['category']/r['id']/'edge-v3';d.mkdir(exist_ok=True)
  rgba.save(d/'visible-alpha.png');fit_2k(rgba).save(d/'visible-alpha-2k.png');Image.fromarray(a).save(d/'alpha-source-roi.png')
  # Mark all older alpha paths as superseded, including polygon masks.
  for art in r['artifacts']:
   if art.get('alpha') and art.get('kind')!='edge-v3-composite-candidate':art['qa']='superseded-or-rejected; not production eligible'
  r['artifacts']=[art for art in r['artifacts'] if not art.get('edge_v3')]
  q={'status':'review-needed','method':'source-inspected dense curved contour + subpixel area antialiasing','source_frame':old['source_frame'],'source_frame_path':old['source_frame_path'],'source_bbox':list(box),'local_crop_bbox':list(bb),'notes':note,'visible_source_only':True,'occluded_pixels_reconstructed':False,'semantic_completeness':'occluded' if name in ('astronaut-at-keyboard','keyboard-prop') else 'visible contour reviewed; not certified','production_eligible':False}
  for filename,kind in [('visible-alpha.png','edge-v3-visible-alpha'),('visible-alpha-2k.png','edge-v3-QHD-Lanczos'),('alpha-source-roi.png','edge-v3-mask')]:
   p=d/filename;r['artifacts'].append({'kind':kind,'path':os.path.relpath(p,LIB),'dimensions':list(Image.open(p).size),'alpha':filename!='alpha-source-roi.png','qa':'review-needed','edge_v3':True})
  if name=='astronaut-at-keyboard':
   combined,_,_=rgba_matte(im,COMPOSITE);p=d/'visible-composite-alpha.png';combined.save(p);pg=d/'visible-composite-alpha-2k.png';fit_2k(combined).save(pg)
   for f in [p,pg]:r['artifacts'].append({'kind':'edge-v3-composite-candidate','path':os.path.relpath(f,LIB),'dimensions':list(Image.open(f).size),'alpha':True,'qa':'composite reference only; includes keyboard/mouse','edge_v3':True})
  r['edge_v3']=q;r['production_eligible']=False;write(d/'quality.json',q);write(d.parent/'asset.json',r);rows.append((name,im,rgba,note))
 write(LIB/'catalog.json',catalog)
 out=Image.new('RGB',(1200, len(rows)*345+55),'#1b1d20');draw=ImageDraw.Draw(out);draw.text((12,12),'Source-resolved smooth alpha candidates • actual source pixels • no hidden-pixel reconstruction',fill='white')
 for i,(name,im,rgba,note) in enumerate(rows):
  y=55+i*345;draw.text((12,y),name+' — '+note,fill='white')
  for j,(pic,bg,label) in enumerate([(im,None,'Source ROI'),(rgba,'#f2f2f2','Light composite'),(rgba,'#24252b','Dark composite')]):
   pic=pic.copy();pic.thumbnail((380,295),Image.Resampling.LANCZOS);x=j*400+(400-pic.width)//2;y0=y+24
   if bg:can=Image.new('RGBA',pic.size,bg);can.alpha_composite(pic);pic=can.convert('RGB')
   out.paste(pic,(x,y0));draw.text((j*400+12,y+325),label,fill='#cccccc')
 out.save(PRE/'edge-v3-inspection.png');print('Generated',len(rows),'corrected visible-mask candidates.')
if __name__=='__main__':run()
