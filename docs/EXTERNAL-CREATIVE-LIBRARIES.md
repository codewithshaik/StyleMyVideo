# External creative libraries

StyleMyVideo uses three distinct sources:

| Source | Location | Purpose |
| --- | --- | --- |
| Native editor | Existing `public/` modules, fonts and project media | Existing behavior and assets, unchanged |
| Creative media | Sibling `kids-shorts-studio/_creative_assets/ASSET_INDEX.csv` or `STYLE_MY_VIDEO_ASSET_LIBRARY` | Licensed SFX, music, graphics, LUTs, fonts and references; existing editor Assets tab |
| Claude skills backup | Ignored `.external-libraries/claude-skills-library/` | Optional private Markdown instructions and references |

The skills repository is a Markdown-only backup, not a distribution of sound files,
renderers, dependencies, or executable scripts. It is not served to the public website
or the deployed MCP handler. Licenses and reference documents are kept intact in the
local snapshot. No media is copied, downloaded at editor startup, or automatically
added to the timeline.

## Synchronize

Download the latest main-branch ZIP from
[claude-skills-library](https://github.com/codewithshaik/claude-skills-library)
using the authenticated GitHub Code → Download ZIP control. Then run:

```sh
python3 scripts/skills-library.py sync ~/Downloads/claude-skills-library-main.zip
python3 scripts/skills-library.py status
```

The importer validates the embedded GitHub revision, accepts only documentary files,
rejects unsafe paths and symlinks, hashes each file, and retains snapshots by commit.
It publishes a local JSON index only after a successful import. Existing snapshots
are not overwritten with different contents. Updating the external source does not
modify the native editor files or the existing media catalog.

## Use on demand

```sh
python3 scripts/skills-library.py search "motion"
python3 scripts/skills-library.py show motion-stack
python3 scripts/skills-library.py assets "whoosh" --limit 10
```

The indexed skill entry points and references are inside
`.external-libraries/claude-skills-library/snapshots/<commit>/`.
Choose the right guidance for the task rather than applying every skill:

- **Motion, transitions, SFX, music:** motion-pack, motion-stack, spec-to-loop.
- **Composition, visual direction, typography:** frame-design, story-script.
- **Captions, render/export:** relevant Remotion guidance; prefer compatible native functionality.
- **Interactive animations:** relevant Rive guidance only if the task calls for it.
- **Social, analytics, avatar, publishing and other skills:** retained for optional use, not activated by default.

The copied documentation may describe tools or files not present in the Markdown-only
backup. For example, motion-pack's library and executable version may differ from
the already staged media. Do not assume skill metadata establishes installation,
runtime compatibility, or commercial-use rights. Review upstream license evidence
and dependencies before adopting additional implementations. Use existing editor
Assets controls to audition and apply media individually.
