---
name: app-promo
description: Make a promo or product film for an app or tool (like a launch reel) with the app's own screens, captions and layouts, where every cut, click and card lands on the beat, in 9:16 and 16:9. Use it whenever someone asks for a promo, demo or launch video for Auto Clipper, StyleMyVideo or another tool, or wants a video "like this reference". It carries the rules and mistakes learned on the approved Auto Clipper promo, so read references/lessons.md before planning.
---

# App Promo

A product film in 16 scenes, 103 beats (47 s at 131 BPM). Read these first:

1. `references/lessons.md`: what went wrong on the first film and the rule each mistake left behind. **Read it before you plan.**
2. `style-sheet.md`: the look, motion and sound.
3. `references/auto-clipper.md`: the scene list of the approved film.

## The order of work

1. **Collect, then confirm.** List the footage, music, screens and theme you will use, in one short message. Use only what was shared for this video. Anything missing is a question, not a guess.
2. **Set up the job** (below). Cut every shot from the 4K originals, never from a compressed export.
3. **Stills, not a render.** Make preview stills of every scene in both formats, look at each one, and send one preview sheet.
4. **Stop and wait for the owner's clear go.** Nothing renders before that, however small the change.
5. **Render once**, with every change in. Then sound, checks, 9:16 first, 16:9 after.
6. **Check before sending** (below), then attach the videos.

If a change arrives during a render, stop it, make the change, and send new stills.

## Set up a job

```json
{"id": "my-promo", "preset": "app-promo", "fps": 60, "duration": 47.1216, "params": {"bpm": 131.15},
 "music": "src/song.wav", "musicVolume": 1,
 "clips": ["src/a.mp4", "src/b.mp4", "src/a-gesture.mp4", "src/b-talk.mp4"],
 "plates": {"home": "src/plates/home.png", "subs": "src/plates/subs.png", "layouts": "src/plates/layouts.png", "color": "src/plates/color.png",
            "polish": "src/plates/polish.png", "detect": "src/plates/detect.png", "preview": "src/plates/preview.png", "post": "src/plates/post.png"},
 "aspectRatios": ["9x16", "16x9"]}
```

- **clips**: vertical cuts of the speaker, at least 13 s for the first two. Faces are tracked. `CAST` at the top of `src/primitives/Promo.tsx` says which clip each scene shows: spread the clips and moments there so no shot repeats in neighbouring scenes.
- **plates**: large, lossless crops of the app's real screens. Crop out account names, emails and other people's thumbnails.
- **music**: the song the owner asked for, starting on a beat. Set `params.bpm` to its tempo and `duration` to 103 x 60 / bpm. Without music the engine makes its own track, but that one is only 92 beats, so it ends before the film does.
- **theme**: the colors are the `C` constants in `src/primitives/PromoUi.tsx`. The approved look is red and black.

Text and picks: change `params.text` (`eyebrow`, `l1`, `l2`, `sub`) or `params.items` per scene in `timeline.json`, or pass `params.parts` in the manifest. Lengths are whole beats.

## Commands (from `motion-engine/`)

```bash
npx tsx src/pipeline/run-job.ts --job=my-promo --rebuild --no-render
SCALE=0.5 npx tsx scripts/promo/stills.ts my-promo 9x16 /tmp/stills 5,9,13,18,22,27,31,35,40,44,49,53,57,62,64.5,68,72,77,81,86,90,94,98,102
```

After the owner's go:

```bash
npx tsx src/pipeline/run-job.ts --job=my-promo --rebuild --ratios=9x16,16x9
scripts/promo/finish.sh my-promo 9x16
python scripts/promo/check_cuts.py my-promo 9x16
```

`finish.sh` writes `out/<job>-<ratio>.final.mp4` (upload this one) and a smaller copy in `out/share/` (send this one). Rendering took about 7 minutes a format on a MacBook Air.

**After changing music or clips, delete `analysis/music.*` and `analysis/clips/<n>.*`.** They are cached by name and `--rebuild` does not refresh them.

## Check before sending

- `check_cuts.py` prints no `BAD` line, in both formats.
- `finish.sh` reports about -14 LUFS with a peak at or under -1 dB.
- A contact sheet of the finished file, in both formats: every head inside its frame, no blurred text, nothing blue left over, no scene showing the same shot as its neighbour.
- Only features the app really has. No invented view counts, earnings or user numbers.
- Say plainly what is still open: the music license, sample text, a feature that is not live yet.
