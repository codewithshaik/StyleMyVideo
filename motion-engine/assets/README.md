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
