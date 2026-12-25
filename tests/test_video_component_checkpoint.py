import importlib.util,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('component_checkpoint',ROOT/'scripts/video-intelligence-components.py');c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
class CheckpointTests(unittest.TestCase):
 def create_job(self,p):
  (p/'frames').mkdir();assets=[]
  for i in range(3):
   image=Image.new('RGB',(16,16),(i*50+10,50,100));image.save(p/'frames'/f'frame-{i:08d}.png')
   assets.append({'id':f'frame-{i}','index':i,'path':f'frames/frame-{i:08d}.png','scene':0,'time':i/30})
  (p/'manifest.json').write_text(json.dumps({'source_name':'test','source_sha256':'abc','scenes':[{'start_frame':0,'end_frame':2}],'assets':assets}))
 def test_interruption_and_resume(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d);self.create_job(p);calls=[]
   def fail(sess,img):
    calls.append(img.getpixel((0,0))[0])
    if len(calls)==2:raise RuntimeError('simulated interruption')
    return Image.new('L',img.size,200)
   with patch.object(c,'matte',fail):
    with self.assertRaises(RuntimeError):c.process(p,object(),None,True,False,workers=1)
   self.assertEqual(len(list(p.glob('.components-checkpoint-*/frame-*/checkpoint.json'))),1)
   calls=[]
   def ok(sess,img):calls.append(img.getpixel((0,0))[0]);return Image.new('L',img.size,200)
   with patch.object(c,'matte',ok):r=c.process(p,object(),None,True,False,workers=1)
   self.assertEqual(calls,[60,110]);self.assertEqual(r['counts']['successful_masks'],3);self.assertEqual(r['counts']['resumed'],1)
   self.assertEqual(len(set(row['id'] for row in r['assets'])),len(r['assets']))
 def test_recovery_validation_rejects_missing_or_wrong_layer(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d);im=Image.new('RGB',(16,16),(3,4,5));mask=Image.new('L',im.size,128);mask.save(p/'saliency-mask.png')
   fg=im.convert('RGBA');fg.putalpha(mask);fg.save(p/'foreground.png')
   self.assertIsNone(c.validate_frame(p,im,False,False))
   bg=im.convert('RGBA');bg.putalpha(Image.new('L',im.size,127));bg.save(p/'background-visible.png')
   self.assertIsNotNone(c.validate_frame(p,im,False,False))
   self.assertIsNone(c.validate_frame(p,Image.new('RGB',im.size,'green'),False,False))
if __name__=='__main__':unittest.main()
