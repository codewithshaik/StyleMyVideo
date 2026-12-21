# Licenses report — motion engine and asset library

Checked 2026-12-21. Rule applied: bundle a file only when its license allows commercial use **and** redistribution inside our tool (CC0, MIT, Apache, CC BY 4.0 with credit kept). Everything else is catalogued as a link with a note (`assets/sources.json`, `assets/catalog.json → links`). Nothing was copied from CapCut, Canva, Swash, Uppbeat, Mixkit, Pixabay or any other platform that forbids redistribution or scraping.

## 1. Engine dependencies

| Package | License | Note |
|---|---|---|
| remotion, @remotion/* 4.0.550 | Remotion License | Free for individuals and companies up to 3 people. **A larger company needs a Remotion Company License** before StyleMyVideo/AutoAIClipper renders commercially. https://www.remotion.dev/license |
| react, react-dom | MIT | |
| Anton, Inter (Google Fonts, loaded at render) | OFL-1.1 | Anton TTF + `anton.typeface.json` (3D text) are bundled in `src/fonts` with `OFL-Anton.txt` |
| three, @react-three/fiber, @remotion/three | MIT | 3D text and flythroughs |
| opentype.js | MIT | Font → three.js typeface conversion (`scripts/make-typeface.mjs`) |
| librosa, soundfile, numpy, opencv-python-headless | ISC / BSD-3 / BSD / Apache-2.0 | Beats, energy, tracking |
| @remotion/lambda | Remotion License | Cloud rendering script only; not deployed |
| MediaPipe Tasks + `person.tflite` selfie segmenter (already in `../public/vision`) | Apache-2.0 | Used by `scripts/py/segment.py` |
| openai-whisper (CLI, installed with uv) | MIT | Model weights MIT |
| ffmpeg (Homebrew build) | GPL/LGPL by build | Called as a separate program, not linked |

Robust Video Matting was **not** used: it is GPL-3.0, which conflicts with a closed commercial product.

## 2. Component repos (cloned, pinned in `assets/motion-components/vendor.lock.json`)

| Repo | License file | Verdict | Bundled non-code assets |
|---|---|---|---|
| GovinduSasanka/opus-motion-library @7bde15a | MIT | **Use** (code) | Pixabay music/SFX are link-only upstream. `public/sfx/foley/*.mp3` (17) and `public/voice/**/*.wav` (64) carry no license statement: **excluded**, do not ship them. Demo images were generated for the project. Adapted code from lemo-opuscar and mg-styles-15 (both MIT) is credited in its THIRD_PARTY_NOTICES.md, which must travel with any copied file. |
| RenderComp/free-remotion-templates @f648980 | MIT (Trimora Inc.) | **Use** | ASSETS.md inventory: no fonts, images, audio or video; GIF previews only |
| reactvideoeditor/clippkit @5973421 | MIT | **Use** | 6 PNG + 1 JPG docs images |
| Curvable/motion @48aa412 | MIT | **Use** | GIF previews only |
| AleBrito124356/remotion-video-templates @9014946 | MIT | **Use** | none |
| reactvideoeditor/remotion-templates @6209b72 | none (README says MIT) | **Reference only** until the author adds a LICENSE file | none |
| locomotion-pro/locomotion | none | **Not used, not cloned into the library** (all rights reserved by default; 427 MP4s of unknown origin) | — |
| "RenderComp 50 templates" | = RenderComp/free-remotion-templates above | | |

When code from a vendor repo is copied into `src/`, keep its MIT notice in the file header and add it to `../THIRD-PARTY-NOTICES.md`.

## 3. Downloaded assets (binaries git-ignored, rebuilt with `npm run assets:fetch`)

| Source | Count | License | Credit needed |
|---|---|---|---|
| Poly Haven (API, own User-Agent) | 7 HDRIs, 11 models, 4 textures | CC0 | No |
| Kenney packs: particle-pack, emotes-pack, food-kit, interface-sounds, impact-sounds, ui-audio, digital-audio | 7 packs, 345 sounds catalogued per file | CC0 (each pack's License.txt kept) | No (optional "Kenney") |
| Khronos glTF Sample Assets | 10 models | 8 CC0, 2 CC BY 4.0 | Yes for: **Fox** (© 2014 tomkranis; © 2017 @AsoboStudio and @scurest, CC BY 4.0) and **IridescenceLamp** (© 2022 Wayfair, LLC, CC BY 4.0) |
| Freesound via Openverse index | 50 sounds (whoosh, impact, riser, click, pop, glitch, ding, typing, cash, scratch) | CC0 | No; each record keeps the Freesound page to re-check, since Openverse does not verify licenses |

Khronos models skipped by the license check: Duck (SCEA), DamagedHelmet (one part CC BY-NC), ChronographWatch, SunglassesKhronos and CarConcept (Khronos/DGG trademark parts).

## 3b. Test media (not part of the library, git-ignored)

`npm run test:media` downloads photos from Wikimedia Commons only when the file page says CC0 or public domain, and records title, author and source in `jobs/_media/<set>/credits.json`. The test music loop is synthesised by `scripts/py/synth_beat.py`, so it is original audio. Voice-overs in the test jobs are made with macOS `say` and are for testing only.

## 4. Link-only sources and why

| Source | Why not bundled |
|---|---|
| Mixkit | License forbids redistributing items as stock or inside a tool/template |
| Pixabay (video, audio, SFX) | Content License forbids standalone redistribution; no automated scraping |
| LoveYouMotion, Uppbeat, Swash, Motion Array, Zapsplat | Free to use in your own videos, but per-user/account licenses with no redistribution |
| Videvo, Videezy, FreeVisuals | Mixed per-item licenses (some attribution, some premium); no redistribution |
| CapCut, Canva, Jitter | Platform templates: trend/style reference only. Rebuild the editing pattern as a preset |
| Sketchfab, InstrictLogic | Per-model licenses behind accounts; add individual CC0/CC BY models by hand |
| Sonniss GDC | Royalty-free in productions, archives not redistributable |
| BBC Sound Effects | RemArc licence: personal/educational/research only |
| YouTube Audio Library | Cleared for YouTube uploads, not for redistribution |
| LottieFiles | Check each animation; add one by one |
| Freesound originals, Freesound CC BY / CC BY-NC | Originals need an OAuth login; only CC0 previews were fetched |

## 5. What this means for the product

- Finished videos may use anything in sections 2–3 freely (CC BY items need the credit line in the description/credits).
- Shipping the library *inside* AutoAIClipper is fine for sections 2–3 (CC0/MIT/CC BY). It is **not** fine for anything in section 4.
- The open item is the Remotion Company License.

## Added for effects, tracking and MCP

| Component | License | Use |
|---|---|---|
| MediaPipe BlazeFace short-range model | Apache-2.0 | head tracking (downloaded at first run, not committed) |
| Playfair Display, Caveat (via @remotion/google-fonts) | OFL-1.1 | serif and hand-drawn type |
| @modelcontextprotocol/server, zod | MIT | local MCP server |
| Film grades | original | colour recipes written for this engine, named after the look they evoke; no film frames, stills or LUTs are used |

## studio-kinetic test media
- Insert images: NASA spacewalk photos via Wikimedia Commons, public domain (credits in jobs/_media/space/credits.json).
- Music bed: beat-144.wav, original, generated by scripts/py/synth_beat.py.
- The reference reels the style was studied from are not included or reused; no footage, music, images or characters from them are in the engine.
