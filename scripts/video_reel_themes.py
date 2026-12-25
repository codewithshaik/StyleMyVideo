"""Fast, evidence-based reel tags. No inference service, media copying or approval."""
import re
from collections import defaultdict
from pathlib import Path
from video_asset_usage import read,write

STYLES={
 'motion-graphics':r'motion[ -]graphics|kinetic graphics',
 'transition-tutorial':r'edit styles|transition tutorial',
 'paper-cut':r'paper[ -]?cut|torn[ -]paper|scrapbook|paper[ -]texture|cut[ -]paper|paper collage|style[ -]paper|paper cards',
 'talking-speaker':r'character speaking|\bspeaker\b|talking[ -]head|\bpresenter\b|\binterview\b|podcast',
 'animation':r'\banimated\b|\banimation\b|cartoon|illustrated|floating rings|floating graphic',
 'kinetic-typography':r'kinetic|oversized (?:rear )?(?:headline|typography|type)|bold (?:blue and white )?hook|animated text',
 'editorial-poster':r'editorial|\bposter\b|style[ -]poster|style[ -]museum',
 'collage':r'\bcollage\b|montage|scrapbook|torn[ -]paper',
 'product-reel':r'product poster|product showcase|coffee product|product ad',
 'tutorial-explainer':r'\btutorial\b|\bexplainer\b|editor demo|editor demonstration|style[ -]live|step.by.step',
 'cinematic':r'cinematic|\bfilm look\b',
 'surreal-dreamscape':r'dreamscape|surreal|dreamcore',
 'screen-demo':r'editor demo|editor demonstration|screen recording|style[ -]screens',
 'infographic':r'infographic|\bchart\b|diagram|data visualization',
}
TOPICS={
 'investigation':r'\binvestigation\b|investigative documentary',
 'couple-romance':r'\bcouple\b|\bromance\b|romantic relationship|\bboyfriend\b|\bgirlfriend\b|love story',
 'breakup-heartbreak':r'\bbreak[ -]?up\b|\bheartbreak\b|\bheartbroken\b|ex[ -](?:boyfriend|girlfriend)|broken heart',
 'motivation-self-growth':r'self[ -]growth|self[ -]improvement|\bmotivation\b|self discipline',
 'business-marketing':r'\bmarketing\b|\bbusiness\b|customer infographic|brand strategy|\bentrepreneur\b',
 'education-explainer':r'\btutorial\b|\bexplainer\b|how to edit|editor demonstration',
 'technology-ai':r'artificial intelligence|\bAI tools\b|code-line|\bsoftware\b',
 'lifestyle':r'\blifestyle\b|daily routine|day in the life',
 'food-coffee':r'\bcoffee\b|\bcafe\b|\bcafé\b|\bfood\b',
 'travel-nature':r'travel reel|nature reel|mountain landscape|winter railway',
 'fashion-beauty':r'fashion reel|beauty tutorial|skincare routine',
}
COMBINATIONS={'couple-paper-cut':('paper-cut','couple-romance'),'breakup-paper-cut':('paper-cut','breakup-heartbreak')}
def classify(source,scenes):
    # Source filename and named observations only; no inference from music or lyrics.
    evidence=[('filename',source['name'].replace('_',' '))]
    if source.get('reel_folder'):evidence.append(('user-folder',source['reel_folder']))
    for s in scenes:
        if s['named_recipe']:evidence.append(('scene:'+str(s['scene_id']),s['title']))
        for group,values in s.get('visible_groups',{}).items():
            if isinstance(values,list):evidence.extend(('scene:'+str(s['scene_id']),str(x)) for x in values)
        for ref in s.get('asset_references',{}).get('05_subtitle_styles',[]):
            # OCR names are evidence, but never assume text is narration/confirmed story.
            name=ref.get('name','')
            if 'ocr-' in name: evidence.append(('ocr:'+ref['id'],name.replace('-',' ')))
    def match(rules,allow_ocr):
        tags=[]
        for tag,regex in rules.items():
            hits=[{'origin':origin,'excerpt':text[:180]} for origin,text in evidence if (allow_ocr or not origin.startswith('ocr:')) and re.search(regex,text,re.I)]
            if hits:tags.append({'type':tag,'status':'candidate','evidence':hits[:5]})
        return tags
    style=match(STYLES,False);topic=match(TOPICS,True)
    ss={t['type'] for t in style};ts={t['type'] for t in topic}
    combined=[name for name,(a,b) in COMBINATIONS.items() if a in ss and b in ts]
    # No invented primary type. Explicitly distinguish insufficient evidence.
    return {'styles':style,'themes':topic,'combined_types':combined,'status':'evidence-derived-candidates' if style or topic else 'unclassified','limitations':'Keyword-based candidates from existing names, scene observations and OCR; no manual review, no confirmed narrative, no classification from soundtrack.'}
def all_types(meta):
    return [t['type'] for t in meta['styles']+meta['themes']]+meta['combined_types'] or ['unclassified']
def theme_index(root,videos):
    groups=defaultdict(list,{k:[] for k in [*STYLES,*TOPICS,*COMBINATIONS,'unclassified']})
    for v in videos:
        for tag in all_types(v['reel_type']):
            groups[tag].append({'source_id':v['source_id'],'name':v['name'],'storyboard':v['storyboard'],'template':v['template']})
    data={'styles':list(STYLES),'themes':list(TOPICS),'combined_types':list(COMBINATIONS),'groups':dict(sorted(groups.items())),'sources':len(videos)}
    write(root/'reel-types.json',data)
    return data
