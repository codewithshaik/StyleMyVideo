"""Import reviewed representative-frame observations; never imply a separated matte."""
import collections
import json
from pathlib import Path
from video_asset_usage import write

CATEGORY = {'characters':'01_characters','objects':'02_objects','graphics':'03_motion_graphics','design':'04_designs'}
USES = {
 'characters': ('Subject-centered edit or visual storytelling.','Choose an original/authorized subject; isolate separately after checking adjacent frames.','Do not use an unseparated source portrait as a cutout.'),
 'objects': ('Contextual prop or illustrative insert.','Choose a licensed/original prop; match framing and lighting; review the full visible outline.','Do not use a depicted object as an extracted 3D model or fill hidden parts.'),
 'graphics': ('Emphasis, visual explanation or short kinetic callout.','Build an original editable shape/type/overlay; review neighboring frames before assigning motion.','Do not use source logos, copied artwork or unverified animation parameters.'),
 'design': ('Composition direction for an original editorial scene.','Rebuild the hierarchy, negative space and layer order using original material.','Do not copy the flattened source as a reusable template.')}
def apply_semantics(c, lib):
    review = lib/'90_review_queue/semantic-review'
    if not (review/'index.json').is_file() or not (review/'observations.tsv').is_file():
        return
    idx = {r['index']:r for r in json.loads((review/'index.json').read_text())}
    rows = [line.strip().split('|') for line in (review/'observations.tsv').read_text().splitlines() if line.strip()]
    records = {r['id']:r for r in c['records']}
    observations = collections.defaultdict(list)
    candidate_by_obs = collections.defaultdict(list)
    for r in c['records']:
        if r.get('semantic_observation_id'):
            candidate_by_obs[r['semantic_observation_id']].append({'id':r['id'],'quality':r.get('edge_quality_v4',{}).get('status','unreviewed'),'metadata':f"{r['category']}/{r['id']}/asset.json"})
    sources = set()
    reviewed = 0
    for number, design, characters, objects, graphics in rows:
        i = idx[int(number)]
        r = records.get(i['id'])
        if not r or r.get('source_frame_path') != i['frame_path']:
            continue # evidence changed; do not inherit an annotation automatically
        sources.add(r['source_id']); reviewed += 1
        groups = {'characters':characters, 'objects':objects, 'graphics':graphics,'design':design}
        ids = []
        for group, value in groups.items():
            parts = [x.strip() for x in value.split(';') if x.strip() and x.strip()!='—']
            for k, item in enumerate(parts):
                id = f'{r["id"]}-obs-{group}-{k+1:02d}'
                when,how,avoid=USES[group]
                record = {'id':id,'category':CATEGORY[group],'reference_name':item,'source_id':r['source_id'],'scene':r['scene'],
                          'scene_reference_id':r['id'],'source_frame_path':i['frame_path'],'source_time':i['source_time'],
                          'when_to_use':f'{when} Reference: {item}.','how_to_use':how,'when_to_avoid':avoid,
                          'status':'representative-frame observation only; independent separation and tracking not performed',
                          'bbox':None,'matte':None,'production_eligible':False,'rights':'private-reference-only','isolation_attempts':candidate_by_obs.get(id,[])}
                if record['isolation_attempts']:
                    record['status']='source-frame observation; separate linked candidate attempts exist, none approved'
                observations[group].append(record);ids.append(id)
        r['semantic_review']={'status':'representative-frame inspected','description':design,'component_observation_ids':ids,
                              'visible_groups':{k:[x.strip() for x in v.split(';') if x.strip() and x.strip()!='—'] for k,v in groups.items()},
                              'scope':'Coarse visible groups from one sampled frame; not exhaustive or individually separated; no temporal completeness.'}
        r['description']=design
        r['reference_name']=design.lower().replace(' ','-')
    by_scene={(r['source_id'],r['scene']):r['semantic_review'] for r in c['records'] if 'semantic_review' in r}
    for r in c['records']:
        if r['category'] in ('06_backgrounds','07_colors','08_animations') and (r['source_id'],r['scene']) in by_scene:
            label=by_scene[r['source_id'],r['scene']]['description'].lower().replace(' ','-')
            r['reference_name']=label+{'06_backgrounds':'-backdrop','07_colors':'-palette','08_animations':'-screen-motion'}[r['category']]
    for group, cat in CATEGORY.items():
        write(lib/cat/'SEMANTIC-OBSERVATIONS.json', {'category':cat,'status':'source-frame observations; not isolated assets','records':observations[group]})
    c['semantic_review']={'representative_scenes_inspected':reviewed,'sources_inspected':len(sources),
        'observation_counts':{CATEGORY[k]:len(v) for k,v in observations.items()},'scope':'non-exhaustive visible component groups; independent masks, per-frame tracking, and visual QA outstanding'}
