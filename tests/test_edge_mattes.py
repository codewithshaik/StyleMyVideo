import importlib.util
from pathlib import Path
import json, unittest
from PIL import Image
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
import sys
sys.path.insert(0,str(ROOT/'scripts'))
spec=importlib.util.spec_from_file_location('edge_mattes',ROOT/'scripts/video-intelligence-edge-mattes.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class TestEdgeMattes(unittest.TestCase):
 def test_transparent_margin_and_original_colors(self):
  rgb=np.full((80,100,3),[123,45,67],np.uint8);im=Image.fromarray(rgb)
  points=[(60,60),(150,45),(240,60),(255,120),(240,180),(150,195),(60,180),(45,120)]
  result,a,b=m.rgba_matte(im,points);x=np.array(result)
  self.assertEqual(result.mode,'RGBA');self.assertTrue(np.all(x[x[:,:,3]>0,:3]==[123,45,67]))
  self.assertTrue(np.all(x[x[:,:,3]==0,:3]==0));self.assertTrue(np.all(x[0,:,3]==0));self.assertTrue(np.all(x[-1,:,3]==0))
 def test_handle_hole(self):
  rgb=Image.new('RGB',(100,100),'brown')
  outer=[(30,30),(150,25),(270,30),(275,150),(270,270),(150,275),(30,270),(25,150)]
  hole=[(120,120),(150,115),(180,120),(185,150),(180,180),(150,185),(120,180),(115,150)]
  _,a,_=m.rgba_matte(rgb,outer,[hole]);self.assertEqual(a[50,50],0);self.assertEqual(a[20,50],255)
 def test_real_exports_match_original_pixels(self):
  if not (m.LIB/'catalog.json').is_file(): self.skipTest('Private reference catalog is not available in this checkout')
  c=json.loads((m.LIB/'catalog.json').read_text())
  for name in m.SPECS:
   r=next(r for r in c['records'] if r['reference_name']==name);q=r['edge_v3'];self.assertFalse(r['production_eligible'])
   p=m.LIB/r['category']/r['id']/'edge-v3'
   raw=np.array(Image.open(m.LIB/q['source_frame_path']).convert('RGB').crop(q['source_bbox']).crop(q['local_crop_bbox']))
   im=np.array(Image.open(p/'visible-alpha.png'));a=im[:,:,3];self.assertTrue(np.array_equal(raw[a>0],im[a>0,:3]),name)
   self.assertEqual(int(a.min()),0);self.assertEqual(int(a.max()),255)
   self.assertTrue(all(not border.any() for border in [a[0],a[-1],a[:,0],a[:,-1]]),name)
   self.assertTrue(np.any((a>0)&(a<255)),name)
   with Image.open(p/'visible-alpha-2k.png') as qhd:
    self.assertEqual(qhd.mode,'RGBA');self.assertLessEqual(max(qhd.size),2560);self.assertLessEqual(min(qhd.size),1440)
if __name__=='__main__':unittest.main()
