# Asset library

```
assets/
  sources.json        every known source: download | vendor | link, with license notes
  catalog.json        generated: every downloaded asset (library record schema) + link-only sources
  captions/ transitions/ templates/ fonts/   (filled from component repos, see registry.json)
  vfx/                Kenney particle + emote packs (CC0)
  3d/                 Poly Haven HDRIs/models/textures, Kenney food kit, Khronos glTF samples
  sfx/                Freesound CC0 + Kenney sound packs
  motion-components/  registry.json (896 React/Remotion components) + vendor.lock.json; repos in _vendor/
```

Binaries are git-ignored. On a new machine:

```bash
npm run assets:fetch     # downloads + clones (cached; --only=polyhaven,kenney,khronos,freesound,vendor; --force)
npm run assets:catalog   # rebuilds catalog.json and registry.json
npm run assets:search -- whoosh --category=sfx --redistributable
```

Every asset folder has a `metadata.json` with the record from the library spec (id, name, category, style, format, resolution, fps, alpha, source, license, commercial_use, redistribution_allowed, tags, preview, file) plus `source_url`, `author`, `attribution`. See `../LICENSES.md` before adding a source.

## Collections and previews

- `npm run assets:collections` fills the brief's first-library checklist into `assets/collections.json` (10 targets, all met: kinetic typography 107/100, subtitle styles 50/50, transitions 107/50, SFX 120/50, VFX overlays 64/30, 3D 74/25, intros/outros 83/25, storytelling 110/20, meme/emoji 37/20, product promo 89/20).
- `npm run assets:previews` writes a waveform PNG for each sound and a thumbnail for each image into `assets/_previews/` and links them as `preview` in `catalog.json`.
- Fonts: `fonts/` holds licensed font files; the engine's own fonts (Anton, OFL) live in `src/fonts`.
