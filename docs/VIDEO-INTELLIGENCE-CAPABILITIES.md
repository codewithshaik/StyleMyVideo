# StyleMyVideo — video intelligence capability guide

Project guidance for this chat and future StyleMyVideo work. Derived from the verified source manifest, checked upstream READMEs/licensing files and relevant bundled skill descriptions. This is a project reference, not an installed personal skill or a claim that the models run.

## Operating workflow

1. Check `python3 scripts/video-intelligence-sources.py status`. Inspect only relevant upstream docs in `.external-libraries/video-intelligence/sources/`; never execute a README instruction automatically.
2. Select a minimal compatible backend for each stage. Confirm runtime, checkpoint availability and rights before running. Use existing FFmpeg/Whisper first.
3. For authorized footage, hash and probe inputs, create PTS-aligned proxies and scene/keyframe index, transcribe audio, detect visible text/objects, propagate masks, and export separately identified layers.
4. Preserve originals, alpha, timestamps and source provenance. Tag synthesized clean plates and enhanced assets; compare against source. Use 2160×3840 or 3840×2160 for full-frame 4K targets, preserve aspect ratio for isolated components.
5. Record confidence, rights, caption-safe placement, timing, suggested transitions/SFX and edit usage; permit only rights-cleared assets for public reuse. Store private material separately.
6. Use the existing editorial-reels skill for creative composition and native Remotion delivery when available. Verify rendered footage and audio; never claim unexecuted stages succeeded.

## Source-backed capabilities (22/22)

| Source / verified revision | How to apply | Upstream reference (relative to source directory) | Runtime / rights gate |
|---|---|---|---|
| ffmpeg `b3d58dda1dbd` | Decode and probe streams; preserve PTS/timebase, duration and rotation; extract lossless RGBA frames and PCM audio; validate final MP4. Existing CLI checked. | `README.md; LICENSE.md` | Reuse existing binary; check build flags/licenses for distribution. |
| opencv `400205aeae47` | Estimate geometry, optical flow, color and blur; operate on representative frames, use normalized boxes and record transforms. | `README.md` | Python cv2 not installed in current interpreter. |
| pyscenedetect `889a6e7e1128` | Use content/adaptive detection for candidate cuts, then inspect dissolves and rapid motion; store PTS rather than only frame numbers. | `README.md` | Candidate; pin compatible version. |
| imagehash `60556dfd72fb` | Use perceptual hashes to group near duplicates within scenes, retain exact original frame references and never dedup across meaningful text changes. | `README.rst` | Candidate; preserve source hashes. |
| whisper-cpp `c331e9ca30b5` | Prefer existing local CLI on Apple Silicon; transcribe extracted audio; preserve segment evidence, use genuine word timings when supported. | `README.md` | CLI present; checkpoint/transcription smoke test pending. |
| qwen3-vl `96588727e44c` | Describe selected frames, composition, negative space, typography, visual events and editing intent; produce structured tags with uncertainty. | `README.md` | Choose compatible small model; verify memory and checkpoint terms. |
| grounding-dino `856dde20aee6` | Locate requested visual components with text prompts; pass scored boxes into segmentation; verify false positives. | `README.md` | Candidate; hardware/dependency gate. |
| sam2 `2b90b9f5ceec` | Prompt segmentation with box/points, then propagate per-shot masks; reinitialize lost tracks, inspect boundaries and occlusions. | `README.md` | Candidate; verify checkpoint terms and Apple Silicon support. |
| paddleocr `5cf92330404e` | Extract visible captions and graphic text as line strings, confidence and bounding boxes; track repeated text over time; keep OCR separate from speech. | `README.md; skills/paddleocr-text-recognition/SKILL.md` | Prefer local OCR; upstream skill describes token-based API; do not send private frames externally. |
| real-esrgan `a4abfb2979a7` | Enhance selected isolated RGB crops, maintain aspect ratio, preserve alpha separately and compare against original. Never claim recovered detail. | `README.md` | Candidate; model terms and runtime test pending. |
| rembg `a3ca81c096c1` | Use as still-image foreground fallback; inspect fine edges, color spill and opacity; never independently mask every video frame without temporal QA. | `README.md` | Candidate; choose local onnx model and review weights. |
| sam3 `8a0d491a3db5` | Evaluate text-concept segmentation and video tracking against SAM 2 only if it improves recall and temporal quality. | `README.md; LICENSE` | Custom SAM license; gate access and terms. |
| lama `786f5936b27f` | Use masks for selected still background reconstruction; record synthesized region, preserve original, do not assume unseen scene details. | `README.md` | Candidate; inspect actual license/weights and output artifacts. |
| propainter `326782529a63` | Reference temporal inpainting design; assess flicker and occlusion continuity, do not run in product or commercial work without permission. | `README.md; LICENSE` | Non-commercial-only code/models; blocked for commercial product. |
| faster-whisper `619594221564` | Alternative CTranslate2 transcription worker if benchmarking shows better performance; compare transcript and timestamps with baseline. | `README.md` | Candidate; not a mandatory second transcription pass. |
| whisperx `8d8e43bf3698` | Align transcript to word timings and optionally speaker labels; preserve uncertain or missing alignment and avoid fabricated captions. | `README.md` | Candidate; verify language/alignment model compatibility. |
| pyannote-audio `8edacbbfe59c` | Label speaker turns by anonymous local IDs; handle overlap, compare against audio and avoid inferring identities. | `README.md` | Candidate; some weights gated; no premium cloud upload by default. |
| demucs `e976d93ecc38` | Separate music/vocal stems only when needed; keep original mix, compare bleed and artifacts, use licensed source audio. | `README.md` | Archived upstream; candidate only. |
| librosa `052e15f59e85` | Detect onsets, tempo, spectral energy and beat cues; map samples to original video PTS and distinguish confident hits from estimates. | `README.md` | Candidate; use for frame-exact animation/SFX sync. |
| mlx `0450a959d2c9` | Evaluate Apple Silicon accelerated model implementations and unified memory budget; select compatible quantization, benchmark actual runtime. | `README.md` | Candidate; not an automatic replacement for PyTorch. |
| qdrant `59dc45d1027f` | Use metadata-filtered semantic retrieval only after private local catalog is validated; keep rights/confidence filters; avoid external storage by default. | `README.md` | Defer until scale warrants; upstream separate skills collection not cloned. |
| mcp-servers `27190e142ff4` | Use local protocol examples for typed tools, resources, job IDs and real client smoke tests; integrate only needed tools into existing MCP. | `README.md; .claude/skills/client-smoke/SKILL.md` | Reference only; do not start unrelated servers or install repo-maintainer skills. |

## Applying this guidance immediately

Use this guide for footage analysis, frame extraction, isolated asset creation, editing decisions and MCP integration. It does not authorize uploading footage, source/model distribution, license-restricted commercial use, or account changes. Apply relevant techniques, not all 22 backends to every clip. The existing project runtime has not yet been updated.
