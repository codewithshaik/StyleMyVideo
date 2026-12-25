# StyleMyVideo master video asset extraction rules

These rules govern every reference-video batch. Apply before extracting, naming, classifying or reusing any asset. Do not assume a composite foreground mask has isolated every element. Preserve original footage and frame/timestamp evidence; never overwrite inputs. Reference footage is private and not rights-cleared for public reuse by default.

## Current scope override — automatic reference-library delivery

Manual identification/ROI annotation, independent motion-graphics separation, and manual visual approval are optional follow-up work, not required before delivering a reference batch. Do not schedule manual review passes by default. Use existing automatic OCR, saliency masks, same-shot retry/refinement, source-frame evidence, categorization and technical gate. Preserve all existing candidate and rejected evidence, do not invent missing parts, and do not claim every object or graphic is isolated. Only independently verified, rights-cleared media may be classified production-ready; the existing technical classifications and reference-only safeguards remain in force. Where older revisions below specify exhaustive manual extraction or visual review, those provisions apply only to an explicit production-asset request, not automatic reference delivery.

## One master library

Use `out/video-intelligence/asset-library/` as the single private library root, not a folder per video. Every category below contains one stable ID folder per isolated asset, style or motion pattern. Keep source-separated originals and full-frame maps in `00_sources/<source-id>/`; link to them instead of repeatedly copying near-identical frames. All assets across future batches share the same taxonomy and catalog.

| Folder | Contains | Do not confuse with |
|---|---|---|
| `01_characters` | People, animated characters, silhouettes, portraits, tracked subject sequences, alpha mattes | Generic foreground masks or physical props |
| `02_objects` | Real-world/static/3D objects and props, e.g. phone, desk, chair, astronaut helmet, trophy | Motion graphics, UI, animated type |
| `03_motion_graphics` | Designed visual overlays, animated shapes, particles, rings, HUD, icons, arrows, animated cards, composited 3D graphics | Physical props or subtitle text |
| `04_designs` | Posters, layout references, editorial cards, device mockup layouts, branding, graphic design compositions | Raw cropped screenshots claimed as clean layered designs |
| `05_subtitle_styles` | Isolated visible text/glyph candidates, visual style, typography, caption placement, subtitle animation and word timing | Speech transcript or generic headline; use cross-links if text has multiple roles |
| `06_backgrounds` | Studio stages, environments, textures, gradients, lighting/background plates, visible areas with masks, synthesized clean plates | Occluded content claimed as recovered original |
| `07_colors` | Sampled palettes, gradients, color-grade references, contrast/lighting profiles and original color evidence | Invented LUTs or exact colors inferred without measurement |
| `08_animations` | Motion paths, keyframe/easing curves, camera moves, transforms, opacity/reveal, depth/occlusion, subject movement | A single static frame pretending to be an animation |
| `09_transitions` | Cut/transition patterns, start/peak/end frame ranges, direction, duration, linked motion and SFX | A standalone graphic or ordinary subject movement |
| `10_audio` | Speech/transcripts, music and SFX references, beats, onsets, silence, verified timing | Unlicensed music or SFX cleared for public use |
| `11_edit_references` | Scene edit recipes with ordered layers, timing, purpose, source evidence, suggested tool/effect and alternate original implementations | Exact copied footage or reusable assets without rights clearance |
| `90_review_queue` | Incomplete masks, mixed/composited objects, uncertain OCR, ambiguous categories, unresolved rights, failed QA | Production-ready assets |

Examples: an animated phone graphic is stored once under motion graphics with a linked animation record; a physical phone held by a person belongs under objects. A person plus chair plus title in one saliency mask remains in review until independently separated. A subtitle style gets its own style record even when the text is only a few words. Avoid duplicate binary files; cross-link record IDs when a component has multiple roles.

## Asset identity and file layout

Use a descriptive stable ID: `<category>-<source-sha-prefix>-<scene>-<track-or-style>` and a human-readable reference name such as `blue-neon-extruded-headline`, `red-spotlight-chair-subject`, `glass-ui-card-float`, `word-pop-bold-yellow`. Never use generic `asset1` names as the only identifier. Stable IDs must not change when display names evolve. Each asset folder can contain:

- `original/`: source-resolution PNG/RGBA, crop or numbered frame sequence; original time map and source reference.
- `mask/`: separate alpha mattes and silhouettes, with per-frame mapping and confidence; do not overwrite original pixels.
- `enhanced/`: optional 4K/UHD variants, model/version/method and dimensions. Full-frame 2160×3840 vertical or 3840×2160 landscape; isolated assets preserve aspect ratio and transparency. Name standard resampling explicitly; do not label it AI super-resolution.
- `preview/`: lightweight visual proof and, for motion, a preview animation/video where valid.
- `motion.json`: frame-exact start/end, keyframes, transforms, tracked identity, easing, animation direction, layering/occlusion and triggers (only if measured or explicitly inferred).
- `asset.json`: one structured metadata record for the master catalog. Required fields: stable ID, reference name, primary category, secondary tags, source file/hash, clip/scene ID, frame/PTS range, bounding box/crop transform, original resolution/FPS, actual artifact paths/dimensions/alpha, model/method/checkpoint/version, confidence, provenance, rights, QA state/notes, `when_to_use`, `how_to_use`, `when_to_avoid`, suggested placement/depth, supported editor effect/primitive if verified, and cross-linked IDs. Mark missing fields unknown; never fabricate them.

## Extraction rules

1. Decode all source frames at original timing; index actual PTS, scene boundaries, duplicate groups and original audio. Preserve full-frame sequence even if semantic analysis is sampled. Do not silently substitute the first detected scene for the entire clip.
2. Identify every visible component per scene; separate characters from physical objects and designed graphics. Assign track IDs only after tracking evidence. Capture graphics separately from the objects even when overlaid or in front of the person. If composited pixels cannot be separated cleanly, preserve a reference crop, mark review-needed and document an original design recipe rather than inventing exact layers.
3. Save true transparency separately from background. Backplates may have transparent holes; inpainting must be labeled synthetic and never treated as exact hidden source content. Preserve clean alpha edges and flag color spill, ghosting and occluded regions.
4. For motion/animation, analyze a range of frames rather than a screenshot. Store appearance/disappearance frames, position/scale/rotation/opacity over time, direction, speed, easing and triggering cue, including front/back depth, masks, camera movement and whether values were measured or estimated. Link motion patterns back to the separate source graphic/object/background. Keep scene-level edit recipes chronological.
5. Extract subtitle visuals separately from ASR transcription. Record visible text with per-word/line timestamps when measurable, OCR confidence, font family if known (otherwise best-match style as an estimate), weight, case, fill/outline/shadow, size, alignment, normalized position, line breaks, keyword emphasis, safe zones and layering. Analyze entry/exit animations: e.g. pop, blur, slide, type-on, karaoke highlight, per-word reveal, tracking/scale; record actual start/end and duration/keyframes. Record narration timing independently; do not infer spoken words solely from OCR.
6. Extract color palettes from real pixels, note sampling region and source color space; document contrast and lighting characteristics. Isolate distinct gradients/textures where possible; label reconstructed or reference-only. Separate static design from its animated motion data.
7. Record audio events, original timestamps, candidate beat/onset and SFX cues, whether tied to word, cut or motion. Keep source audio private. Do not assume copyright clearance.
8. QA: inspect masks on representative frames and transitions, test temporal continuity and readability, check actual PNG alpha/resolution, validate JSON references and timeline ordering. Use `candidate`, `review-needed`, `verified`, `rejected` or `blocked` status; only verified assets with appropriate rights can enter a production library. An automated extraction with no numerical errors is not visual QA.

## Transition breakdown — `09_transitions`

For every cut or scene change, distinguish the actual edit boundary from before/after graphic animation and camera movement. Analyze a dense window covering the outgoing shot, change, incoming shot and settling period; inspect consecutive frames at native PTS. Store a contact sheet of start, intermediate/peak, cut/reveal and end/settle views, plus a short preview when allowed. Detect hard cut, dissolve, dip/flash, motion match, masked reveal, whip pan, zoom/push/pull, spin, blur, wipe, glitch, morph, split/composite and combinations; mark uncertain or unknown patterns instead of forcing a label.

Save `transition.json` (or a transition record in `asset.json`) containing:
- Source and both scene/clip IDs; start, boundary/peak, end frame and seconds; duration, FPS/timebase, handles before/after, evidence frame paths.
- Reference name, family and ordered operations, e.g. outgoing zoom/blur → reveal at cut → incoming settle. Record direction, spatial anchor, crop/scale, translation, rotation, opacity, blur, flash/color, masks/wipe direction, motion blur, easing and measured/estimated keyframes; distinguish screen motion from camera and object motion.
- Incoming/outgoing content compatibility (matching position, movement, pose or color); caption/graphic layer continuity; cuts relative to speech, beat/onset or SFX with confidence. Record trigger offset, not a fabricated music cue.
- When to use, when to avoid, suitable clip duration/aspect, safe-zone and readable text constraints, verified StyleMyVideo primitive or original recreation recipe with editable parameters. Keep unknown parameters explicit.

## Floating 3D text / depth-aware typography — `05_subtitle_styles`, `03_motion_graphics` and `08_animations`

Identify text that behaves like spatial typography rather than a flat subtitle: perspective lettering, extruded chrome, curved text, orbiting front/back words, text behind a subject, wall text, floating titles and cards. Save one typography/design record, one linked motion record and separate masks or reference crops when available. Keep the original flattened source as evidence; never claim a recoverable editable 3D mesh, exact original font or true camera parameters unless supplied by the source.

For each text element/track save the following in `asset.json` and `motion.json`:
- Text content, role (caption/headline/graphic), word/character group, visible duration, OCR confidence, font match or estimated style, weight, case, letter spacing, line height, alignment, screen-space bounding boxes and placement, safe zone.
- 3D/2.5D appearance: plane/perspective, apparent pitch/yaw/roll, vanishing point, depth/extrusion thickness estimate, bevel, front/side material and color, gradient/chrome/reflections, opacity, highlights, shadows, glow, blur, and light direction estimates.
- Per-frame/keyframe transforms: normalized screen x/y, estimated relative z/depth (not absolute world-space), scale, apparent rotation about x/y/z, opacity, perspective/skew, orbit center/radius/phase, path type, direction, speed and easing. Track camera motion separately; note when camera motion and object motion cannot be disambiguated.
- Front/back occlusion state per interval and ordering relative to subject, other graphics and backdrop; separate occlusion masks and original evidence where possible. For rings/text orbiting a person, split the rear arc and front arc and use the subject matte between them.
- Entrance, hold/motion loop, word reveal, exit and transition linkage; timestamps for word/beat/cut triggers and whether they were measured or inferred. Preserve readable text timing and avoid covering a face unless the design requires it.
- Store a reproducible original design recipe: native editable text, approximate camera/depth and transforms, layered masks, material settings, keyframe timeline; tag each parameter `measured`, `estimated`, or `unknown` with confidence. Record when to use (e.g. focal headline, reveal, cinematic emphasis) and when to avoid (e.g. busy background, long subtitles, weak contrast). Compare recreation against source reference at matched timestamps, not just a single still.

## Single living library document

`out/video-intelligence/asset-library/MASTER-LIBRARY.md` is the human-readable inventory for all batches. Every saved asset must have an entry or a linked grouped sequence with a stable ID, reference name, primary category, source timestamp, preview/artifact paths, dimensions, QA/rights status, and specific when-to-use and when-to-avoid guidance. Link objects, motion patterns, subtitle styles, colors, transitions and audio cues together in each scene recipe. Keep extraction counts distinct from verified reusable assets; update the document when new assets are added, corrected or rejected. Machine-readable `catalog.json` and per-asset `asset.json` mirror the inventory so future StyleMyVideo edits can search, select, and apply compatible assets. Preserve reference-only restrictions and use original recreation guidance when source rights are not cleared.


## Revision 2 — transition-safe stills and QHD exports

- Keep every decoded frame and actual PTS for motion analysis. Do not select the midpoint automatically. Rank within the same detected scene using sharpness, contrast, adjacent-frame coherence and boundary distance. Transition candidates shorter than six frames and scenes without an eligible frame must remain transition evidence only. Visually compare alternatives; a sharp frame may be a different graphic state. Use per-component frame and ROI overrides only where visually justified. Never combine unrelated shots to fabricate an apparently complete asset.
- When an object is partly revealed or occluded, inspect preceding and following frames in the same shot, select a complete visible appearance if available, and otherwise mark incomplete. Store the source frame and selection evidence separately from original midpoint records. The QHD target is 1440×2560 portrait / 2560×1440 landscape fit; preserve source aspect ratio, alpha and distinction between Lanczos resampling and AI enhancement. No stretched components or invented hidden details.
- Use box-constrained GrabCut for candidate independent masks, measured OCR box association for candidate text motion, contrast-based glyph extraction only where background evidence supports it, and same-shot multi-frame background pixel agreement. Hidden areas that have no reliable neighboring evidence retain transparency. Reject clipped, mixed or false masks; manually traced contours are approximate. No automatic promotion to production.
- Run scripts/video-intelligence-refine.py against completed sources, then scripts/video-intelligence-text-qa.py; the batch worker now includes both for future runs. Source-specific visual corrections can be supplied in the ignored local review configuration. All extracted third-party frames stay private-reference-only.

## Revision 3 — strict visible-edge review

- Never pass a coarse polygon or opaque ROI as an isolated production asset. Superseded hand-drawn polygon masks are diagnostic-only. Inspect the original at magnification; use point/edge-guided segmentation and dense smooth contours with subpixel anti-aliasing when suitable. Verify outline, cavities/holes, fingers, hair, thin strokes and shadow separation on both light and dark composites.
- Preserve the original RGB where alpha is nonzero; retain a transparent safety margin. Reject stray background, clipped details and edge spill. Test PNG decode, alpha range, border transparency, source pixel coordinate consistency and QHD fit; technical tests are not a guarantee of semantic mask precision.
- An occluded keyboard or character is a visible-only matte, never a complete independently extracted object. Keep a separate explicitly labeled composite if useful. If no adjacent frame reveals concealed parts, record occlusion and leave it unresolved. Do not certify production from pixel accuracy tests alone.

## Revision 4 — mandatory edge gate for every batch

- Run `scripts/video_asset_gate.py` for existing library records and through the batch worker after component and text refinement. Direct organizer, refiner and text-QA runs must also keep the gate current. A completed processing job is not an approved asset.
- For individual characters, props, motion graphics and typography: validate source frame and ROI, RGB fidelity, alpha and transparent margins. If the original ROI is tight, retry on an expanded crop of the same actual frame, using source-image trimap segmentation or bounded connected color growth as appropriate. Preserve thin strokes and cavities; reject oversized silhouette changes, source-frame truncation and prior semantically rejected masks. The source-inspected edge-v3 assets take precedence over automatic seeds. Do not use an expanded transparent border as proof of a complete object.
- Save native-resolution RGBA, aspect-preserving QHD candidate and source coordinates with method and candidate hash; save all rejected or unavailable layers as review evidence. Each candidate receives light/dark visual comparison sheets in `90_review_queue/edge-quality-v4/`. Candidate states are `awaiting-visual-review`, `blocked-retry-required` or `reference-only`. Technical passes never imply semantic identity, full silhouette, occlusion recovery, public-use rights or production approval.
- Every record and every alpha artifact is fail-closed: `production_eligible: false` and no approved asset paths until actual visual review and appropriate rights clearance. Do not use rough masks in editor-ready exports. Background, layout and time-based references require their own applicable review rather than forcing an object matte.


## Revision 5 — evidence-linked usage and semantic observations

- Every catalog regeneration runs the usage generator and writes per-record `when_to_use`, `how_to_use`, `when_to_avoid`, suggested placement, observed timing, linked scene records and limitations to both the catalog and individual asset metadata. Suggested editing instructions are not measured effects.
- Record reviewed representative-frame component groups under the separate category `SEMANTIC-OBSERVATIONS.json` indexes. A source-frame observation is not an isolated asset or evidence that every frame/component was identified. Reuse stable record IDs and invalidate observations if their source frame changes.
- Retry blocked text candidates only on eligible same-shot frames with matching high-confidence OCR observations and actual source pixels. Reject mixed/contaminated alpha even after a technical pass. Do not infer hidden pixels or auto-promote reference material.
- The separate private stdio MCP server (`mcp/private-video-library.js`) provides search, details, status and non-mutating original edit guidance. Keep it out of hosted MCP API routes; the source files never enter production automatically.

## Revision 6 — semantic source ROIs and native comparison

- Annotate actual representative-frame ROIs and preserve the original coordinate transform, source frame, observation ID and attempt ID. Each retry gets an independent record; do not erase prior failed attempts. Use expanded same-source ROIs or bounded contour correction only with evidence.
- Record attempts, rejected masks and blocked reasons in the durable semantic isolation progress file. A retained technical candidate is neither a complete semantic group nor approved for reuse. For foreground segmentation failures, use only verified local engines; log engine failures and do not invent predictions.
- Generate the private native review dashboard with original ROI, light/dark alpha, QHD link and integrity result. Test exact source RGB for nonzero alpha and valid QHD fit. Screen actual native edges, including thin colored spills, partially included effects, holes and occlusion. Reject visual defects regardless of a pixel-integrity pass. Resampling does not add source detail.
- Update the master inventory, individual metadata, review queue and linked semantic observations after every attempt or rejection. Rights clearance and native visual acceptance remain independent gates.

## Revision 7 — bounded high-throughput isolation
- Use measured concurrency (4 CPU workers × 2 threads on the current Mac). Each annotation must name its actual source observation; grouped instances retain member-specific descriptions. Limit engine fallback to compatible local engines, never infer a whole group from one extracted member.
- Every child has bounded timeout/retry and deterministic per-task checkpoints. Single publisher applies the mandatory gate and links metadata. Preserve source RGB, alpha and dimensions; lossless PNG compression level 1 changes file size, not pixel fidelity.
- Use source-color threshold modes only for visually appropriate isolated ink regions; preserve detached visible strokes and holes. Reject background spill and mixed layers in contact-sheet and native QA. Never claim GPU acceleration from provider registration alone.

## Revision 8 — per-video storyboard and reference templates
- For every source, maintain a chronological visual storyboard in `12_storyboards/<source-id>/`, with actual source entry, representative and exit frames (deduplicate identical frame indices), PTS, scene boundaries, named descriptions or explicit unreviewed state. Short unstable intervals remain transition evidence, not finished stills.
- Link canonical asset IDs, category, metadata and appropriate previews for all matched scene references; include suggested build guidance and actual source evidence separately. Never duplicate source binaries or present a rejected mask as an approved component. Link audio timing evidence without playback.
- Save a machine-readable original-edit planning template per video with reference IDs, role-specific empty replacement slots, and unresolved animation, timing, transition and depth. No source pixels or rights-uncleared clips imported into timelines. Update from the catalog after extraction/rejection, and require visual/temporal review before acceptance.

## Reel-type classification — automatic delivery

- Keep reel types separate from the asset taxonomy: styles (paper-cut, talking-speaker, animation, typography, collage, etc.), narrative themes (couple-romance, breakup-heartbreak, etc.) and combined types (couple-paper-cut, breakup-paper-cut). Multi-label tags link one video to multiple types; do not duplicate media.
- Generate the single reel-type index at `12_storyboards/reel-types.json`; gallery filter, storyboard JSON/HTML, and edit-template JSON carry the same evidence-linked candidate tags. Existing and subsequent sources use the same generator. Tags derive from filenames, existing scene/visual observations and OCR; uncertain or absent evidence stays unclassified. Do not infer storyline from music or force a type.


## Playable reel template and replaceable-character preview — 2026-12-25

Each storyboard-required source gets one template card, descriptive caption, full-duration local reference video when rendered, and editable character-replacement slot. Subtitle/background-only sources remain exempt. The preview is silent, 15 fps, solid-black by default (solid-white option), no flashing. Preserve original timing/duration, no raw-source movie fallback. Source frames, asset IDs and cut evidence remain available in the linked private storyboard.
- `scripts/video-reel-placeholder-preview.py --batch` generates local candidate previews, independently resuming by source SHA-256; it does not rerun extraction. The available local saliency and face-cascade engine is not person-specific. It can conceal foreground graphics and miss people/illustrated characters, so label candidate previews unverified and do not claim guaranteed identity redaction. Missing/failed masks produce an opaque frame. Native Apple Vision person segmentation probe failed in the current sandbox; no unsupported backend is claimed.
- Gallery: `out/video-intelligence/asset-library/12_storyboards/templates.html`. Each template JSON includes caption, preview metadata and neutral replacement slot. No original audio or source assets automatically applied to an editor.


### Contour-only placeholder correction
- Never draw circular, elliptical, rectangular or any other geometric head/face covers on a character preview. Solid black (or optional white) is applied only to source-derived foreground contours.
- Use connected weak/strong saliency evidence, small-hole repair and bounded dark-clothing recovery only with bright-backdrop evidence. Face detections audit coverage; they do not generate a drawn mask. Fail closed for incomplete detected faces; do not claim that missed faces or body edges are fully recovered.
- Current preview mask version: `contour-only-v3`. Reject stale pre-correction preview metadata in the gallery and rerender. Automatic samples cannot certify perfect per-pixel contours; overlapping props or graphics may remain inseparable. Preserve original source and all existing asset evidence.
