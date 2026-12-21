✔ CSV parser preserves quoted commas, quotes, and newlines (0.605292ms)
✔ library exposes only catalogued CC0 and OFL files within its asset root (53.061208ms)
✔ onsets are found at each hit and nowhere else (13.229ms)
✔ a regular pulse gives its tempo (0.115667ms)
✔ clip onsets map to the timeline and snapping moves only nearby items (0.138625ms)
✔ stereo buffers mix to mono (0.076583ms)
✔ every synthesized SFX is finite and audible (50.4875ms)
✔ waveformPeaks returns per-bucket peaks inside a window (0.352041ms)
﹣ orbit renders pixels (0.421792ms) # requires @napi-rs/canvas
﹣ through renders pixels (0.034708ms) # requires @napi-rs/canvas
﹣ vertigo renders pixels (0.021542ms) # requires @napi-rs/canvas
﹣ rack renders pixels (0.018542ms) # requires @napi-rs/canvas
﹣ reveal renders pixels (0.018333ms) # requires @napi-rs/canvas
﹣ blackout renders pixels (0.014584ms) # requires @napi-rs/canvas
﹣ spotlight renders pixels (0.014167ms) # requires @napi-rs/canvas
﹣ depth renders pixels (0.072ms) # requires @napi-rs/canvas
﹣ green renders pixels (0.043125ms) # requires @napi-rs/canvas
﹣ break renders pixels (0.057833ms) # requires @napi-rs/canvas
﹣ phone renders pixels (0.02975ms) # requires @napi-rs/canvas
﹣ wall renders pixels (0.018875ms) # requires @napi-rs/canvas
﹣ headlines renders pixels (0.012625ms) # requires @napi-rs/canvas
﹣ clone renders pixels (0.010583ms) # requires @napi-rs/canvas
﹣ shatter renders pixels (0.009042ms) # requires @napi-rs/canvas
﹣ paper renders pixels (0.010625ms) # requires @napi-rs/canvas
﹣ doodle renders pixels (0.008625ms) # requires @napi-rs/canvas
﹣ sticky renders pixels (0.007792ms) # requires @napi-rs/canvas
﹣ scene renders pixels (0.007833ms) # requires @napi-rs/canvas
﹣ ui renders pixels (0.008916ms) # requires @napi-rs/canvas
﹣ tracking and matte preserve foreground (0.008667ms) # requires @napi-rs/canvas
﹣ clone history delays and resets on seek (0.00925ms) # requires @napi-rs/canvas
✔ caption word gates blackout inside clip (0.699625ms)
✔ Blade Runner 2049 has a distinct finite color transform (0.905125ms)
✔ La La Land has a distinct finite color transform (2.065417ms)
✔ The Godfather has a distinct finite color transform (1.175334ms)
✔ The Matrix has a distinct finite color transform (1.070417ms)
✔ Dune has a distinct finite color transform (0.631958ms)
✔ Joker has a distinct finite color transform (0.612833ms)
✔ Mad Max: Fury Road has a distinct finite color transform (1.757125ms)
✔ Amélie has a distinct finite color transform (0.643375ms)
✔ Her has a distinct finite color transform (0.86775ms)
✔ Moonlight has a distinct finite color transform (1.004416ms)
✔ Barbie has a distinct finite color transform (0.500583ms)
✔ The Grand Budapest Hotel has a distinct finite color transform (0.380584ms)
✔ The Lighthouse has a distinct finite color transform (0.483834ms)
✔ Sin City has a distinct finite color transform (0.674042ms)
✔ Chungking Express has a distinct finite color transform (0.731583ms)
✔ The Revenant has a distinct finite color transform (0.690583ms)
✔ Traffic has a distinct finite color transform (0.501416ms)
✔ The Wizard of Oz has a distinct finite color transform (0.631708ms)
✔ Saving Private Ryan has a distinct finite color transform (0.485875ms)
✔ Drive has a distinct finite color transform (0.471792ms)
﹣ Frame Break places the cutout above the top edge (0.02175ms) # requires @napi-rs/canvas
✔ every clip look renders and composites back onto the frame (4.472333ms)
✔ looks with zero amount or none are skipped (0.190959ms)
✔ halftone draws dots sized by darkness (0.320625ms)
✔ parses a 3D .cube LUT and preserves its declared domain (3.127084ms)
✔ rejects malformed and unsupported LUT files with useful errors (0.207625ms)
✔ exports a reusable 17-point LUT with all RGB samples (24.733583ms)
✔ neutral LUT export preserves the identity cube corners (0.376584ms)
✔ transform keyframes interpolate smoothly and hold at both ends (1.524583ms)
✔ setting a keyframe replaces a nearby frame and preserves other transform values (0.254375ms)
✔ transform values clamp to safe composition bounds (0.122167ms)
✔ automatic save streams through a picker when the browser supports it (0.317958ms)
✔ browser download mode bypasses the native picker (0.042583ms)
✔ automatic mode falls back to a browser download without a picker (0.030125ms)
✔ every catalogued font face ships as a bundled woff2 file with a licence (0.641417ms)
✔ font strings pick the nearest available face and keep a fallback (0.333584ms)
✔ bundled fonts register once and report failures without throwing (0.216417ms)
✔ user fonts become selectable with a safe family name (0.613792ms)
✔ heavy layered preview survives 300 frames of effects, titles, transitions and keyframes (46.995791ms)
✔ core action icons reflect the action and play/pause state (2.214541ms)
✔ all renderer presets and film grades have valid semantic icons (0.51575ms)
✔ editor and both MCP widgets install dynamic icon enhancement; motion honors reduced-motion (1.310125ms)
✔ every easing starts at 0 and ends at 1 (1.63975ms)
✔ cubic bezier matches the CSS ease curve and linear identity (0.383084ms)
✔ back easing overshoots before settling (0.216ms)
✔ spring easings are damped step responses that bounce more as the damping ratio drops (1.492917ms)
✔ tracks interpolate numbers, colours and arrays with per-key easing and hold at the ends (1.195792ms)
✔ animateProperties only changes keyed properties (0.174084ms)
✔ setKey replaces a key on the same frame and removeKey drops empty tracks (0.225ms)
✔ frame snapping and caption pop follow the 80 to 105 to 100 percent curve (0.130583ms)
✔ transform keyframes honour a segment easing and stay linear by default (0.24025ms)
✔ every layer type, shape, fx, HUD style and frame paints without throwing (59.915792ms)
✔ layers only paint inside their time range and bands keep their order (2.945791ms)
✔ entry and exit envelopes animate and settle to identity (0.923542ms)
✔ a HUD attached to the face follows it and hides when no face is found (14.361916ms)
✔ keyframed layer properties drive the transform (5.696875ms)
✔ every text preset, animation, reveal mode, decoration and path renders (6.140375ms)
✔ words reveal on their own timing and keywords are emphasised (0.348917ms)
✔ per-word pop overshoots and blur-in clears (0.242917ms)
✔ lines wrap to the max width and arc paths bend words (0.1395ms)
✔ every layout renders the edit and the raw clip (1.54975ms)
✔ doodle shapes produce drawable polylines (0.180583ms)
✔ every mask shape paints the frame through the mask (1.553875ms)
✔ the cross mask is five separate panels (0.166ms)
✔ a growing mask starts small (0.155708ms)
✔ silhouette fills the matte with a colour (0.076708ms)
✔ split layers paint above the neck behind the person and below it in front (3.328916ms)
✔ a masked layer clips before painting (0.773375ms)
✔ alphaBounds finds the opaque region (0.204292ms)
✔ every editor panel can be driven through the project tools, and the result opens in the editor (881.277709ms)
✔ project tools explain bad input instead of throwing (29.374292ms)
✔ clip look tool applies all film presets, clip effects and word-trigger timing to supplied project data (1410.975625ms)
✔ granular asset presets and device actions call actual edit operations (1114.880084ms)
✔ remote MCP initializes and lists the read-only tool set (541.59575ms)
✔ style catalog exposes the editor’s motion, captions, audio, transitions and layers (15.709375ms)
✔ edit recipe honors the requested platform, subtitle, tracking and audio choices (14.939625ms)
✔ interactive MCP resource is registered with sandbox CSP and a bundled UI entry point (7.86625ms)
✔ invalid recipe choices fail validation without creating a recipe (8.478708ms)
✔ thread entrypoint can launch with no arguments (4.830167ms)
✔ all advertised editing styles and caption choices generate recipes (1172.54875ms)
✔ all supported platforms and subject/audio toggles round-trip independently (358.527333ms)
✔ MCP catalogs reflect every renderer effect and cinematic grade exactly once (37.064167ms)
✔ every effect and film grade can be selected by the MCP recipe and applied to a local clip (279.949875ms)
✔ recipe handoff preserves timing and Blackout trigger without importing media (12.950708ms)
✔ MCP project resources include both animated galleries and project tool schema (67.514917ms)
✔ make_video_from_prompt builds, checks and returns a QA report and an engine job over MCP (33.533584ms)
✔ motion templates: catalog, get_motion_template with skill and references, and the studio cards (11.514667ms)
✔ every creator effect and film grade has a motion-engine id (0.882709ms)
✔ the one-prompt build becomes an engine job with each effect at its clip time and the grade (17.12225ms)
✔ the grade on most of the timeline wins; projects without footage get a duration (0.146875ms)
✔ rendered-video measurements join the QA report (0.264542ms)
✔ without an installed engine the job and the command come back instead of an error (0.095083ms)
﹣ the engine is found through MOTION_ENGINE_DIR (0.019958ms) # SKIP
✔ planReel paces beats back-to-back, styles every beat and always ends on outro (8.305417ms)
✔ planReel wraps a long sentence into several beats and paces faster narration shorter (0.188125ms)
✔ planReel never leaves a beat blank, even for an empty script (0.062875ms)
✔ planReel only adds sound cues when asked, each heard on its beat's first frame (0.313375ms)
✔ the MCP copy of each template matches motion-engine/templates/<id>/template.json (1.304958ms)
✔ every template ships a skill, style sheet, a reference breakdown per theme and an asset library (2.991083ms)
✔ a prompt picks the template and theme; the job carries the theme (15.820584ms)
﹣ demo actor is transparent outside the subject, independent of the source (0.42575ms) # requires @napi-rs/canvas
﹣ animated preset: None (0.028917ms) # requires @napi-rs/canvas
﹣ animated preset: Rack Focus (0.020292ms) # requires @napi-rs/canvas
﹣ animated preset: Blackout (0.018375ms) # requires @napi-rs/canvas
﹣ animated preset: Spotlight (0.017584ms) # requires @napi-rs/canvas
﹣ animated preset: Depth Scatter / 3D Layers (0.014417ms) # requires @napi-rs/canvas
﹣ animated preset: Sticky Text (0.012875ms) # requires @napi-rs/canvas
﹣ animated preset: Scene Text (0.01425ms) # requires @napi-rs/canvas
﹣ animated preset: Clone (0.02775ms) # requires @napi-rs/canvas
﹣ animated preset: Shatter 3D (0.048ms) # requires @napi-rs/canvas
﹣ animated preset: Orbit (0.024084ms) # requires @napi-rs/canvas
﹣ animated preset: Couch Wall (0.016542ms) # requires @napi-rs/canvas
﹣ animated preset: UI World (0.012ms) # requires @napi-rs/canvas
﹣ animated preset: Frame Break (0.009792ms) # requires @napi-rs/canvas
﹣ animated preset: Digital Zoom (0.00825ms) # requires @napi-rs/canvas
﹣ animated preset: Phone Mockup (0.008417ms) # requires @napi-rs/canvas
﹣ animated preset: Checklist (0.00875ms) # requires @napi-rs/canvas
﹣ animated preset: Headline Wall (0.008167ms) # requires @napi-rs/canvas
﹣ animated preset: Zoom-through Cut (0.006959ms) # requires @napi-rs/canvas
﹣ animated preset: Chart Grow (0.008833ms) # requires @napi-rs/canvas
﹣ animated preset: Pull-back Reveal (0.007416ms) # requires @napi-rs/canvas
﹣ animated preset: Green Screen (0.008625ms) # requires @napi-rs/canvas
﹣ animated preset: Paper Cut (0.008ms) # requires @napi-rs/canvas
﹣ animated preset: Doodle Boil (0.008708ms) # requires @napi-rs/canvas
﹣ animated preset: Vertigo (0.008084ms) # requires @napi-rs/canvas
﹣ animated preset: Cover Story (0.008333ms) # requires @napi-rs/canvas
﹣ animated preset: Glass Type (0.008166ms) # requires @napi-rs/canvas
﹣ animated preset: Zine Collage (0.00825ms) # requires @napi-rs/canvas
﹣ animated preset: Close / Wide Split (0.008ms) # requires @napi-rs/canvas
﹣ animated preset: Fire Wipe (0.006958ms) # requires @napi-rs/canvas
﹣ animated preset: Lightning Flash (0.007208ms) # requires @napi-rs/canvas
﹣ animated preset: Frost Spread (0.006792ms) # requires @napi-rs/canvas
﹣ animated preset: Pixel Shatter (0.007375ms) # requires @napi-rs/canvas
﹣ animated preset: Plasma Glow (0.009834ms) # requires @napi-rs/canvas
﹣ animated preset: Parallax Drift (0.006834ms) # requires @napi-rs/canvas
﹣ animated preset: The Stack (0.007042ms) # requires @napi-rs/canvas
﹣ animated preset: Serif Flow (0.006708ms) # requires @napi-rs/canvas
﹣ animated preset: Comment Bubble (0.0085ms) # requires @napi-rs/canvas
﹣ animated preset: Chip Row (0.008292ms) # requires @napi-rs/canvas
﹣ animated preset: Prompt Box (0.008041ms) # requires @napi-rs/canvas
﹣ animated preset: Before + After (0.007833ms) # requires @napi-rs/canvas
﹣ animated preset: Freeze Sticker (0.00775ms) # requires @napi-rs/canvas
﹣ film comparison: Blade Runner 2049 (0.007833ms) # requires @napi-rs/canvas
﹣ film comparison: La La Land (0.008583ms) # requires @napi-rs/canvas
﹣ film comparison: The Godfather (0.008292ms) # requires @napi-rs/canvas
﹣ film comparison: The Matrix (0.008042ms) # requires @napi-rs/canvas
﹣ film comparison: Dune (0.007875ms) # requires @napi-rs/canvas
﹣ film comparison: Joker (0.008917ms) # requires @napi-rs/canvas
﹣ film comparison: Mad Max: Fury Road (0.00775ms) # requires @napi-rs/canvas
﹣ film comparison: Amélie (0.016708ms) # requires @napi-rs/canvas
﹣ film comparison: Her (0.006834ms) # requires @napi-rs/canvas
﹣ film comparison: Moonlight (0.007084ms) # requires @napi-rs/canvas
﹣ film comparison: Barbie (0.006708ms) # requires @napi-rs/canvas
﹣ film comparison: The Grand Budapest Hotel (0.006458ms) # requires @napi-rs/canvas
﹣ film comparison: The Lighthouse (0.006667ms) # requires @napi-rs/canvas
﹣ film comparison: Sin City (0.00675ms) # requires @napi-rs/canvas
﹣ film comparison: Chungking Express (0.010166ms) # requires @napi-rs/canvas
﹣ film comparison: The Revenant (0.00725ms) # requires @napi-rs/canvas
﹣ film comparison: Traffic (0.008042ms) # requires @napi-rs/canvas
﹣ film comparison: The Wizard of Oz (0.0075ms) # requires @napi-rs/canvas
﹣ film comparison: Saving Private Ryan (0.00825ms) # requires @napi-rs/canvas
﹣ film comparison: Drive (0.008ms) # requires @napi-rs/canvas
﹣ gallery searches, applies, pauses and disposes preview work (0.00875ms) # requires @napi-rs/canvas
✔ export then parse round-trips and fixes overlapping clips (1.385167ms)
✔ parseProject rejects broken files with readable errors (0.273375ms)
✔ missingAssets lists media that is not loaded (0.740459ms)
✔ applyBrand sets handle, accent and font (0.201ms)
✔ the prompt is read into a plan (0.806083ms)
✔ one prompt builds a clean edit with every cut and hit exactly on a beat (32.3485ms)
✔ QA finds and fixes black gaps, overlapping captions and off-beat cuts (0.95925ms)
✔ QA without fixes only reports (0.239042ms)
✔ every creator effect and film grade on the checklist maps to something the editor draws (0.175875ms)
✔ one showcase prompt places every effect on its own shot, cut on the beat, and passes QA (5.276083ms)
✔ QA catches broken effects, transitions, grades, motion and sounds and repairs them (0.621833ms)
✔ every video effect preset renders without throwing (30.466584ms)
✔ every editorial motion renders both background and foreground passes (18.113667ms)
✔ automatic edit presets create valid frame, caption, and sound timing (16.424416ms)
✔ all frame designs and transitions paint without throwing (0.554833ms)
✔ reference edit sequence covers all 17 motion beats and four generated sound types (0.468583ms)
✔ generated sound buffers contain finite non-silent samples and are cached (76.533542ms)
✔ safeRect excludes platform UI bands (0.643ms)
✔ avoidPoint pushes captions out of the bottom bar and the right rail (0.105958ms)
✔ generated Guides index opens the editor without an undefined template (96.850833ms)
✔ every editor tab has a home in a Signal workspace (4.070166ms)
✔ tokens define every colour the Signal layer uses (3.162333ms)
✔ vectorscope places colours on the standard Rec.709 axes (0.428042ms)
✔ findSilences finds long quiet gaps and keeps padding (5.395208ms)
✔ keepRanges returns the complement inside a window (0.68675ms)
✔ cutSilences splits clips, closes gaps and maps times (0.464792ms)
✔ cutSilences respects clip speed (0.145917ms)
✔ a swell is heard at its peak, a hit at its attack (9.240042ms)
✔ QA finds a sound that is heard off its caption and moves it onto the frame (2.092083ms)
✔ an unanchored sound snaps to the nearest caption within a quarter second, a stray one is left alone (0.3535ms)
✔ every skill is reachable by its /name, and engine skills reach the engine job with their sounds (515.955291ms)
✔ a whoosh heard on frame 0 starts at 0 and skips its lead-in (0.797375ms)
✔ the plan covers the whole video with one framed, explained line after another (48.110541ms)
✔ studio state keeps its identity, so a held reference never goes stale (3.216125ms)
✔ hooks are ranked with a reason, and every hook can be applied (6.7815ms)
✔ shortening the video moves words, lines, sounds and music with it (0.856542ms)
✔ split and remove leave no gaps (2.262875ms)
✔ typed changes do what they say and hand the rest to Claude (2.983917ms)
✔ fixing a caption keeps its word timing (0.286041ms)
✔ the post kit ends on a real word and skips useless tags (61.202542ms)
✔ the opening frame never flashes white (0.376459ms)
✔ byte ranges let a browser seek inside a video (1.327875ms)
✔ finished videos stay in the output folder, never replace a file and need our own page (17.879375ms)
✔ Claude and the studio exchange changes, results and requests (125.484459ms)
✔ speech is sent as a small 16 kHz WAV and speed changes keep the length right (12.954625ms)
✔ a reference match brightens dark footage toward it and picks a known look (0.277375ms)
✔ only MCP clients and pages on this computer reach the live studio tools (0.322625ms)
✔ with two studio tabs open, Claude talks to the one with a video (0.67125ms)
✔ every built-in template configures the project and keeps the user layers (27.318208ms)
✔ applying a second template replaces the first template layers (12.944084ms)
✔ a saved look reapplies to a project of another length (33.994667ms)
✔ splits the selected clip at a frame and preserves source offsets (2.876958ms)
✔ inserts media at the requested playhead and ripples later clips (1.406875ms)
✔ right trim shortens media and closes the gap by moving later clips (0.457667ms)
✔ left trim updates source-in while keeping the clip end fixed (0.151708ms)
✔ moving a clip before its neighbor reorders the magnetic track (0.506834ms)
✔ duplicate places a copy after the selected clip and ripples following clips (0.278542ms)
✔ remove closes the gap and keeps remaining clips in order (1.825041ms)
✔ fits landscape footage to a landscape preview without cropping (1.631792ms)
✔ fills a portrait preview from landscape footage and stays inside crop limits (0.245125ms)
✔ a face lock places the subject anchor when the crop allows it (0.125167ms)
✔ caption animation styles return finite positions and fade values (0.482542ms)
✔ caption design presets have unique ids and readable labels (0.118625ms)
✔ manual subject lock follows a matching image patch when face detection misses (80.176584ms)
✔ visual subject lock handles a selected face close to the source edge (5.726416ms)
✔ head movement eases more on low-confidence detections (0.591ms)
✔ person matte holds the last valid mask briefly through inference gaps (0.269542ms)
✔ transitions straddle the cut and peak at it (7.42075ms)
✔ rack focus only plays after the cut, from blurred to sharp (0.109167ms)
✔ every transition paints (25.933792ms)
✔ trial counts down two minutes and resets after a day (1.901083ms)
✔ home prompt matches the closest built-in look (1.303084ms)
✔ disabled trial returns without reading account state or installing a lock (0.109542ms)
✔ normaliseWords orders, clamps and separates word times (2.4955ms)
✔ only known Whisper models are offered (0.279917ms)
ℹ tests 269
ℹ suites 0
ℹ pass 182
ℹ fail 0
ℹ cancelled 0
ℹ skipped 87
ℹ todo 0
ℹ duration_ms 3916.458666
