"""Evidence-bound private reference guidance, with no automatic asset approval."""
import collections
import json
import os
import math
from pathlib import Path

VERSION = 1
ROOT = Path(__file__).resolve().parents[1]
LIB = ROOT / 'out/video-intelligence/asset-library'

def read(path):
    return json.loads(path.read_text())

def write(path, value):
    text = json.dumps(value, indent=2, ensure_ascii=False) + '\n'
    if path.exists() and path.read_text() == text:
        return
    tmp = path.with_name(path.name + '.usage.tmp')
    tmp.write_text(text)
    os.replace(tmp, path)

def folder(r):
    return ('90_review_queue' if r['category'] == 'review_queue' else r['category']) + '/' + r['id']

def artifact(r, kind, lib):
    for a in r.get('artifacts', []):
        if a['kind'] == kind:
            p = lib / a['path']
            if p.is_file():
                return read(p)
    return {}

def number(x):
    return isinstance(x, (int, float)) and math.isfinite(x)

def sec(x):
    return f'{x:.3f}s' if number(x) else 'unknown'

def guidance(r, lib, context, audio_context):
    cat, name = r['category'], r['reference_name']
    ref = r.get('refinement_v2', {})
    observed = {'source_time': ref.get('source_time', r.get('source_time', r.get('time'))),
                'source_frame': ref.get('source_frame', r.get('reference_frame', r.get('frame'))),
                'source_frame_path': ref.get('source_frame_path', r.get('source_frame_path')),
                'scene_start': r.get('start_time'), 'scene_end': r.get('end_time')}
    scene = context.get('11_edit_references', [])
    desc = scene[0].get('description', scene[0]['reference_name']) if scene else 'Scene not semantically reviewed'
    desc = desc if 'unreviewed scene' not in desc.lower() else 'Unreviewed scene'
    when, how, avoid, layer, limitations = '', [], '', '', []
    if cat == '01_characters':
        when = f'For an original speaker/character-focused composition inspired by {name.replace("-", " ")}.'
        how = ['Use the source frame as a pose and framing reference, not as a reusable subject.', 'Choose an authorized subject or original character; inspect full visible silhouette over adjacent frames.', 'Place the subject between the backdrop and foreground graphics; use separate mattes for overlaps.']
        avoid = 'Avoid an isolated character layer if fingers, hair, props or hidden limbs merge into the mask.'
        layer = 'Subject layer; depth relative to graphics unverified.'
    elif cat == '02_objects':
        when = f'For a contextual prop or close-up insert featuring an original alternative to {name.replace("-", " ")}.'
        how = ['Check the chosen ROI and adjacent frames for complete visible outline.', 'Use a separately licensed or original prop, align scale/perspective to the composition and add appropriate contact shadow.', 'Keep the prop distinct from hands, subject and graphic overlays.']
        avoid = 'Avoid clipped or occluded silhouettes, floating contact shadows and unsupported hidden geometry.'
        layer = 'Prop layer; determine foreground/background placement from shot.'
    elif cat == '03_motion_graphics':
        spatial = any(t in name for t in ('extruded','depth','floating','orbit','rings','headline'))
        when = f'For {"a short focal hook or depth-aware reveal" if spatial else "a visual callout, decorative accent or beat emphasis"} using the {name.replace("-", " ")} reference.'
        how = ['Rebuild an original editable graphic using separate shapes, type or cards rather than flattened source pixels.', 'Inspect neighboring frames to find entry, hold and exit; keyframe position, scale and opacity at reviewed cue times.']
        if spatial:
            how += ['For apparent depth, use editable perspective/scale; split front and rear elements around the subject matte. Match occlusion before choosing easing.']
            observed['original_3d_transform'] = 'unknown'
        avoid = 'Avoid long reading passages, face-obscuring graphics and unsupported claims about exact mesh or z-depth.'
        layer = 'Graphic overlay or split rear/front layers; actual z-order requires review.'
    elif cat == '04_designs':
        when = f'For planning an original layout with the composition intent of {name.replace("-", " ")}.'
        how = ['Review subject, headline, negative space, focal hierarchy and palette together.', 'Rebuild independent editable background, original typography and graphic/subject layers; adapt to target aspect ratio.', 'Check placement against caption-safe zones and readable contrast.']
        avoid = 'Avoid copying the source layout as a flattened reusable poster or claiming separate design layers were recovered.'
        layer = 'Composition recipe, not a single reusable layer.'
    elif cat == '05_subtitle_styles':
        motion = artifact(r, 'text-motion-observations', lib)
        observations = motion.get('observations', [])
        box = next((o['bbox_normalized'] for o in observations if o.get('frame') == observed['source_frame'] and 'bbox_normalized' in o), None)
        if box is None and observations:
            box = observations[0].get('bbox_normalized')
        measured = artifact(r, 'measured-text-screen-motion', lib)
        observed.update({'ocr_confidence': r.get('confidence'), 'observed_start': r.get('observed_start_time'), 'observed_end': r.get('observed_end_time'),
                         'observation_count': r.get('observation_count'), 'bbox_normalized_sample': box, 'bbox_pixels_selected': ref.get('bbox_pixels'), 'text_role': r.get('role','unknown'), 'font': r.get('font','unknown'), 'exact_entry_exit': 'unknown',
                         'motion_artifact_available': bool(measured), 'associated_track_count': len(measured.get('tracks',[]))})
        position = 'unknown'
        if box and len(box) == 4:
            cy = (box[1] + box[3])/2
            position = 'upper' if cy < .33 else 'lower' if cy > .66 else 'middle'
        when = f'For exploring {position}-frame short text placement and visual emphasis; confirm whether this OCR region is a caption, headline or graphic.'
        how = [f'Inspect the visible region at {sec(observed["source_time"])}; observed sample span {sec(observed["observed_start"])}–{sec(observed["observed_end"])} is not an exact entrance/exit.',
               'Use new editable text and choose a verified font/style by visual comparison; confirm speech independently before using as subtitles.',
               f'Place the text using the sampled {position} region, then adjust to target safe zones; inspect text-motion evidence before selecting reveal/opacity/scale keyframes.']
        avoid = 'Avoid treating OCR fragments as exact dialogue, a unique style, exact font, exact word timing or a clean glyph mask.'
        layer = f'Editable text; approximately {position} frame; depth/occlusion unknown.'
        limitations += ['OCR samples are not deduplicated verified subtitle styles. Exact text animation and 3D depth are not established.']
    elif cat == '06_backgrounds':
        when = f'For matching the scene atmosphere and backdrop intent: {desc}.'
        how = ['Inspect the visible background and neighboring-frame candidate; note transparent or unknown regions.',
               'Build an original clean plate or use an authorized background. Match lighting and sampled colors, then place independent foreground subject/props above it.',
               'Check scene motion before adding parallax or camera moves.']
        if 'remaining_transparent_pixels' in ref:
            observed['remaining_transparent_pixels'] = ref['remaining_transparent_pixels']
        avoid = 'Avoid using transparent holes as a finished background or claiming unseen pixels were recovered.'
        layer = 'Rear backdrop; moving layers and depth require separate review.'
    elif cat == '07_colors':
        palette = r.get('palette', [])
        observed['palette'] = palette
        colors = ', '.join(p['hex'] for p in palette[:4] if 'hex' in p)
        when = f'For color direction using measured dominant frame samples {colors or "(unavailable)"} in an original scene.'
        how = ['Use measured swatches as a starting palette; assign base, accent and type colors according to target footage.',
               'Apply grading to authorized footage, preserve skin tones and check text contrast; verify on the target display.']
        avoid = 'Avoid presenting quantized whole-frame RGB values as an exact LUT, lighting setup or brand palette.'
        layer = 'Grade and design swatches, not a raster overlay.'
    elif cat == '08_animations':
        data = artifact(r, 'motion-evidence', lib)
        frames = data.get('frames', [])
        fits = [f['affine_estimate'] for f in frames if f.get('affine_estimate',{}).get('inlier_ratio',0) >= .6]
        observed['screen_motion_samples'] = len(frames)
        observed['affine_samples_inlier_0_6'] = len(fits)
        when = f'For planning movement within {sec(observed["scene_start"])}–{sec(observed["scene_end"])} of the source; compare static holds and screen-motion peaks.'
        how = ['Inspect the motion evidence at source timestamps and compare adjoining original frames for actual motion direction.',
               'Create independent editable transform keyframes only after isolating moving subject/graphic from camera motion.',
               'Choose easing and duration based on new edit readability; test at timeline playback speed.']
        avoid = 'Avoid treating global screen-space fit as per-object tracking, exact easing, camera pose or 3D depth.'
        layer = 'Transform track on a reviewed target layer.'
    elif cat == '09_transitions':
        observed.update({k:r.get(k) for k in ('window_start','boundary','window_end','window_duration','outgoing_scene','incoming_scene','transition_family')})
        when = f'For a scene change with a candidate boundary at {sec(r.get("boundary"))}; inspect outgoing and incoming action before choosing a cut or effect.'
        how = [f'Review the before/after evidence window {sec(r.get("window_start"))}–{sec(r.get("window_end"))}, not just the boundary frame.',
               'Match outgoing/incoming direction and anchor; choose an original edit and retain settled clip handles.',
               'Keep captions readable; sync the chosen boundary to narration or authorized timing cues if independently verified.']
        avoid = 'Avoid treating analysis-window length as actual transition duration or automatically assuming a wipe/zoom/dissolve.'
        layer = 'Between adjacent timeline clips; keep separate caption/graphic continuity.'
    elif cat == '10_audio':
        audio = r.get('audio', {})
        onsets = audio.get('onsets_seconds', [])
        observed['onset_count'] = len(onsets)
        observed['first_onset_samples_seconds'] = onsets[:5]
        when = 'For locating possible speech pauses or onset-aligned edit cues; source audio remains private.'
        how = ['Inspect transcript/onset timestamps alongside visual changes; verify actual speech, silence and transient type independently.',
               'Use timing as reference for an original edit with user-authorized audio; do not import reference soundtrack.']
        avoid = 'Avoid treating spectral onsets as verified music beats, exact SFX identities or cleared recording rights.'
        layer = 'Private audio timing reference only.'
    elif cat == '11_edit_references':
        when = f'For composing an original edit inspired by {desc} at {sec(observed["scene_start"])}–{sec(observed["scene_end"])}.'
        how = ['Review linked source frame, backdrop and palette first; identify subject/props and original graphic intent.',
               'Create editable layers in order: backdrop, rear graphics, subject/props, foreground graphics, captions; review actual overlaps.',
               'Review linked animation, OCR, cut windows and audio cue candidates before setting new timeline timing.']
        avoid = 'Avoid copying flattened source footage, assuming all scene components are identified, or applying unreviewed effects.'
        layer = 'Scene-level recipe and linked component inventory.'
    else:
        when = 'For diagnosing uncertain or incomplete component extraction, not for production.'
        how = ['Review source vs candidate on light and dark backgrounds; check adjacent frames for a clearer complete visible silhouette.',
               'Split independently identified elements; retry only where evidence supports it and retain unresolved occlusion.']
        avoid = 'Do not use mixed masks, uncertain components or rejected outputs as isolated editable assets.'
        layer = 'Review only.'
    status = r.get('edge_quality_v4', {}).get('status','unreviewed')
    if status == 'blocked-retry-required':
        limitations += ['Blocked: repair or reject before any visual approval.']
    elif status == 'awaiting-visual-review':
        limitations += ['Technical candidate: inspect source edges and light/dark composites before approval.']
    else:
        limitations += ['Reference only; not an approved isolated layer.']
    links = {k:[i['id'] for i in vals if i['id'] != r['id']] for k, vals in context.items()}
    if cat != '11_edit_references':
        links = {k:v[:3] for k,v in links.items() if v}
    else:
        links = {k:v for k,v in links.items() if v}
    if audio_context and cat != '10_audio':
        links['10_audio_source_context'] = [x['id'] for x in audio_context]
    return {'version': VERSION, 'basis':'Evidence-linked original editing suggestion; not a measured or approved effect.',
            'when_to_use': when,'how_to_use':how,'when_to_avoid':avoid,'suggested_layer':layer,
            'timing':observed,'scene_description':desc,'related_records':links,'limitations':limitations,
            'rights':'Private analysis only; create original or use authorized material. No production approval.'}

def enrich_catalog(catalog, lib=LIB):
    grouped = collections.defaultdict(lambda: collections.defaultdict(list))
    audios = collections.defaultdict(list)
    for r in catalog['records']:
        grouped[r['source_id'],r.get('scene')][r['category']].append(r)
        if r['category'] == '10_audio':
            audios[r['source_id']].append(r)
    for r in catalog['records']:
        g = guidance(r,lib,grouped[r['source_id'],r.get('scene')],audios[r['source_id']])
        if 'legacy_usage' not in r:
            r['legacy_usage'] = {k:r.get(k) for k in ('when_to_use','when_to_avoid')}
        r.update({k:g[k] for k in ('when_to_use','how_to_use','when_to_avoid')})
        r['usage_guidance'] = g
        path = lib/folder(r)/'asset.json'
        if not path.is_file():
            raise FileNotFoundError(path)
        write(path,r)
    catalog['usage_documentation'] = {'version':VERSION,'records':len(catalog['records']),
        'complete_fields':sum(bool(r.get('how_to_use') and r.get('when_to_use') and r.get('when_to_avoid')) for r in catalog['records']),
        'scope':'Generated evidence-linked editing guidance; semantic review, exact timing, visual QA and rights approval are independent.'}
    return catalog

def main():
    from importlib import import_module
    organizer = import_module('video-intelligence-organize')
    c = read(LIB/'catalog.json')
    organizer.save_catalog(c)
    print(json.dumps(c['usage_documentation']))
if __name__ == '__main__':
    main()
