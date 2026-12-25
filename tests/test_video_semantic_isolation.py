import sys,unittest
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from video_asset_isolate_observations import sheet_box,dominant_alpha,clean_alpha
from video_asset_trace_retry import traced_alpha
class IsolationTests(unittest.TestCase):
    def test_sheet_coordinates_map_actual_source(self):
        # 400x800 -> 125x250 thumbnail centered in a 200px cell.
        self.assertEqual(sheet_box(1,(400,800),(37,0,162,250)),(0,0,400,800))
        with self.assertRaises(ValueError):sheet_box(1,(400,800),(250,0,290,20))
    def test_border_clip_is_not_silently_erased(self):
        a=np.zeros((80,80),np.uint8);a[:40,20:60]=255
        with self.assertRaises(ValueError):clean_alpha(dominant_alpha(a))
    def test_noise_removal_keeps_hole(self):
        a=np.zeros((80,80),np.uint8);a[20:60,20:60]=255;a[30:50,30:50]=0;a[0:2,0:2]=255
        b=clean_alpha(dominant_alpha(a))
        self.assertTrue(np.all(b[30:50,30:50]==0))
        self.assertEqual(b[0,0],0)
        self.assertEqual(b[22,22],255)
    def test_manual_trace_antialias_and_true_margin(self):
        a=traced_alpha((80,80),[(20,20),(45,18),(60,35),(50,60),(22,58),(15,35)])
        self.assertEqual(a.shape,(80,80))
        self.assertTrue(np.any(a==255))
        self.assertTrue(np.any((a>0)&(a<255)))
        self.assertFalse(a[0].any())
if __name__=='__main__':unittest.main()
