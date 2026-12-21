---
name: app-promo
description: Make a product film for an app or tool (like a launch reel) with the app's own screens, captions and layouts, where every cut, click and card lands on the beat. 9:16 and 16:9, from one or two talking-head clips and optional screenshots.
---

# App Promo

A 43-second product film in 13 scenes. Read `style-sheet.md` for the look and `references/auto-clipper.md` for the scene list.

## Make one

```json
{"id": "my-promo", "preset": "app-promo", "fps": 60, "duration": 42.9333,
 "clips": ["/path/talk-a.mp4", "/path/talk-b.mp4"], "photos": ["/path/screen-1.png"], "aspectRatios": ["9x16", "16x9"]}
```

`npm run build-job -- --job=my-promo`, or in the MCP `render_with_motion_engine` with `template: "app-promo"`.

- **clips**: vertical talking-head footage, at least 13 s each. Faces are tracked, so every crop keeps the speaker framed. Light the footage well: the stage is dark.
- **photos**: screenshots for the tilted wall, about 1360x1500. Crop out account names, emails and other people's thumbnails first.
- **music**: optional. Without it the engine synthesises the film's own track. Your own track must start on a beat; set `params.bpm` to its tempo and `duration` to match.

## Tweak it

`jobs/<id>/timeline.json` holds one scene per part (`05-carousel`, ...). Change `params.text` (`eyebrow`, `l1`, `l2`, `sub`) or `params.items` and render again.
To reorder, or hold a scene longer, pass `params.parts` in the manifest: `{"kind": "layouts", "beats": 12, "items": ["fill", "smart", "streamer"]}`.
Scene lengths are in whole beats, so nothing can fall off the grid.

## Rules

1. Only show features the app really has. No invented numbers or user counts.
2. Keep each headline to two short lines: white, then blue.
3. One new thing per beat at most; hold a layout for two.
4. Check with `motion_check_job` (cuts within a frame of the beat, sounds within 25 ms, -14 LUFS), then look at frames from every scene in both ratios.
