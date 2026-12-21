# Third-party notices

## Mediabunny

Style My Video uses [Mediabunny](https://github.com/Vanilagy/mediabunny) for browser-based MP4 and WebM media encoding.

Mediabunny is licensed under the Mozilla Public License 2.0 (MPL-2.0). Its license text is distributed with the dependency in `node_modules/mediabunny/LICENSE` and is available at <https://www.mozilla.org/MPL/2.0/>.

## Bundled fonts

`public/fonts/` contains Latin subsets of the following typefaces, taken from the Fontsource npm packages (version 5.3.1). Each licence text is in `public/fonts/licenses/`.

| Typeface | Licence |
|---|---|
| Inter | SIL Open Font License 1.1 |
| Bricolage Grotesque | SIL Open Font License 1.1 |
| Plus Jakarta Sans | SIL Open Font License 1.1 |
| Space Grotesk | SIL Open Font License 1.1 |
| Anton | SIL Open Font License 1.1 |
| Bebas Neue | SIL Open Font License 1.1 |
| Oswald | SIL Open Font License 1.1 |
| Archivo Black | SIL Open Font License 1.1 |
| Instrument Serif | SIL Open Font License 1.1 |
| Playfair Display | SIL Open Font License 1.1 |
| DM Serif Display | SIL Open Font License 1.1 |
| JetBrains Mono | SIL Open Font License 1.1 |
| Caveat Brush | SIL Open Font License 1.1 |
| Permanent Marker | Apache License 2.0 |

## Design inspiration (no code reused)

The 2026-12 procedural-SFX categories (`soundCategories` in `public/motion.js`) and the Fire Wipe / Lightning Flash / Frost Spread / Pixel Shatter clip effects (`public/effects.js`) were modeled on the category taxonomies of two MIT-licensed projects, reimplemented from scratch for this editor's own Web Audio and Canvas2D pipelines:

- [earshot](https://github.com/Leonxlnx/earshot) by Leon Lin (MIT) — procedural sound-effect categories.
- [pixelfx](https://github.com/patch-gg/pixelfx) by Patch (MIT) — categorized canvas effect taxonomy.

No source files from either project are vendored in this repository.

## Adapted code: spring easing

`spring()` and the `springSmooth`/`springBouncy`/`springSnappy` presets in `public/keyframes.js` are a closed-form damped-spring step response adapted from `skills/motion-broll/engine/motion.js` in [Barty-Bart/motion-graphics](https://github.com/Barty-Bart/motion-graphics) (MIT), retuned for a normalized 0–1 duration instead of real seconds. The rest of that project (headless-Chromium/ffmpeg B-roll rendering, SAM 2.1 object separation) is an offline agent pipeline with no counterpart in this browser editor and was not used.
