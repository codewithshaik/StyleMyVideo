---
name: studio-kinetic
description: Make a "Studio Kinetic" creator reel with the StyleMyVideo motion engine. It has a glowing 3D hook title, the speaker cut out on a designed stage with a light line over a heavy glowing word behind the head, full-screen inserts, picture cards and graphic sections, duotone/halftone/pixel transitions, and a bracketed end word. There are three themes from three reference reels: neon-blue, studio-red and burgundy. Use it when someone asks for this template, for a "stage" or "glowing words" reel, or to restyle a talking-head clip like those references.
---

# Studio Kinetic

This skill drives the `studio-kinetic` preset of the motion engine (`motion-engine/`). Read these alongside it:
- `style-sheet.md` for the whole style: structure, stage, type, decorations, transitions, sound.
- `references/neon-blue.md`, `references/studio-red.md`, `references/burgundy.md` for a shot-by-shot breakdown of each reference reel, with the engine kind used for every element.
- `assets.json` for fonts, palettes, music, SFX and insert images, with licences.
- `template.json` for the machine-readable template the MCP studio lists, with themes, swatches and params.

## 1. Pick the theme
| Theme | Choose it when | Look |
|---|---|---|
| `neon-blue` | dark, techy, "glow", default | black stage, blue glass card, blue glow word, cyan drain |
| `studio-red` | bright, clean, brand or agency | white studio, red italic words, picture cards, light streak, phone frame |
| `burgundy` | warm, story or confession, "pink"/"maroon" | maroon spotlight, cream word, arc text, boxed words, poster collage with sunglasses |

## 2. Inputs
- **Required:** a talking-head video, as an absolute path. The engine transcribes it and cuts the speaker out.
- **Optional:** up to 6 photos.
  - The first ones become full-screen inserts or the picture card.
  - The last three become the social cards.
- **Optional:** a music bed. Use `jobs/_media/music/beat-144.wav` at volume 0.22 under speech.
- Never use media from the reference reels, film posters or other copyrighted characters. The library's public-domain and CC0 images are listed in `assets.json`.

## 3. Run it

**From the MCP studio (Style My Video):**
1. Open the project studio and pick the template under *Motion templates* (Studio Kinetic, then a theme).
2. Give the footage path.
3. Press **Render & verify**.

The `render_with_motion_engine` tool also takes `template: "studio-kinetic"` and `theme`.

**From the engine's own MCP:**
- `motion_make_video` with a prompt such as "studio kinetic reel, burgundy" picks this preset and the theme.
- `motion_create_job` with `preset: "studio-kinetic", params: {theme}`.

**From the command line:**
```bash
cd motion-engine && npm run test:media -- space,archive,property,product,music   # once, fetches the library
mkdir -p jobs/my-reel && $EDITOR jobs/my-reel/manifest.json                       # see assets.json → example.manifest
npx tsx src/pipeline/batch.ts --jobs=my-reel
```

## 4. Params (manifest `params`)
| Param | Default | What it changes |
|---|---|---|
| `theme` | `neon-blue` | colours, section layouts and transitions |
| `hookLines` | first phrase | the two lines of the 3D hook title |
| `hookSec` | 0.55 | hook length |
| `sectionSec` | 2.2 | how long a section runs before the next transition |
| `wordsPerPhrase` | 4 | words per line/word pair |
| `endWord` / `endSmall` | last keyword / `To` | the end card |
| `hx`, `hy`, `hh` | 0.5, 0.42, 0.075 | where the speaker's head sits and how big it is |
| `sfx` | true | whoosh on cuts, pop on big words, click on select boxes, riser into the end |

## 5. Rules
1. **Big word behind the head.** The `big` scene's z sits below `subject`. Outline words in studio B go in front.
2. **Line and word pairs.** The light line is the words that lead into the keyword; the big word is the phrase's keyword.
3. **Every section change is a designed transition** (drain, halftone, pixel cut or streak), never a plain cut. Each has a whoosh with its peak on the cut.
4. **One colour family per theme.** Don't mix themes in one video.
5. **Loudness** is −14 LUFS with a true peak of −1.5 dBTP or lower. `motion_check_job` measures it.

## 6. Check before handing over
- Run `motion_check_job` (or `checkJob`). It must be ok, at about −14 LUFS.
- Look at a contact sheet: `ffmpeg -i out.mp4 -vf "fps=2.5,scale=216:-1,tile=9x4" -frames:v 1 sheet.jpg`. Check that:
  - the big word is behind the head and never cut off at the frame edge
  - the line is readable
  - no section is empty
  - the end card shows
- Optional: compare against a reference with `eyes compare <ref-id> <render>`. A talking-head clip will differ in words per minute and length; that's expected.
