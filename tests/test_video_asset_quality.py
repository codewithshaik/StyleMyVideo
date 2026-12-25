import sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import numpy as np
from PIL import Image
from video_asset_quality import frame_quality,fit_2k,isolate_roi,recover_background
class QualityTests(unittest.TestCase):
 def test_short_flash_excluded(self):
  with tempfile.TemporaryDirectory() as t:
   p=Path(t);(p/'frames').mkdir()
   for i in range(3):Image.new('RGB',(100,160),(128,128,128)).save(p/'frames'/f'frame-{i:08d}.png')
   q=frame_quality(p,{'id':0,'start_frame':0,'end_frame':2},[{}]*3)
   self.assertTrue(q['transition_only']);self.assertIsNone(q['selected'])
 def test_neighboring_frames_and_guard(self):
  with tempfile.TemporaryDirectory() as t:
   p=Path(t);(p/'frames').mkdir();a=np.random.default_rng(1).integers(25,210,(160,100,3),dtype=np.uint8);b=a.copy();b[:,:50]=255
   for i in range(17):Image.fromarray(b if i in (0,1,8,9) else a).save(p/'frames'/f'frame-{i:08d}.png')
   q=frame_quality(p,{'id':0,'start_frame':0,'end_frame':16},[{}]*17)
   self.assertIsNotNone(q['selected']);self.assertNotIn(q['selected'],[0,1,8,9,16])
 def test_alpha_qhd(self):
  p=Image.new('RGBA',(72,128),(20,40,60,0));r=fit_2k(p)
  self.assertEqual(r.size,(1440,2560));self.assertEqual(r.mode,'RGBA');self.assertEqual(r.getchannel('A').getextrema(),(0,0))
 def test_neighbor_agreement_and_unknown_holes(self):
  rgb=np.full((50,60,3),50,np.uint8);mask=np.zeros((50,60),np.uint8);mask[15:35,15:35]=255
  m=mask.copy();m[15:25,15:35]=0;neighbor=rgb.copy();neighbor[15:25,15:35]=100
  result,n=recover_background(rgb,mask,[(neighbor,m),(neighbor,m)])
  a=np.array(result);self.assertEqual(n,200);self.assertTrue((a[15:25,15:35,3]==255).all());self.assertTrue((a[25:35,15:35,3]==0).all())
 def test_no_neighbor_invention(self):
  a=np.full((30,30,3),128,np.uint8);m=np.full((30,30),255,np.uint8)
  p,n=recover_background(a,m,[]);self.assertEqual(n,0);self.assertEqual(p.getchannel('A').getextrema(),(0,0))
 def test_roi_alpha_candidate(self):
  a=np.zeros((100,100,3),np.uint8);a[30:70,30:70]=255
  im,q=isolate_roi(a,(10,10,90,90));self.assertIsNotNone(im);self.assertEqual(im.mode,'RGBA');self.assertEqual(im.getchannel('A').getextrema(),(0,255))
if __name__=='__main__':unittest.main()
