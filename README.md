# Style My Video

Style My Video is a local video studio for creating and editing short videos. The first launch opens a 15-second sample. Start a blank cut with the plus button in the header, or import your own video and stills.

## Run locally

From this project directory, run `node server.mjs` and open [Style My Video](http://127.0.0.1:4173). The editor uses Node 24 and needs no separate dependency install.

- Media buttons append clips. The timeline ruler scrubs playback and the inspector trims or reorders the selected clip.
- Add a title at the playhead from the Titles tab. The inspector changes its text, color, start and duration.
- Project changes and imported files are stored in the browser's IndexedDB. Export records the timeline in real time. Keep the tab visible until the download starts. The browser selects MP4 or WebM depending on its recording support.
- Space toggles playback, S splits at the playhead, and Cmd/Ctrl+Z undoes a change in the current session.

## Enable video generation

Set `MUAPI_API_KEY` in the server's environment and restart it. For a key stored in a private environment file outside the repository, run `node --env-file=/path/to/private.env server.mjs`. Generation submits the prompt to Muapi using Wan 2.5 Fast and can consume provider credits. The server polls for the result, retrieves the video and the editor adds it to the timeline. The application is designed for local single-user operation. The server may need a provider CDN host added through the comma-separated `MUAPI_MEDIA_HOSTS` setting if Muapi changes its storage domain.

## Sample media

- [Emerald cliffs by Maciej Marko](https://unsplash.com/photos/Hvk9GYLmjBw)
- [Headland by Reinaldo Photography](https://unsplash.com/photos/JYZ77pxXaTw)
- [Atlantic swell on Unsplash](https://images.unsplash.com/photo-1518837695005-2083093ee35b)

## Local AI and editing presets

Select a clip and open **Effects** to apply one of the 17 reference-inspired presets. Adjust available text or backgrounds in the same panel. Import timed `.srt` captions under **Titles**. Preview and export share the effects renderer.

Select **Style My Video local AI** in the Generate panel. The on-device Apple Silicon engine uses two-second LTX-2.3 drafts and runs one job at a time. The first render needs internet access to download model and text encoder weights. Local jobs can be cancelled from the Generate panel. The engine is installed under `.runtime/ltx-2-mlx` on this laptop, with FFmpeg under `.runtime/`. Jobs and logs are stored under `.runtime/jobs/`.

For another Apple Silicon machine, install the [LTX MLX port](https://github.com/dgrauet/ltx-2-mlx) under `.runtime/ltx-2-mlx` with its locked environment, and install FFmpeg or add it to the server's PATH. To use a custom preinstalled CLI or a local weights directory, set `REELCRAFT_LTX_BIN` or `REELCRAFT_LTX_MODEL` before launching the server. An external CLI is responsible for making its own weights available.

Open **Layers** to place a detected person on the foreground track. Choose an original, gradient, black, or imported still background. The person matte places titles and captions behind the subject when **Place text behind person** is on. The tracked circle works across the timeline with **Isolate people on all clips**. Use **Titles → Transcribe timeline** to generate speech-timed words on this Mac, or import an SRT that you already have. The first automatic transcription downloads a small Whisper model; per-clip transcription accepts files up to 80 MB and the first ten minutes of audio.

## Interview motion template

Open **Motion → Open 34-second demo** for the editable vertical sequence. **Restore previous cut** switches back to the cut open before the demo. To use your own footage, import and arrange the clean interview angles first, then choose **Apply timing to this cut**. Enable **Use reference wording** to load the phrases from the breakdown. The supplied finished reel already contains graphics and sound effects.

Select a motion cue on **Titles** to change copy, style, start, duration, or its available accent color. Select a cue on **SFX** to change timing or gain. The included sounds are synthesized on-device and land on the preset beats. The person matte places the rear layer of the orbit and background type behind the speaker while the orbit's front letters remain in front. The 34-second export targets 24 fps. Camera-angle selection, wall-plane tracking, and source-footage relinking are manual.

## Automatic edit and head lock

Open **Auto edit**, choose an edit style, then click **Build edit**. Style My Video uses existing timed captions or transcribes the timeline, styles the words, places editable frame changes around speech cues, and adds a light mix of synthetic effects. Rerunning the planner replaces its own frame and sound cues. Manually added sounds and the source cuts remain editable.

Set **Layers → Head tracking** to lock the footage, follow the head with subtitles, or combine the two. Click a face in the preview to select it, then click a destination for frame lock. Subtitle presets include Float, Scroll, Pop, Bounce, Typewriter, Slide, Rise, Fade, Karaoke and Static, with a separate animation setting per cue. The tracker briefly holds its position when a face is lost and resets on clip changes. Extreme movement can hit the crop limit, and sustained occlusion or profile shots may need a new pick.

Styles include neon inset, ivory portrait cards, head-lock kinetic, floating street captions and cinematic interview. Frame cues support cut, flash, and vertical reveal, and **Frame backdrop** can use any imported still. Use the same media slots for generated clips and stills when you add a provider. Select a sound cue to move it, set gain, or preview it without playing the source track.

Choose **Auto edit → Head Halo typography** for the mixed-type look around the tracked head. It uses translucent outlines for emphasis, solid small words, and a mix of sans-serif and italic serif type. The person matte places rear words behind the subject. **Layers** provides size, outline opacity, and vertical offset per clip. Head Halo also works as an individual caption animation.
