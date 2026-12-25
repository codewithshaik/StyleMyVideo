"""Build a private, local read-only native-source review queue and validate candidate pixels."""
import collections
import json
import os
from pathlib import Path
from PIL import Image
from video_asset_usage import LIB,read,write
from video_asset_gate import technical

def source_roi(lib,r,q):
    frame=r.get('edge_v3',{}).get('source_frame_path') if q.get('seed_kind')=='edge-v3-visible-alpha' else r.get('refinement_v2',{}).get('source_frame_path')
    if not frame:raise ValueError('missing original source frame')
    coords=q.get('source_coordinates',{})
    with Image.open(lib/frame) as im:
        source=im.convert('RGB').crop(coords['source_bbox'])
    if coords.get('local_crop_bbox'):source=source.crop(coords['local_crop_bbox'])
    return source,frame

def run(lib=LIB):
    c=read(lib/'catalog.json');out=lib/'90_review_queue'/'native-candidate-review';out.mkdir(exist_ok=True)
    rows=[];counts=collections.Counter()
    targets=[r for r in c['records'] if r.get('edge_quality_v4',{}).get('status')=='awaiting-visual-review']
    for n,r in enumerate(targets,1):
        q=r['edge_quality_v4'];key=r['id'];sourcefile=out/(key+'-source.png')
        row={'id':key,'name':r['reference_name'],'category':r['category'],'source':r.get('source_name'),'time':r.get('refinement_v2',{}).get('source_time',r.get('source_time')),'status':'awaiting-visual-review','reason':q.get('reason'),'when':r.get('when_to_use'),'note':r.get('native_screening',{}).get('note',r.get('semantic_screening',''))}
        try:
            source,frame=source_roi(lib,r,q)
            with Image.open(lib/q['candidate_path']) as f:rgba=f.copy()
            check=technical(rgba,source)
            qhd=next(a for a in r['artifacts'] if a['kind']=='edge-quality-v4-QHD-candidate')
            with Image.open(lib/qhd['path']) as f:
                qhd_dims=list(f.size)
                qhd_ok=f.mode=='RGBA' and max(f.size)<=2560 and min(f.size)<=1440
            source.save(sourcefile,compress_level=1)
            row.update(source_roi=sourcefile.name,candidate=os.path.relpath(lib/q['candidate_path'],out),qhd=os.path.relpath(lib/qhd['path'],out),dimensions=list(rgba.size),qhd_dimensions=qhd_dims,integrity='pass' if check['passed'] and qhd_ok else 'fail',errors=check['errors']+([] if qhd_ok else ['QHD dimension/alpha mismatch']),original_frame=os.path.relpath(lib/frame,out))
        except (ValueError,OSError,KeyError,StopIteration) as e:row.update(integrity='fail',errors=[str(e)])
        counts[row['integrity']]+=1;rows.append(row)
        if n%50==0:
            write(out/'progress.json',{'processed':n,'total':len(targets),'counts':dict(counts),'status':'running'})
            print(f'{n}/{len(targets)} native evidence records validated',flush=True)
    write(out/'progress.json',{'processed':len(rows),'total':len(targets),'counts':dict(counts),'status':'complete','scope':'pixel integrity and review preparation, not visual approval'})
    write(out/'index.json',rows)
    # Inline data to support direct file:// access without a server, all images local.
    data=json.dumps(rows,ensure_ascii=False).replace('<','\\u003c')
    html='''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>StyleMyVideo — Native quality review</title><style>
:root{color-scheme:dark;font:14px system-ui;background:#101114;color:#eee}body{margin:0;max-width:1480px;padding:24px;margin:auto}h1{font-size:24px;margin:0 0 8px}p{color:#a9adb7}header{position:sticky;top:0;background:#101114;padding:14px 0;z-index:2}input,select,button{font:inherit;background:#20232a;color:#eee;border:1px solid #3c4049;border-radius:7px;padding:10px}button{cursor:pointer}button:disabled{opacity:.35;cursor:default}.filters{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.filters input{flex:1;min-width:160px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(350px,1fr));gap:14px}.card{background:#181b21;border:1px solid #30343c;padding:13px;border-radius:8px;min-width:0}.card h2{font-size:16px;margin:0 0 6px;overflow-wrap:anywhere}.meta{font-size:12px;color:#a7afba}.preview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:12px 0}.preview figure{margin:0;min-width:0}.preview a{display:flex;height:170px;align-items:center;justify-content:center;overflow:hidden}.preview img{max-width:100%;max-height:100%;object-fit:contain}.light{background:#f0f0f0}.dark{background:#24262d}.source{background:#101114}figcaption{font-size:11px;color:#a7afba;margin-top:4px}.ok{color:#6ade9c}.fail{color:#ff767c}.links{display:flex;gap:10px;flex-wrap:wrap}.links a{color:#9db9ff}.note{font-size:12px;color:#b7bdc8;min-height:2em}.pagination{display:flex;align-items:center;justify-content:center;gap:12px;margin:16px}
</style></head><body><h1>Native candidate review</h1><p>Private reference library. Pixel integrity is not visual quality approval. Click any image to inspect native pixels; QHD opens the existing resampled candidate.</p><header><div class="filters"><input id="query" type="search" placeholder="Search name, source or category" aria-label="Search"><select id="category" aria-label="Category"><option value="">All categories</option></select><select id="integrity" aria-label="Technical integrity"><option value="">All integrity results</option><option value="pass">Pixel integrity pass</option><option value="fail">Needs correction</option></select><span id="summary"></span></div></header><main class="grid" id="grid"></main><div class="pagination"><button id="prev">Previous</button><span id="page"></span><button id="next">Next</button></div><script>
const rows=DATA;let page=0;const size=18;const $=id=>document.getElementById(id);
for(const name of [...new Set(rows.map(r=>r.category))].sort()){$('category').add(new Option(name,name));}
function element(tag,txt,cls){const el=document.createElement(tag);if(txt!=null)el.textContent=txt;if(cls)el.className=cls;return el}
function preview(path,label,cls){const fig=element('figure');if(path){const a=element('a',null,cls);a.href=path;a.target='_blank';a.rel='noopener';const img=element('img');img.src=path;img.alt=label;img.loading='lazy';a.append(img);fig.append(a)}fig.append(element('figcaption',label));return fig}
function render(){const q=$('query').value.toLowerCase().trim(),cat=$('category').value,int=$('integrity').value;const filtered=rows.filter(r=>(!cat||r.category===cat)&&(!int||r.integrity===int)&&[r.name,r.source,r.category,r.id].join(' ').toLowerCase().includes(q));const pages=Math.max(1,Math.ceil(filtered.length/size));page=Math.min(page,pages-1);$('summary').textContent=filtered.length+' / '+rows.length+' candidates';$('grid').replaceChildren();for(const r of filtered.slice(page*size,(page+1)*size)){const card=element('article',null,'card');card.append(element('h2',r.name),element('div',r.category+' • '+(r.source||r.id)+' • '+(r.time??'unknown')+'s','meta'),element('p',r.integrity==='pass'?'Pixel integrity passed — visual review still required':'Integrity error — '+(r.errors||[]).join('; '),r.integrity==='pass'?'ok':'fail'));const p=element('div',null,'preview');p.append(preview(r.source_roi,'Source ROI','source'),preview(r.candidate,'Light matte','light'),preview(r.candidate,'Dark matte','dark'));card.append(p,element('p',r.note||r.reason,'note'));const links=element('div',null,'links');for(const [label,path] of [['Original frame',r.original_frame],['QHD RGBA',r.qhd]]){if(path){const a=element('a',label);a.href=path;a.target='_blank';a.rel='noopener';links.append(a)}}card.append(links,element('p',r.when,'note'));$('grid').append(card)}$('page').textContent=(page+1)+' / '+pages;$('prev').disabled=page===0;$('next').disabled=page>=pages-1}
for(const id of ['query','category','integrity'])$(id).addEventListener('input',()=>{page=0;render()});$('prev').onclick=()=>{page--;render();window.scrollTo(0,0)};$('next').onclick=()=>{page++;render();window.scrollTo(0,0)};render();
</script></body></html>'''.replace('const rows=DATA;','const rows='+data+';')
    (out/'review.html').write_text(html)
    print('Native review prepared:',dict(counts),flush=True)
if __name__=='__main__':run()
