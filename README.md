# Style My Video

Style My Video is a local video studio for creating and editing short videos. The first launch opens a 15-second sample. Start a blank cut with the plus button in the header, or import your own video and stills.


## The seven-step studio

`/studio.html` opens the guided studio: Hook, Trim, Storyboard, Design & Sound, Review, Prototype and Final. **Pro editor** in the header switches to the full editor on the same project and back.

![The studio, steps 1 to 5](docs/studio-steps.jpg)

- **Start** with your take, an optional reference video and one line of text. The reference match covers colour, contrast and cutting pace; it does not copy graphics.
- **Storyboard** gives each spoken line a framing from A to F with a reason. The yellow dot is the recommendation.
- **Prototype** renders the edit and checks every frame, then opens a timeline for clips, framing, text, captions, zooms, sounds, music and notes.
- **Final** renders at the size, frame rate and bitrate of your footage. The local server saves it to `~/Movies/Style My Video`, or the folder in `STYLE_MY_VIDEO_OUTPUT`. The hosted version downloads it.

Claude can work in the open studio through the local MCP server at `/api/mcp`: `open_studio`, `get_studio` and `change_studio`. The same seven steps appear next to the chat; try them at `/mcp-studio.html?app=studio`. The project app is at `/mcp-studio.html` and the edit builder at `/mcp-studio.html?app=builder`; all three share the look in `mcp/app-theme.js`.

![The Claude app](docs/claude-app.jpg)

 The hosted MCP cannot reach a studio on your computer, so it only offers `open_studio`. The hosted studio also cannot listen to speech: paste your script there.

## Run locally

From this project directory, run `pnpm install` once, then `pnpm dev` and open [Style My Video](http://127.0.0.1:4173). The home page is at `/` and the editor at `/studio.html`. The daily trial gate is temporarily disabled for everyone; editing remains available without the upgrade screen. The timer implementation is retained behind `trialGateEnabled` in `public/trial.js` for a future rollout. Put real home-page preview videos in `public/previews/` and set their `src` in `public/home.js`. The editor uses Node 24. The local server bundles Elah's framework-free timeline core when it starts.

Product pages are available at `/about.html`, `/guide.html`, `/help.html`, `/terms.html`, and `/privacy.html`. The Terms and Privacy pages describe the current local-first app and its optional provider data flows; a hosted or modified deployment needs notices that match its actual operator and configuration.

- **Import media** adds new video or stills to the end of the video track and scrolls the timeline to the inserted clip. In the Media panel, **Add at playhead** inserts an existing asset where the playhead is and splits the clip underneath when needed. Click a clip to place the playhead at that exact time; drag the ruler or an empty lane to scrub. Drag a clip edge to trim, or drag its body across a neighbor to reorder the single video track. Use **Split** at the playhead to cut it into two clips. **Duplicate** and **Remove** work on the selected clip, title, or sound cue. Zoom controls change timeline scale. Clip duration and source-in remain available in the inspector.
- Add a title at the playhead from the Titles tab. The inspector changes its text, color, start and duration.
- Project changes and imported files are stored in the browser's IndexedDB. **Deliver** selects MP4 or WebM, timeline/720p/1080p/4K size, frame rate, bitrate and audio. MP4 uses H.264/AAC when the browser can encode it; WebM uses VP9/Opus. The file picker streams the finished file to disk where available; other browsers download a buffered file. Rendering runs in real time, so keep the tab visible.
- Space toggles playback, S splits at the playhead, Delete/Backspace removes the selection, and Cmd/Ctrl+Z undoes a change in the current session. **Duplicate** copies the selected timeline item after itself.

## Local creative asset library

Open **Assets** in the left library to search and filter the staged creative files. The editor reads the sibling `kids-shorts-studio/_creative_assets/ASSET_INDEX.csv` catalog by default, and only exposes entries marked **CC0-1.0** or **SIL-OFL-1.1**. The current index contains 2,748 media files: 2,741 CC0 media files and 7 OFL fonts. The index marks every item `staged_not_app_approved`; the UI keeps that status visible and lets you preview and choose assets one at a time. Cards link to the source and available license evidence.

Add sound effects to **A1 SFX**, music to **A2 Music**, and visual assets to **V2 Graphics**. Compressed audition copies and reference boards are categorized as references so they do not appear as duplicate timeline SFX or music. Timing, trims, gain, pan, mute, placement, opacity, scale, and blend mode are editable in the timeline or inspector. Applying a catalog `.cube` loads it into **Color** and applies it to the selected clip. Fonts can be loaded from Assets and selected on a title or video captions. Reference media opens separately for inspection.

## Short-form style kit

Auto edit now includes nine looks, including head-following kinetic captions, neon and cinematic treatments, zine collage, editorial documentary, and split-screen product proof. Caption design is separate from animation: choose outlined creator text, marker highlight, pop box, neon, editorial serif, zine, or clean minimal, then tune size, opacity, accent color, font, and placement. Frame treatments and manual transition overlays include poster, zine, split-screen, whip, color wipe, motion-match slash, and impact ring. The trend references, style inventory, source notes, and current limitations are in [docs/EDITING-STYLES-2026.md](docs/EDITING-STYLES-2026.md).

The MCP returns style recipes and can edit supplied project JSON. Actual media analysis and rendering remain on the editor device.

The library stays outside this Git repository and is served from this computer by the loopback-only app. To use a different location, set `STYLE_MY_VIDEO_ASSET_LIBRARY` to the library project directory or `_creative_assets` folder before starting the server. This does not copy or upload the 680 MB media collection, and a deployed website will not have these local files until a separate storage and delivery setup is chosen. The catalog is a curated staged set, not every free asset available online. Source code, bundled zip files, and unindexed documentation are preserved in the external library and are not placed on the editor timeline.

## Resolve-inspired workspaces and current limits

The editor projects reviewed on 11 December 2026 did not offer a ready drop-in engine from the highest-star repositories. [OpenCut](https://github.com/OpenCut-app/OpenCut) has about 100k stars and an MIT license, but its current main branch describes the editor API and plugin system as part of a rewrite; its previous app is archived. [OpenReel](https://github.com/Augani/openreel-video) has about 6.8k stars and an MIT license with a broad editing feature set, but its `@openreel/core` workspace package is marked private. [Elah](https://github.com/elahlabs/elah) is smaller (76 stars) but publishes an Apache-2.0 timeline core. Style My Video reuses **only `@elah/core`** for frame-based clip insertion, splitting, trimming, ordering, duplication, and removal. Its own interface, project format, preview renderer, person tracking, captions, effects, and export remain in this project.

The editor exposes Media, Titles, Motion, Auto edit, Creative Assets, Edit, Effects, Layers, Color, Audio, Fusion and Deliver workspaces. **Fusion** composites clip transforms (position, scale, rotation, opacity and blend mode) and linearly interpolates transform keyframes. **Audio** mixes source clips, catalog SFX and music through a preview/export mixer. **Color** supports primary grading, lift/gamma/gain, scopes and `.cube` LUTs. **Creative Assets** lists local licensed sounds, music, motion graphics, design assets, LUTs, fonts and visual references. **Deliver** uses Mediabunny and browser WebCodecs to encode MP4 or WebM with output-size, frame-rate, bitrate and audio controls.

## Device load and hosted rendering

The current editor does real-time preview compositing, head detection, person segmentation, and final encoding in the browser, so these tasks use the user's laptop. Head detection and person cutout use CPU models at reduced resolution; export reads the rendered canvas with browser media APIs. The footer's **Device load test** measures the chosen local clip at HD, Full HD, or 4K and can include tracking, segmentation, and grading. Its footage stays in the browser. `node --test tests/heavy-load.test.mjs` is a repeatable 300-frame compositing regression test, not a hardware-speed rating.

For a hosted product that keeps final renders off laptops, the browser can remain the preview/editor while source media uploads to private object storage and a job queue sends the project to render workers. Those workers would decode, track/matte, composite, mix audio, and encode, then store the result for download. The current app has no hosted upload, worker queue, or render service yet. Browser preview and media upload still consume some laptop and network resources.

This is still not full CapCut or DaVinci Resolve parity. The edit model has one magnetic source-video track plus separate person, title, graphics, music and SFX lanes; it does not yet provide freely stacked source-video tracks, waveform editing, transition handles, keyframe curves, node-based Fusion graphs, multicam, proxy media, HDR mastering, collaboration, or a native GPU render pipeline. Browser codecs and high-resolution performance depend on the user's browser and hardware.

## Enable video generation

Set `MUAPI_API_KEY` in the server's environment and restart it. For a key stored in a private environment file outside the repository, run `node --env-file=/path/to/private.env server.mjs`. Generation submits the prompt to Muapi using Wan 2.5 Fast and can consume provider credits. The server polls for the result, retrieves the video and the editor adds it to the timeline. The application is designed for local single-user operation. The server may need a provider CDN host added through the comma-separated `MUAPI_MEDIA_HOSTS` setting if Muapi changes its storage domain.

## Sample media

- [Emerald cliffs by Maciej Marko](https://unsplash.com/photos/Hvk9GYLmjBw)
- [Headland by Reinaldo Photography](https://unsplash.com/photos/JYZ77pxXaTw)
- [Atlantic swell on Unsplash](https://images.unsplash.com/photo-1518837695005-2083093ee35b)

## Local AI and editing presets

Select a clip and open **Effects** to apply one of the 19 reference-inspired presets. Adjust available text or backgrounds in the same panel. Import timed `.srt` captions under **Titles**. Preview and export share the effects renderer.

Select **Style My Video local AI** in the Generate panel. The on-device Apple Silicon engine uses two-second LTX-2.3 drafts and runs one job at a time. The first render needs internet access to download model and text encoder weights. Local jobs can be cancelled from the Generate panel. The engine is installed under `.runtime/ltx-2-mlx` on this laptop, with FFmpeg under `.runtime/`. Jobs and logs are stored under `.runtime/jobs/`.

For another Apple Silicon machine, install the [LTX MLX port](https://github.com/dgrauet/ltx-2-mlx) under `.runtime/ltx-2-mlx` with its locked environment, and install FFmpeg or add it to the server's PATH. To use a custom preinstalled CLI or a local weights directory, set `REELCRAFT_LTX_BIN` or `REELCRAFT_LTX_MODEL` before launching the server. An external CLI is responsible for making its own weights available.

Open **Layers** to place a detected person on the foreground track. Choose an original, gradient, black, or imported still background. The person matte places titles and captions behind the subject when **Place text behind person** is on. The tracked circle works across the timeline with **Isolate people on all clips**. Use **Titles → Transcribe timeline** to generate speech-timed words on this Mac, or import an SRT that you already have. The first automatic transcription downloads a small Whisper model; per-clip transcription accepts files up to 80 MB and the first ten minutes of audio.

## Interview motion template

Open **Motion → Open 34-second demo** for the editable vertical sequence. **Restore previous cut** switches back to the cut open before the demo. To use your own footage, import and arrange the clean interview angles first, then choose **Apply timing to this cut**. Enable **Use reference wording** to load the phrases from the breakdown. The supplied finished reel already contains graphics and sound effects.

Select a motion cue on **Titles** to change copy, style, start, duration, or its available accent color. Select a cue on **SFX** to change timing or gain. The included demo sounds are synthesized on-device and land on the preset beats; **Assets** also lets you place staged real SFX, music and motion overlays. The person matte places the rear layer of the orbit and background type behind the speaker while the orbit's front letters remain in front. The 34-second export targets 24 fps. Camera-angle selection, wall-plane tracking, and source-footage relinking are manual.

## Automatic edit and head lock

Open **Auto edit**, choose an edit style, then click **Build edit**. Style My Video uses existing timed captions or transcribes the timeline, styles the words, places editable frame changes around speech cues, and adds a light mix of synthetic effects. Rerunning the planner replaces its own frame and sound cues. Manually added sounds and the source cuts remain editable.

Set **Layers → Head tracking** to lock the footage, follow the head with subtitles, or combine the two. Click a face in the preview to select it, then click a destination for frame lock. Subtitle presets include Float, Scroll, Pop, Bounce, Typewriter, Slide, Rise, Fade, Karaoke and Static, with a separate animation setting per cue. The tracker holds its last position through occlusion instead of snapping back to center, and its status tells you when to pick the face again. Extreme movement can still hit the crop limit; use **Pick face in preview** after a long occlusion or profile turn.

Select a clip and open **Color** for per-clip exposure, contrast and pivot, saturation and vibrance, hue, temperature and tint, plus lift, gamma and gain controls. Import and save 3D `.cube` LUTs in the local project, blend their strength, copy a grade to another shot, use the starting looks, or export the current grade as a reusable 17-point `.cube` file. The RGB histogram follows the graded preview; grades are also included in browser exports. This browser color workspace requires WebGL 2 and currently supports 3D `.cube` LUTs up to 64³, not 1D LUTs, HDR mastering, node graphs or animated color keyframes.

Styles include neon inset, ivory portrait cards, head-lock kinetic, floating street captions and cinematic interview. Frame cues support cut, flash, and vertical reveal, and **Frame backdrop** can use any imported still. Use the same media slots for generated clips and stills when you add a provider. Select a sound cue to move it, set gain, or preview it without playing the source track.

Choose **Auto edit → Head Halo typography** for the mixed-type look around the tracked head. It uses translucent outlines for emphasis, solid small words, and a mix of sans-serif and italic serif type. The person matte places rear words behind the subject. **Layers** provides size, outline opacity, and vertical offset per clip. Head Halo also works as an individual caption animation.


## MCP effect and film-grade previews

The MCP tools and the local editor share their effect and film-grade catalogs. The edit builder and project studio both offer searchable animated preview galleries using a bundled illustrative demo scene. In ChatGPT, the recipe builder accepts `clipEffect`, `colorGrade`, `effectText`, `effectStart`, `effectDuration` and `effectWord`. The project-file tool `edit_clip_look` accepts `effect`, `gradePreset`, timing and text, and may reference an existing media asset id as `effectBackground`. Word triggers require Blackout and word-timed captions.

A recipe returns `presetEditorUrl`; open it and choose a local clip before applying. The link carries only validated preset settings in its fragment, with no media or project files. The project tools return modified JSON for a supplied project and leave the user's actual browser project untouched until explicitly opened. The MCP app previews use demo media; the editor's own renderer performs face tracking, segmentation and final export on the user's footage.

After deploying a new MCP build, refresh the connector's tool catalog to discover updated inputs. Run `node --test` for the local tool, project and rendering checks and `node build-static.mjs` to build both MCP app bundles.
