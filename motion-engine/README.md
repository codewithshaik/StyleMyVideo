# motion-engine

One Remotion core that renders many short-form styles as **presets**. Build spec: StyleMyVideo "Motion Graphics Engine — Build Spec & Master Prompt" (2026-12-21).

```
manifest.json ─► analyze (proxy, Whisper words, MediaPipe matte, head anchor) ─► timeline.json ─► Remotion ─► MP4 per aspect ratio
```

## Run a job

```bash
npm install
mkdir -p jobs/my-clip && cp jobs/example-word-behind-head/manifest.json jobs/my-clip/   # edit id + video path
npm run build-job -- --job=my-clip                    # all ratios in the manifest
npm run build-job -- --job=my-clip --ratios=9x16,16x9 --frames=0-90
npm run build-job -- --job=my-clip --no-render        # analysis + timeline only
```

Analysis is cached in `jobs/<id>/analysis/`. `jobs/<id>/timeline.json` is the single source of truth: edit it by hand and re-run, it is kept unless you pass `--rebuild` (or `--force`, which also redoes analysis). Output lands in `jobs/<id>/out/`.

`npm run studio` previews the `Demo-*` compositions, which need no job.

## Layout

| Path | What |
|---|---|
| `src/scene-graph/` | `SceneGraph` types, `SceneGraphPlayer` (layer → primitive), `framing` (cover-fit that keeps the head in view in every ratio) |
| `src/primitives/` | `WordTimeline`, `Caption` (bounce, glow, tracked, ribbon, ring), `SubjectLayer` / `BackgroundVideo` |
| `src/presets/` | One config per style. `word-behind-head` is **ready**; the other 13 are declared as `planned` with their primitives |
| `src/pipeline/analyze/` | `media.ts` (proxy + audio), `transcribe.ts` (Whisper word timestamps), `segment.ts` (+ `scripts/py/segment.py`), `beats.ts` (reads `beats.json`; detection comes with BeatCut) |
| `src/pipeline/build-scene-graph.ts` | Manifest + analysis + optional script → timeline |
| `src/pipeline/run-job.ts` | The CLI |
| `src/compositions/Root.tsx` | `Job-9x16`, `Job-1x1`, `Job-16x9`, `Job-4x3` (+ `Demo-*`) |
| `assets/` | Asset library, see `assets/README.md` and `LICENSES.md` |

## Machine requirements

- Node 20+, ffmpeg/ffprobe on PATH.
- Whisper CLI (`uv tool install openai-whisper`, Python 3.12) or set `WHISPER_BIN`.
- MediaPipe venv: `uv venv -p 3.12 ~/AIVideoTools/mediapipe-env && VIRTUAL_ENV=~/AIVideoTools/mediapipe-env uv pip install mediapipe opencv-python-headless numpy`, or set `MEDIAPIPE_PYTHON`. Model defaults to `../public/vision/person.tflite`; override with `MATTE_MODEL`.
- Rendering uses system Google Chrome when present (`src/browser.ts`, override with `REMOTION_BROWSER`): Remotion's bundled headless shell hung at "Waiting for root component" on this Mac.

## Tested

`npm test` (6 unit tests), `npm run typecheck`, and a real job on `C5949.MOV` (4K 50 fps portrait, 13.9 s): analysis 39 s, 9:16 render about 70 s, plus 1:1, 16:9 and 4:3 from the same timeline.

## Next (build order)

BeatCut + CollagePaper → Text3D (R3F) → GlassRibbon + Infographic → timeline authoring from script.txt → batch rendering. Matte quality: the selfie model is tiled 3× and guided-filtered; for hair-level edges try an MIT/Apache matting model (e.g. BiRefNet) in `segment.py`.
