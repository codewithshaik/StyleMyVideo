import json, sys, tempfile, unittest
from pathlib import Path
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from video_asset_gate import technical,refine_seed,expanded_retry,apply_gate,sha
class GateTests(unittest.TestCase):
 def test_source_and_border_checks(self):
  src=np.full((24,24,3),90,np.uint8);a=np.zeros((24,24),np.uint8);a[6:18,6:18]=255
  rgba=Image.fromarray(np.dstack((src,a)));self.assertTrue(technical(rgba,Image.fromarray(src))['passed'])
  a[0,0]=255;self.assertFalse(technical(Image.fromarray(np.dstack((src,a))),Image.fromarray(src))['passed'])
  a[0,0]=0;wrong=src.copy();wrong[10,10]=0;self.assertFalse(technical(Image.fromarray(np.dstack((wrong,a))),Image.fromarray(src))['passed'])
 def test_thin_glyph_preserves_hole(self):
  src=np.zeros((32,32,3),np.uint8);a=np.zeros((32,32),np.uint8);a[8:24,8:24]=255;a[10:22,10:22]=0
  b,_=refine_seed(src,a,'contrast-glyph-alpha-candidate');self.assertTrue(np.array_equal(a,b))
 def test_expanded_crop_uses_real_source(self):
  with tempfile.TemporaryDirectory() as td:
   l=Path(td);rgb=np.full((64,64,3),35,np.uint8);rgb[20:36,19:36]=230
   Image.fromarray(rgb).save(l/'frame.png')
   q={'refinement_v2':{'source_frame_path':'frame.png','bbox_pixels':[20,20,36,36]}}
   a=np.full((16,16),255,np.uint8);a[-1,-1]=0;im=Image.fromarray(np.dstack((rgb[20:36,20:36],a)))
   source,rgba,box=expanded_retry(l,q,im,'contrast-glyph-alpha-candidate');self.assertTrue(technical(rgba,source)['passed']);self.assertLess(box[0],20);self.assertGreater(rgba.size[0],16)
 def test_rejected_seed_is_blocked_and_reference_unapproved(self):
  with tempfile.TemporaryDirectory() as td:
   l=Path(td);records=[{'id':'object-1','source_id':'s','category':'02_objects','reference_name':'bad','artifacts':[{'kind':'roi-alpha-candidate','path':'missing.png','qa':'rejected clipped','alpha':True}],'production_eligible':True},{'id':'motion-1','source_id':'s','category':'08_animations','reference_name':'motion','artifacts':[],'production_eligible':True}]
   c={'records':records};r=apply_gate(c,l);self.assertEqual(r['counts'],{'blocked-retry-required':1,'reference-only':1})
   self.assertTrue(all(not row['production_eligible'] and not row['approved_asset_artifacts'] for row in records))
 def test_actual_catalog_gate(self):
  l=ROOT/'out/video-intelligence/asset-library'
  if not (l/'catalog.json').is_file(): self.skipTest('Private reference catalog is not available in this checkout')
  c=json.loads((l/'catalog.json').read_text());queue=json.loads((l/c['edge_quality_v4']['queue']).read_text())
  self.assertEqual(len(queue['records']),len(c['records']));self.assertEqual(sum(queue['counts'].values()),len(c['records']))
  for r in c['records']:
   q=r['edge_quality_v4'];self.assertFalse(r['production_eligible']);self.assertEqual(r['approved_asset_artifacts'],[])
   self.assertTrue(all(not a.get('production_eligible') for a in r['artifacts'] if a.get('alpha')))
   if q['status']=='awaiting-visual-review':
    p=l/q['candidate_path'];self.assertEqual(sha(p),q['candidate_sha256'])
    coords=q['source_coordinates'];source_path=(r['edge_v3'] if q['seed_kind']=='edge-v3-visible-alpha' else r['refinement_v2'])['source_frame_path']
    with Image.open(l/source_path) as orig:
     source=orig.convert('RGB').crop(coords['source_bbox'])
     if 'local_crop_bbox' in coords:source=source.crop(coords['local_crop_bbox'])
    with Image.open(p) as im:self.assertTrue(technical(im,source)['passed'],r['id'])
    for a in r['artifacts']:
     if a['kind']=='edge-quality-v4-QHD-candidate':
      with Image.open(l/a['path']) as im:
       im.load();self.assertEqual(im.mode,'RGBA');self.assertLessEqual(max(im.size),2560);self.assertLessEqual(min(im.size),1440)
if __name__=='__main__':unittest.main()
