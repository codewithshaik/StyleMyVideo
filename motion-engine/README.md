# motion-engine

One Remotion core that renders many short-form styles as **presets**. Build spec: StyleMyVideo "Motion Graphics Engine — Build Spec & Master Prompt" (2026-12-21).

```
manifest.json ─► analyse ─► choose style ─► search asset library ─► timeline.json ─► Remotion (React + Three.js) ─► MP4 per aspect ratio
                 speech (Whisper / script / lyrics), beats + energy (librosa), subject matte + head anchor (MediaPipe),
                 scene cuts (ffmpeg scdet), tracked point (OpenCV), tone + loud moments
```

## The 15 presets (all `ready`)

| Preset | Needs | Primitives |
|---|---|---|
| word-behind-head | video | Caption, SubjectLayer |
| real-estate-bounce | photos + voice-over | ImageLayer, Caption bounce, GlassRibbon |
| 3d-text-around-speaker | video | Text3D orbit (back/front halves around the cutout) |
| 3d-real-estate-flythrough | photos | Text3D flythrough, Infographic |
| real-estate-tracked-3d-text | video + trackPoint | Text3D tracked (OpenCV point tracking) |
| ribbon-talking-head | video | GlassRibbon lower third / CTA, Caption |
| ai-ad-reels-pro | photos or video | Infographic counters, Caption, Overlay, Sticker CTA |
| real-estate-glow-caption | photos + voice-over | Caption glow, light leak |
| real-estate-dynamic-caption | photos + voice-over | Caption tracked/ribbon mix |
| elegant-flow (9:16, 1:1, 16:9) | video | Caption, Infographic bars |
| podcast-editorial-16x9 | 2+ speakers | Speaker switching from mic energy, name tags |
| beat-cut-vlog-lyrics | clips + music (+ .lrc) | BeatCut, lyric captions |
| vox-style-collage | photos + voice-over | CollagePaper newsprint, MarkerText |
| christmas-paper-collage | photos + music | CollagePaper christmas, snow, MarkerText |
| studio-kinetic (`theme`: neon-blue, studio-red, burgundy) | video (+ photos, music) | Studio: stage, glow word behind the head, select box, inserts, cards, drain/halftone/pixel transitions, end card. Style sheet: [templates/studio-kinetic/style-sheet.md](templates/studio-kinetic/style-sheet.md), skill: [templates/studio-kinetic/SKILL.md](templates/studio-kinetic/SKILL.md) |

`"preset": "auto"` picks one from the inputs and the transcript's tone. SFX (whoosh, impact, pop, riser…) are pulled from the CC0 part of the asset library and synced to cuts and emphasis words.

## Effects and film grades (on top of any style)

`motion_list_effects` / `listEffects()` lists them. Add them in the manifest (`"effects": [{"effect": "vertigo", "at": 2, "duration": 2.5}]`,
`"grade": "dune"`) or to a built timeline with `addEffects()`.

- **Camera:** orbit, zoom-through, digital-zoom, vertigo (dolly zoom), pull-back, rack-focus (with bokeh), depth-scatter, blackout, spotlight, shake.
  Camera moves change how footage is drawn per role, so the background and the cut-out subject move differently (parallax, dolly zoom, focus).
- **Compositing:** green-screen (`"chromaKey": "#00ff00"` keys with ffmpeg; otherwise AI matte), frame-break, phone, video-wall, ui-world, clone, shatter, before-after, freeze-sticker.
- **Typography:** headline-wall, sticky (follows the head), doodle (line boil), paper-cut, glass-type, stack, scene-text, serif-flow, cover-story, comments, chips, prompt-box, checklist, chart-grow.
- **20 film grades** (`grade:<id>`): blade-runner-2049, la-la-land, the-godfather, the-revenant, the-matrix, dune, traffic, joker, mad-max-fury-road, amelie, her,
  moonlight, barbie, grand-budapest-hotel, wizard-of-oz, saving-private-ryan, drive, the-lighthouse, sin-city, chungking-express.
  Each is an original colour recipe (curves, split-tone, saturation, grain, vignette) in `src/primitives/grades.tsx`; no film frames or LUTs are copied.

`npx tsx scripts/effects-gallery.ts` renders every effect and grade on real footage, one labelled segment each, for review.

## One prompt, sync and QA (MCP)

`npm run mcp` starts a local stdio MCP server (`motion-engine`). Tools: `motion_make_video` (one prompt to a checked video),
`motion_plan_from_prompt`, `motion_list_styles`, `motion_list_effects`, `motion_create_job`, `motion_analyze_job`, `motion_get_timeline`,
`motion_patch_timeline`, `motion_add_effects`, `motion_render_job`, `motion_check_job`. The same functions are in `src/api.ts` for code.

- **Beat sync:** beats are tracked on the low band and snapped to the real transient (`scripts/py/beats.py`); on a known 120 BPM grid the mean error is 3.5 ms.
- **Sound effects** are mixed after render with ffmpeg at millisecond precision; hits land on their attack, whooshes and risers on their peak.
- **Check:** `motion_check_job` measures each cut's picture change and the nearest sound onset (must be within 1 frame and 25 ms), and loudness (−14 ±1.5 LUFS, peak under −1 dBTP), and makes a contact sheet.
- **Head tracking:** BlazeFace face track per frame with forward+backward One-Euro smoothing; text and graphics with `anchor: head` follow it.

## Run a job

```bash
npm install
mkdir -p jobs/my-clip && cp jobs/example-word-behind-head/manifest.json jobs/my-clip/   # edit id + video path
npm run build-job -- --job=my-clip                    # all ratios in the manifest
npm run build-job -- --job=my-clip --ratios=9x16,16x9 --frames=0-90
npm run build-job -- --job=my-clip --no-render        # analysis + timeline only
```

Analysis is cached in `jobs/<id>/analysis/`. `jobs/<id>/timeline.json` is the single source of truth: edit it by hand and re-run, it is kept unless you pass `--rebuild` (or `--force`, which also redoes analysis). Output lands in `jobs/<id>/out/`.

`npm run studio` previews the `Demo-*` / `DemoAd-*` compositions, which need no job.

### Manifest fields

`id`, `preset` (id or `auto`), `video`, `audio` (voice-over), `music`, `musicVolume`, `script` (fixes Whisper spelling; one line per beat for collage styles), `timedWords`, `lyrics` (.lrc), `photos` (list or folder), `clips`, `speakers` [{id, name, video, audio?}], `trackPoint` {x, y, t}, `title`, `subtitle`, `cta`, `data` [{label, value, prefix?, suffix?, icon?}], `aspectRatios`, `fps`, `duration`, `language`, `whisperModel`, `sfx` (false to turn off), `params` (preset overrides).

## Batch and cloud rendering

```bash
npm run batch -- --jobs=a,b,c --parallel=2      # analysis one by one, renders 2 at a time, jobs/batch-report.json
npm run batch -- --all
npm run lambda -- deploy --region=us-east-1 --confirm   # Remotion Lambda: needs AWS credentials, bills your AWS account
npm run lambda -- render --job=a --function=<name> --ratios=9x16,16x9 --confirm
```

Without `--confirm` the Lambda script is a dry run. It has not been deployed.

## End-to-end test

```bash
npm run test:media   # CC0 / public-domain photos from Wikimedia Commons + a synthesised beat
npm run test:jobs    # one jobs/test-<preset> per preset (uses two talking-head clips; set FOOTAGE_A / FOOTAGE_B)
npm run test:e2e     # renders the first 4 s of every test job
```

## Layout

| Path | What |
|---|---|
| `src/scene-graph/` | `SceneGraph` types, `SceneGraphPlayer` (layer → primitive), `framing` (cover-fit that keeps the head in view in every ratio) |
| `src/primitives/` | `WordTimeline`, `Caption` (bounce, glow, tracked, ribbon, ring), `SubjectLayer`, `ImageLayer`, `Text3D` (R3F: static, orbit, flythrough, tracked), `GlassRibbon`, `Infographic` (counter, bar, icon-reveal), `BeatCut`, `CollagePaper` + `MarkerText`, `Overlay` (grain, light-leak, particles, snow, flash, vignette, glitch, sprites, lights), `Sticker` |
| `src/presets/` | One config per style (14), `helpers.ts`, `subtitle-styles.ts` (50 named caption styles) |
| `src/pipeline/analyze/` | `media.ts` (proxies, photos, audio), `transcribe.ts` (Whisper, timed words, LRC), `segment.ts` + `scripts/py/segment.py`, `audio.ts` (librosa beats/energy via `beats.py`, scene cuts, tone, emphasis, OpenCV tracking via `track.py`) |
| `src/pipeline/build-scene-graph.ts` | Manifest v2, script alignment, auto style pick, speaker turns, timeline build |
| `src/pipeline/run-job.ts` / `batch.ts` / `lambda.ts` / `render.ts` / `library.ts` | CLI, batch queue, Remotion Lambda, renderer, asset-library lookups |
| `src/compositions/Root.tsx` | `Job-9x16`, `Job-1x1`, `Job-16x9`, `Job-4x3` (+ `Demo-*`) |
| `assets/` | Asset library, see `assets/README.md` and `LICENSES.md` |

## Machine requirements

- Node 20+, ffmpeg/ffprobe on PATH.
- Whisper CLI (`uv tool install openai-whisper`, Python 3.12) or set `WHISPER_BIN`.
- Python venv: `uv venv -p 3.12 ~/AIVideoTools/mediapipe-env && VIRTUAL_ENV=~/AIVideoTools/mediapipe-env uv pip install mediapipe opencv-python-headless numpy librosa soundfile`, or set `MEDIAPIPE_PYTHON`. Model defaults to `../public/vision/person.tflite`; override with `MATTE_MODEL`.
- Rendering uses system Google Chrome when present (`src/browser.ts`, override with `REMOTION_BROWSER`): Remotion's bundled headless shell hung at "Waiting for root component" on this Mac.

## Tested

`npm test` (11 unit tests), `npm run typecheck`, the C5949 job in all four ratios, and `npm run test:e2e` across all 14 presets (see `jobs/batch-report.json` after a run).

## Known limits

- Matte: the MediaPipe selfie model is tiled 3× and guided-filtered; edges are soft on hair. An MIT/Apache matting model (e.g. BiRefNet) can drop into `segment.py`.
- Speaker switching follows mic loudness, so it works best with one mic per speaker.
- Tone detection is keyword based.

## Motion design rules applied

From the Motion Design skill Shaik shared (2026-12-21):

- Calm and editorial text (podcast, ribbon talking head, subtitle style `*-blur-rise`) fades each word up from blurred to sharp with a small rise, 0.07 s stagger, a soft lower-half gradient, and no bounce or scale pop. Viral styles keep their bounce on purpose.
- Sound: a repeated SFX never plays identically (small pitch and level changes), "ding" requests play a soft pop instead, and every output is loudness-normalised to −14 LUFS with a −1.5 dB true-peak ceiling.
- Review: `npm run review -- out.mp4` tiles frames every 0.5 s into one sheet and prints LUFS and true peak, so transitions get checked, not just the holds.
- Infographic numbers come only from the manifest's `data`, never invented, matching the skill's "no invented stats" rule.
