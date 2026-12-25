import json
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from video_asset_usage import enrich_catalog,folder
class UsageTests(unittest.TestCase):
    def test_reference_fields_and_scene_links_fail_closed(self):
        with tempfile.TemporaryDirectory() as temp:
            lib=Path(temp)
            base={'source_id':'s','scene':1,'start_time':1.0,'end_time':2.0,'source_time':1.5,'rights':'private-reference-only','production_eligible':False,'artifacts':[]}
            rows=[dict(base,id='scene',category='11_edit_references',reference_name='desk-shot',description='warm desk'),dict(base,id='prop',category='02_objects',reference_name='cup',edge_quality_v4={'status':'blocked-retry-required'})]
            for r in rows:
                p=lib/folder(r)/'asset.json';p.parent.mkdir(parents=True);p.write_text('{}')
            c={'records':rows};enrich_catalog(c,lib);enrich_catalog(c,lib)
            self.assertEqual(c['usage_documentation']['complete_fields'],2)
            self.assertIn('prop',rows[0]['usage_guidance']['related_records']['02_objects'])
            self.assertFalse(rows[1]['production_eligible'])
            self.assertEqual(rows[1],json.loads((lib/folder(rows[1])/'asset.json').read_text()))
            self.assertIn('Blocked:',rows[1]['usage_guidance']['limitations'][0])
    def test_timing_is_not_invented(self):
        with tempfile.TemporaryDirectory() as temp:
            lib=Path(temp);r={'id':'ocr','source_id':'s','scene':1,'category':'05_subtitle_styles','reference_name':'ocr','artifacts':[]}
            p=lib/folder(r)/'asset.json';p.parent.mkdir(parents=True);p.write_text('{}')
            enrich_catalog({'records':[r]},lib)
            self.assertEqual(r['usage_guidance']['timing']['exact_entry_exit'],'unknown')
            self.assertIsNone(r['usage_guidance']['timing']['observed_start'])
if __name__=='__main__':unittest.main()
