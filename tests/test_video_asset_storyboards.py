import json,sys,unittest
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import unquote
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from video_asset_storyboards import LIB,read,template
class Links(HTMLParser):
    def __init__(self):super().__init__();self.links=[]
    def handle_starttag(self,tag,attrs):
        self.links.extend(unquote(v) for k,v in attrs if k in ('href','src') and v)
@unittest.skipUnless((LIB/'12_storyboards/index.json').exists(),'local storyboard outputs not present')
class Storyboards(unittest.TestCase):
    def setUp(self):
        self.c=read(LIB/'catalog.json');self.root=LIB/'12_storyboards';self.index=read(self.root/'index.json')
    def test_all_sources_and_intervals(self):
        self.assertEqual(len(self.index['videos']),len(self.c['sources']))
        records={r['id']:r for r in self.c['records']}
        sources={r['id']:r for r in self.c['sources']}
        counts=0
        for v in self.index['videos']:
            b=read(self.root/v['source_id']/'storyboard.json');source=sources[v['source_id']]
            manifest=read(LIB/source['ingest_manifest']);frames={f['index']:f for f in read(LIB/source['frame_index'])}
            self.assertEqual([s['scene_id'] for s in b['scenes']],[s['id'] for s in manifest['scenes']])
            for s in b['scenes']:
                self.assertTrue(s['source_images']);counts+=1
                for f in s['source_images']:
                    self.assertEqual(f['pts_seconds'],frames[f['frame']]['time']);self.assertTrue((LIB/f['image']).is_file());self.assertTrue(s['start_frame']<=f['frame']<=s['end_frame'])
                for rs in s['asset_references'].values():
                    for r in rs:
                        self.assertIn(r['id'],records);self.assertFalse(r['production_eligible'])
                        self.assertEqual(r['status'],records[r['id']]['edge_quality_v4']['status'])
                        if r['status']=='blocked-retry-required':self.assertNotEqual(r['preview_kind'],'candidate alpha — visual review required')
        self.assertEqual(counts,self.c['source_scenes'])
    def test_templates_cannot_import_reference_media(self):
        for v in self.index['videos']:
            t=read(self.root/v['template'])
            for scene in t['scene_slots']:
                self.assertIsNone(scene['transition_type'])
                for slot in scene['suggested_slots']:
                    self.assertIsNone(slot['replacement_asset_id']);self.assertIsNone(slot['start_seconds']);self.assertFalse(slot['keyframes'])
    def test_html_local_links(self):
        for p in [self.root/'index.html',*self.root.glob('*/storyboard.html')]:
            h=Links();h.feed(p.read_text())
            for link in h.links:self.assertTrue((p.parent/link).is_file(),f'{p}: {link}')
if __name__=='__main__':unittest.main()
