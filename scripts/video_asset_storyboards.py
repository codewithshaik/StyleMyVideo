"""Generate local, evidence-linked visual storyboards and editable planning templates.

No media copied, uploaded, played, or promoted. Source-relative paths are catalog evidence.
"""
import collections
import html
import os
from pathlib import Path
from urllib.parse import quote
from video_asset_usage import LIB,read,write,folder
from video_reel_themes import classify,all_types,theme_index

ROOT_NAME='12_storyboards'
LABELS={'01_characters':'Characters','02_objects':'Objects','03_motion_graphics':'Motion graphics','04_designs':'Designs','05_subtitle_styles':'Text / subtitle evidence','06_backgrounds':'Backgrounds','07_colors':'Colors','08_animations':'Animation evidence','09_transitions':'Transition evidence','10_audio':'Audio timing references','11_edit_references':'Scene recipe','review_queue':'Review evidence'}
SLOTS=[('background','06_backgrounds'),('rear_graphics','03_motion_graphics'),('subject','01_characters'),('props','02_objects'),('front_graphics','03_motion_graphics'),('typography','05_subtitle_styles'),('composition','04_designs'),('color','07_colors'),('animation','08_animations'),('transition','09_transitions'),('audio_cues','10_audio')]
SCOPE='Private, source-evidence storyboard draft. Detected intervals are candidates; scene roles, layer order, text animation, effect type and depth require review. Use only original or authorized assets in an actual edit.'

def available(lib,p):
    if not p:return None
    path=(lib/p).resolve()
    return p if path.is_relative_to(lib.parent.resolve()) and path.is_file() else None

def reference(lib,r):
    status=r.get('edge_quality_v4',{}).get('status','unreviewed')
    # Only current candidate alpha, never rejected or superseded mask, as visual preview.
    preview=available(lib,r.get('edge_quality_v4',{}).get('candidate_path')) if status=='awaiting-visual-review' else None
    kind='candidate alpha — visual review required' if preview else None
    if not preview:
        for a in r.get('artifacts',[]):
            if a['kind'] in ('source-reference-crop','ocr-crop','transition-evidence-sheet','transition-safe-reference') and not a.get('alpha'):
                preview=available(lib,a['path'])
                if preview:kind='source reference image, not isolated';break
    metadata=available(lib,folder(r)+'/asset.json')
    timing=r.get('usage_guidance',{}).get('timing',{})
    return {'id':r['id'],'name':r['reference_name'],'category':r['category'],'status':status,'rights':'private-reference-only','production_eligible':False,'metadata':metadata,'preview':preview,'preview_kind':kind,'when_to_use':r.get('when_to_use'),'how_to_use':r.get('how_to_use',[]),'when_to_avoid':r.get('when_to_avoid'),'timing':timing,'evidence':[{ 'kind':a['kind'],'path':a['path']} for a in r.get('artifacts',[]) if a['kind'] in ('transition-timing','motion-evidence','text-motion-observations','measured-text-screen-motion','palette','unreviewed-transcript') and available(lib,a['path'])]}

def frame_row(lib,source,frames,n,role):
    p=f"{source['original_frame_folder']}/frame-{n:08d}.png"
    if n not in frames or not available(lib,p):raise ValueError(f"Missing scene frame {source['id']}:{n}")
    return {'frame':n,'pts_seconds':frames[n]['time'],'source_pts':frames[n].get('source_pts'),'image':p,'role':role}

def make_scene(lib,source,s,quality,frames,recs,audio,duration):
    start,end=s['start_frame'],s['end_frame'];q=quality.get(s['id'],{})
    selected=q.get('selected');recipe=next((r for r in recs if r['category']=='11_edit_references'),None)
    # An existing semantically named scene may have a visually inspected reference
    # frame different from the ranking score; use that exact frame if stable.
    if recipe and not q.get('transition_only') and start<=recipe.get('reference_frame',-1)<=end:
        selected=recipe['reference_frame'];selection='existing scene reference frame'
    elif selected is not None and start<=selected<=end:selection='ranked same-scene frame'
    else:selected=(start+end)//2;selection='transition/midpoint evidence only, not an extraction frame'
    if q.get('transition_only'):selection='short or unstable interval; transition evidence only'
    chosen=[]
    for n,role in [(start,'entry evidence'),(selected,'representative / '+selection),(end,'exit evidence')]:
        if n not in [r['frame'] for r in chosen]:chosen.append(frame_row(lib,source,frames,n,role))
    samples=q.get('samples',[])
    additional=[n for n in samples if n not in [r['frame'] for r in chosen]]
    if len(additional)>8:additional=[additional[round(k*(len(additional)-1)/7)] for k in range(8)]
    extras=[frame_row(lib,source,frames,n,'motion sample') for n in additional]
    groups=collections.defaultdict(list)
    for r in recs:groups[r['category']].append(reference(lib,r))
    # Audio is often source-level, not scene-level. Link its metadata only and
    # distinguish source-wide candidate cues from confirmed scene cue times.
    if audio:groups['10_audio']=[reference(lib,r) for r in audio]
    start_time=s['start_time'];end_time=s['end_time']
    if end_time is None:end_time=duration
    if end_time is None or end_time<frames[end]['time']:end_time=frames[end]['time']
    title=recipe.get('description',recipe['reference_name']) if recipe else 'Unreviewed detected interval'
    guidance=recipe.get('how_to_use',[]) if recipe else ['Review entry, representative and exit evidence; decide the shot purpose and visible layer order before creating an original edit.']
    return {'scene_id':s['id'],'title':title,'named_recipe':bool(recipe),'status':'transition-evidence-only' if q.get('transition_only') else ('named-reference-draft' if recipe else 'unreviewed-interval'),'start_frame':start,'end_frame':end,'start_seconds':start_time,'end_seconds_exclusive':end_time,'last_frame_pts':frames[end]['time'],'source_images':chosen,'motion_samples':extras,'sampled_frame_indices':samples,'asset_strategy':q.get('asset_strategy','Existing reference scope; use distinct original asset layers as appropriate.'),'selection':selection,'visible_groups':recipe.get('semantic_review',{}).get('visible_groups',{}) if recipe else {},'observation_ids':recipe.get('semantic_review',{}).get('component_observation_ids',[]) if recipe else [],'asset_references':dict(groups),'how_to_build':guidance,'layer_order_status':'suggested only; exact occlusion and 3D unresolved','transition_status':'candidate boundary only; review evidence before assigning transition type or duration','template_ready':False}

def attach_cut_boundaries(scenes):
    """Show actual adjacent frames at every detected boundary, without assigning an effect."""
    for previous,current in zip(scenes,scenes[1:]):
        refs=current['asset_references'].get('09_transitions',[])
        matching=[r for r in refs if r['timing'].get('incoming_scene')==current['scene_id']]
        evidence=matching or refs
        current['incoming_cut']={
            'outgoing_scene':previous['scene_id'],'incoming_scene':current['scene_id'],
            'boundary_seconds':current['start_seconds'],
            'before':previous['source_images'][-1],'after':current['source_images'][0],
            'reference_ids':[r['id'] for r in evidence],
            'evidence_windows':[{'reference_id':r['id'],'start_seconds':r['timing'].get('window_start'),'end_seconds':r['timing'].get('window_end'),'boundary_seconds':r['timing'].get('boundary'),'preview':r['preview'],'evidence':r['evidence']} for r in evidence],
            'transition_type':None,'effect_duration_seconds':None,
            'status':'detected boundary; transition type and effect duration unverified'
        }
    if scenes:scenes[0]['incoming_cut']=None

def preview_metadata(base,source):
    p=base/'preview.json'
    if not p.is_file():return {'status':'pending','video':None}
    try:
        d=read(p)
        if d.get('source_sha256')==source['sha256'] and d.get('mask_version')=='contour-only-v3' and (base/d.get('video','')).is_file():return d
    except (OSError,ValueError,TypeError):pass
    return {'status':'pending','video':None}
def template_caption(source,scenes,types):
    named=[s['title'] for s in scenes if s['named_recipe'] and 'shot composition reference' not in s['title'].lower()]
    label=' · '.join(all_types(types))
    return (named[0] if named else source['name'])+' — '+label+'; '+str(len(scenes))+' shots. Replace character with your own footage.'
def template(board):
    return {'schema_version':1,'kind':'original-edit-planning-template','source_reference_id':board['source_id'],'reel_type':board['reel_type'],'caption':board.get('caption'),'reference_preview':board.get('reference_preview'),'character_replacement':{'slot':'replaceable subject','placeholder':'solid silhouette','replacement_asset_id':None,'placement':'use the source evidence and review masks/occlusion','editable':True,'source_identity_not_required':True},'source_folder':board.get('source_folder'),'processing_route':board.get('processing_route'),'transition_skill':board.get('transition_skill'),'rights':'Reference only; select original or authorized replacements. No source media imported.','timeline_status':'not executable; timing and layer order need review','scene_slots':[{'scene_id':s['scene_id'],'source_interval_seconds':[s['start_seconds'],s['end_seconds_exclusive']],'reference_description':s['title'],'source_storyboard_scene':s['scene_id'],'incoming_cut_evidence':s.get('incoming_cut'),'asset_strategy':s.get('asset_strategy'),'sampled_frame_indices':s.get('sampled_frame_indices',[]),'motion_samples':s.get('motion_samples',[]),'suggested_slots':[{'role':role,'reference_asset_ids':[r['id'] for r in s['asset_references'].get(cat,[])],'replacement_asset_id':None,'start_seconds':None,'end_seconds':None,'transform':None,'keyframes':[],'status':'choose original/authorized asset and validate'} for role,cat in SLOTS],'transition_type':None,'transition_duration_seconds':None,'subtitle_animation':None,'depth_and_occlusion':None,'review_status':'pending'} for s in board['scenes']]}

def e(x):return html.escape(str(x or ''),quote=True)
def relative(lib,path,base):
    return quote(os.path.relpath(lib/path,base),safe='/') if path else ''
STYLE='''<style>
:root{color-scheme:dark;--bg:#111216;--panel:#1b1e24;--text:#f1f2f5;--muted:#a5adba;--border:#343942}*{box-sizing:border-box}body{font:15px system-ui;margin:0 auto;max-width:1400px;padding:26px;background:var(--bg);color:var(--text)}a{color:#a3baff}h1{font-size:27px;margin:10px 0}h2{font-size:20px;margin:0 0 12px}h3{font-size:15px}p{line-height:1.45;color:var(--muted)}.nav{display:flex;flex-wrap:wrap;gap:14px}.scene{border:1px solid var(--border);border-radius:12px;background:var(--panel);padding:18px;margin:20px 0;scroll-margin-top:20px}.frames,.assets{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.frames figure,.asset{margin:0;border:1px solid var(--border);border-radius:8px;padding:8px;min-width:0}.frames img{width:100%;height:280px;object-fit:contain;background:#0c0d10}.asset img{width:100%;height:140px;object-fit:contain;background:#30343b}.asset p,figcaption{font-size:12px;overflow-wrap:anywhere}.asset h4{margin:6px 0;font-size:14px;overflow-wrap:anywhere}.status{color:#f3c678;font-size:13px}.meta{font-size:13px}details{border-top:1px solid var(--border);padding:10px 0}summary{cursor:pointer;font-weight:600}li{margin:5px 0}.sources{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}.source{background:var(--panel);padding:12px;border:1px solid var(--border);border-radius:8px}.source img{width:100%;height:190px;object-fit:contain;background:#0c0d10}.source a{display:block;overflow-wrap:anywhere}.swatch{display:inline-block;width:26px;height:26px;border:1px solid #777;border-radius:5px;margin:3px}code{overflow-wrap:anywhere}input{padding:9px 12px;background:var(--panel);color:var(--text);border:1px solid var(--border);border-radius:6px;min-width:230px}@media(max-width:600px){body{padding:12px}.frames img{height:220px}}
.shot-sequence{display:flex;gap:8px;flex-wrap:wrap}.shot-sequence a{display:block;background:#242832;border:1px solid var(--border);padding:9px 12px;border-radius:6px;text-decoration:none}.shot-sequence small{display:block;color:var(--muted);font-variant-numeric:tabular-nums}.cut{margin:14px 0;padding:12px;background:#151820;border:1px solid var(--border);border-left:3px solid #b4a5ef;border-radius:8px}.cut-frames{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.cut-frames figure{margin:0}.cut-frames img{width:100%;height:200px;object-fit:contain;background:#0c0d10}.asset dl{font-size:12px}.asset dt{color:var(--muted)}.asset dd{margin:0 0 6px;overflow-wrap:anywhere}</style>'''
def head(title):return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+e(title)+'</title>'+STYLE+'</head><body>'
def atomic_html(path,content):
    tmp=path.with_suffix('.tmp');tmp.write_text(content,encoding='utf-8');tmp.replace(path)
def asset_html(lib,r,base):
    h='<article class="asset">'
    if r['preview']:
        url=relative(lib,r['preview'],base);h+=f'<a href="{e(url)}"><img loading="lazy" src="{e(url)}" alt="{e(r["preview_kind"])}"></a>'
    h+=f'<h4>{e(r["name"])}</h4><div class="status">{e(r["status"])}</div>'
    if r.get('preview_kind'):h+=f'<p>{e(r["preview_kind"])}</p>'
    h+=f'<p>{e(r["when_to_use"])}</p>'
    if r['category']=='07_colors':
        for col in r['timing'].get('palette',[]):
            color=col.get('hex','')
            if len(color)==7 and color[0]=='#' and all(c in '0123456789abcdefABCDEF' for c in color[1:]):h+=f'<span class="swatch" title="{e(color)}" style="background:{e(color)}"></span>'
    t=r['timing']
    observed=[('Observed first',t.get('observed_start')),('Observed last',t.get('observed_end')),('Source time',t.get('source_time'))]
    if r['category']=='05_subtitle_styles':
        observed += [('OCR confidence',t.get('ocr_confidence')),('Text role',t.get('text_role')),('Font',t.get('font')),('Exact entry/exit',t.get('exact_entry_exit')),('Text box (normalized)',t.get('bbox_normalized_sample'))]
    if r['category']=='08_animations':observed += [('Screen motion samples',t.get('screen_motion_samples')),('Reliable global affine samples',t.get('affine_samples_inlier_0_6'))]
    if r['category']=='09_transitions':observed += [('Evidence window start',t.get('window_start')),('Boundary',t.get('boundary')),('Evidence window end',t.get('window_end')),('Type',t.get('transition_family'))]
    h+='<details><summary>Timing and usage</summary><dl>'+''.join(f'<dt>{e(k)}</dt><dd>{html.escape(str(v))}</dd>' for k,v in observed if v is not None)+'</dl>'
    if r['how_to_use']:h+='<ol>'+''.join('<li>'+e(v)+'</li>' for v in r['how_to_use'])+'</ol>'
    if r['when_to_avoid']:h+='<p>Limitations: '+e(r['when_to_avoid'])+'</p>'
    h+='</details>'
    if r['metadata']:h+=f'<a href="{e(relative(lib,r["metadata"],base))}">Asset metadata</a> '
    for a in r['evidence']:h+=f'<p><a href="{e(relative(lib,a["path"],base))}">{e(a["kind"])}</a></p>'
    return h+'</article>'
def html_board(lib,board,base):
    h=head(board['source_name'])+f'<nav class="nav"><a href="../index.html">All storyboards</a><a href="storyboard.json">Storyboard data</a><a href="edit-template.json">Original-edit planning template</a></nav><h1>{e(board["source_name"])}</h1><p>{len(board["scenes"])} detected intervals · {board["named_scenes"]} named references · private reference only.</p><p>{e(SCOPE)}</p>'
    if board.get('transition_skill'):h+='<p><a href="'+e(relative(lib,board['transition_skill'],base))+'">Transition skills and parameter templates</a></p>'
    h+='<h2>Reel type</h2><p>'+e(' · '.join(all_types(board['reel_type'])))+'</p><p>'+e(board['reel_type']['limitations'])+'</p>'
    h+='<h2>Reference template</h2><p>'+e(board.get('caption'))+'</p>'
    pv=board.get('reference_preview') or {}
    if pv.get('video'):
        h+='<video controls muted loop playsinline preload="metadata" style="max-width:100%;max-height:540px;background:#111" src="'+e(pv['video'])+'"></video><p class="status">'+e(pv.get('limitations'))+'</p>'
    else:h+='<p class="status">Character-placeholder reference preview pending. Original movie is not played automatically.</p>'
    h+='<h2>Shot sequence</h2><nav class="shot-sequence">'+''.join(f'<a href="#scene-{s["scene_id"]}">Shot {s["scene_id"]+1}<small>{s["start_seconds"]:.2f}s · {s["end_seconds_exclusive"]-s["start_seconds"]:.2f}s duration</small></a>' for s in board['scenes'])+'</nav>'
    for s in board['scenes']:
        h+=f'<section class="scene" id="scene-{s["scene_id"]}"><h2>Scene {s["scene_id"]+1} — {e(s["title"])}</h2><div class="status">{e(s["status"])}</div><p>{s["start_seconds"]:.3f}s – {s["end_seconds_exclusive"]:.3f}s · Frames {s["start_frame"]}–{s["end_frame"]}</p><div class="frames">'
        for f in s['source_images']:
            u=relative(lib,f['image'],base);h+=f'<figure><a href="{e(u)}"><img loading="lazy" src="{e(u)}" alt="{e(f["role"])}"></a><figcaption>{e(f["role"])} · {f["pts_seconds"]:.3f}s · Frame {f["frame"]}</figcaption></figure>'
        h+='</div><p>'+e(s.get('asset_strategy'))+'</p>'
        if s.get('motion_samples'):
            h+='<details><summary>Additional motion samples</summary><div class="frames">'
            for f in s['motion_samples']:
                u=relative(lib,f['image'],base);h+=f'<figure><a href="{e(u)}"><img loading="lazy" src="{e(u)}"></a><figcaption>{f["pts_seconds"]:.3f}s · Frame {f["frame"]}</figcaption></figure>'
            h+='</div></details>'
        cut=s.get('incoming_cut')
        if cut:
            h+=f'<div class="cut"><h3>Incoming cut · {cut["boundary_seconds"]:.3f}s</h3><p>Shot {cut["outgoing_scene"]+1} → Shot {cut["incoming_scene"]+1} · Detected boundary; effect and duration unverified.</p><div class="cut-frames">'
            for label,f in [('Before',cut['before']),('After',cut['after'])]:
                u=relative(lib,f['image'],base);h+=f'<figure><a href="{e(u)}"><img loading="lazy" src="{e(u)}" alt="{label}"></a><figcaption>{label} · {f["pts_seconds"]:.3f}s · Frame {f["frame"]}</figcaption></figure>'
            h+='</div>'
            for w in cut['evidence_windows']:
                if w['start_seconds'] is not None and w['end_seconds'] is not None:h+=f'<p>Evidence window {w["start_seconds"]:.3f}s – {w["end_seconds"]:.3f}s (not effect duration)</p>'
                if w['preview']:
                    u=relative(lib,w['preview'],base);h+=f'<a href="{e(u)}">Open transition contact sheet</a> '
                for a in w['evidence']:h+=f'<a href="{e(relative(lib,a["path"],base))}">{e(a["kind"])}</a> '
            h+='</div>'
        h+='<h3>Original-edit build guidance</h3><ol>' +''.join('<li>'+e(x)+'</li>' for x in s['how_to_build'])+'</ol>'
        if s['visible_groups']:h+='<h3>Observed visible groups</h3><ul>'+''.join(f'<li>{e(k)}: {e("; ".join(v))}</li>' for k,v in s['visible_groups'].items() if v)+'</ul>'
        h+='<p>'+e(s['layer_order_status'])+' · '+e(s['transition_status'])+'</p><h3>Linked library references</h3>'
        for cat,rs in sorted(s['asset_references'].items()):
            h+=f'<details><summary>{e(LABELS.get(cat,cat))} ({len(rs)})</summary><div class="assets">'+''.join(asset_html(lib,r,base) for r in rs)+'</div></details>'
        h+='</section>'
    return h+'</body></html>'

def generate(catalog,lib=LIB):
    lib=Path(lib);root=lib/ROOT_NAME;root.mkdir(exist_ok=True)
    by_scene=collections.defaultdict(list);audio=collections.defaultdict(list)
    for r in catalog['records']:
        if r['category']=='10_audio':audio[r['source_id']].append(r)
        else:by_scene[(r['source_id'],r.get('scene'))].append(r)
    index=[]
    for source in catalog['sources']:
        if source.get('storyboard_required') is False:continue
        manifest=read(lib/source['ingest_manifest']);frames={f['index']:f for f in read(lib/source['frame_index'])};qp=source.get('refinement_v2',{}).get('quality_index');quality={q['scene']:q for q in read(lib/qp)} if qp and available(lib,qp) else {}
        try:duration=float(manifest['video']['duration'])
        except (TypeError,ValueError,KeyError):duration=None
        scenes=[make_scene(lib,source,s,quality,frames,by_scene[(source['id'],s['id'])],audio[source['id']],duration) for s in manifest['scenes']]
        attach_cut_boundaries(scenes)
        board={'schema_version':2,'source_id':source['id'],'source_name':source['name'],'source_sha256':source['sha256'],'scope':SCOPE,'reel_type':classify(source,scenes),'source_folder':source.get('reel_folder'),'processing_route':source.get('processing_route'),'transition_skill':source.get('transition_skill'),'rights':'private-reference-only','production_eligible':False,'named_scenes':sum(s['named_recipe'] for s in scenes),'scenes':scenes}
        base=root/source['id'];base.mkdir(exist_ok=True)
        board['caption']=template_caption(source,scenes,board['reel_type'])
        board['reference_preview']=preview_metadata(base,source)
        write(base/'storyboard.json',board);write(base/'edit-template.json',template(board));atomic_html(base/'storyboard.html',html_board(lib,board,base))
        index.append({'caption':board['caption'],'reference_preview':board['reference_preview'],'reel_type':board['reel_type'],'cuts':sum(bool(s.get('incoming_cut')) for s in scenes),'source_id':source['id'],'name':source['name'],'scenes':len(scenes),'named_scenes':board['named_scenes'],'frame_images':sum(len(s['source_images']) for s in scenes),'reference_links':sum(len(rs) for s in scenes for rs in s['asset_references'].values()),'cover':scenes[0]['source_images'][0]['image'] if scenes else None,'storyboard':f"{source['id']}/storyboard.html",'template':f"{source['id']}/edit-template.json"})
    themes=theme_index(root,index)
    summary={'reel_type_groups':len(themes['groups']),'status':'drafts-generated-review-required','videos':len(index),'cut_boundaries':sum(x['cuts'] for x in index),'scenes':sum(x['scenes'] for x in index),'named_scenes':sum(x['named_scenes'] for x in index),'frame_images':sum(x['frame_images'] for x in index),'reference_links':sum(x['reference_links'] for x in index),'templates':len(index),'index':ROOT_NAME+'/index.html','approved':0}
    write(root/'index.json',{'summary':summary,'videos':index})
    h=head('StyleMyVideo — reference storyboards')+f'<nav><a href="templates.html">Playable reel templates</a></nav><h1>Video reference storyboards</h1><p>{summary["videos"]} videos · {summary["scenes"]} detected intervals · {summary["cut_boundaries"]} detected boundaries · {summary["templates"]} original-edit planning templates.</p><p>{e(SCOPE)}</p><input id="search" placeholder="Find a video" aria-label="Find a video"><select id="type" aria-label="Filter reel type"><option value="">All reel types</option>' + ''.join(f'<option value="{e(k)}">{e(k)} ({len(v)})</option>' for k,v in themes['groups'].items())+'</select><div class="sources">'
    for x in index:
        h+=f'<article class="source" data-name="{e(x["name"].lower())}" data-types="{e(" ".join(all_types(x["reel_type"])))}">'
        if x['cover']:h+=f'<a href="{e(x["storyboard"])}"><img loading="lazy" src="{e(relative(lib,x["cover"],root))}" alt="Source reference frame"></a>'
        h+=f'<a href="{e(x["storyboard"])}">{e(x["name"])}</a><p>{x["scenes"]} intervals · {x["cuts"]} cuts · {x["named_scenes"]} named</p><p>{e(" · ".join(all_types(x["reel_type"])))}</p><a href="{e(x["template"])}">Original-edit template JSON</a></article>'
    h+='</div><script>function filter(){const q=document.getElementById("search").value.toLowerCase(),t=document.getElementById("type").value;for(const x of document.querySelectorAll(".source"))x.hidden=!x.dataset.name.includes(q)||(t&&!x.dataset.types.split(" ").includes(t))}document.getElementById("search").addEventListener("input",filter);document.getElementById("type").addEventListener("change",filter)</script></body></html>'
    atomic_html(root/'index.html',h)
    # One card / one full-duration preview / one editable template per source.
    h=head('StyleMyVideo — reel templates')+'<nav><a href="index.html">Storyboard evidence</a></nav><h1>Reel templates</h1><p>Private reference previews. Solid silhouettes are replacement-slot candidates, not identity-redaction certification.</p><div class="sources">'
    for v in index:
        pv=v.get('reference_preview') or {}
        h+='<article class="source"><h3>'+e(v['name'])+'</h3>'
        if pv.get('video'):
            url=e(v['source_id']+'/'+pv['video']);h+='<video controls muted loop playsinline preload="metadata" style="width:100%;max-height:320px;background:#111" src="'+url+'"></video><p class="status">Silhouette candidate — unverified</p>'
        else:h+='<p class="status">Reference preview pending</p>'
        h+='<p>'+e(v['caption'])+'</p><a href="'+e(v['storyboard'])+'">Open scene/asset breakdown</a><a href="'+e(v['template'])+'">Editable planning template JSON</a></article>'
    atomic_html(root/'templates.html',h+'</div></body></html>')
    summary['template_gallery']=ROOT_NAME+'/templates.html'
    summary['playable_previews']=sum(bool(v['reference_preview'].get('video')) for v in index)
    write(root/'index.json',{'summary':summary,'videos':index})
    return summary
if __name__=='__main__':print(generate(read(LIB/'catalog.json')))
