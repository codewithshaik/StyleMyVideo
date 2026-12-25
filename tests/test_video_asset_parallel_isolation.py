import pathlib,sys,tempfile,unittest
from unittest.mock import patch
import numpy as np
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'scripts'))
import video_asset_parallel_isolation as m
class ParallelIsolationTests(unittest.TestCase):
    def test_white_ink_keeps_disconnected_strokes(self):
        a=np.zeros((20,20,3),dtype=np.uint8);a[:]=[180,10,10];a[4:8,4:8]=255;a[12:16,12:16]=255
        mask=m.ink_mask(a,'white-ink')
        self.assertEqual(int(mask[5,5]),255);self.assertEqual(int(mask[14,14]),255);self.assertEqual(int(mask[10,10]),0)
    def test_red_ink_rejects_neutral_white(self):
        a=np.array([[[200,20,20],[230,230,230]]],dtype=np.uint8);self.assertEqual(m.ink_mask(a,'red-ink').tolist(),[[255,0]])
    def test_watchdog_retries_bounded(self):
        with tempfile.TemporaryDirectory() as d,patch.object(m,'WORK',pathlib.Path(d)),patch.object(m.subprocess,'run',side_effect=m.subprocess.TimeoutExpired('test',1)) as run:
            r=m.run_child({'id':'x','signature':'s'},2,1,1)
            self.assertEqual(run.call_count,2);self.assertEqual(r['status'],'worker-failed');self.assertEqual(r['attempts'],2)
    def test_blocked_checkpoint_resumes_without_work(self):
        with tempfile.TemporaryDirectory() as d,patch.object(m,'WORK',pathlib.Path(d)),patch.object(m.subprocess,'run') as run:
            task={'id':'x','signature':'s'};m.write(pathlib.Path(d)/'x.result.json',{**task,'status':'blocked'})
            self.assertEqual(m.run_child(task,2,1,1)['status'],'blocked');run.assert_not_called()
if __name__=='__main__':unittest.main()
