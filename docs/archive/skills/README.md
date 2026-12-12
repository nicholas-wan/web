# Skills and Education

Archived 12 December 2026. This folder keeps the last local version of the page, including the technology list and education entries, outside the published site. The root build uses only the redirect in `partials/skills-redirect.html` for old Skills URLs.

- `skills.html` is the original content source. Its image paths are relative to the project root.
- `skills.css` contains the four route-specific sections of the stylesheet. They depend on shared site typography, spacing and icons. The original school logos remain in `images/education/`.
- The last published version is in Git at `701786f`. The local layout archived here has the examples beside the introduction and technology grid.

## Design notes at archival

- Skills (owner decisions): summaries have no links (no "View … case study"); details always visible; no phone toggles, eyebrows, tag lists or tool-logo lists (`verify.ps1` enforces).
- Skills, Tech stack, Education headings: quiet left-aligned Merriweather; Skills is the page title and uses the shared opening scale. On phones under 421px the Tech stack is two columns and an odd last tile spans the row (14 Nov 2026), so Microsoft 365 no longer sits alone.
- Skills, 12 Dec 2026. Keep the four examples in one list with serif headings and fine rules. At 981px and wider put the introduction and three-by-three technology grid beside the list. On smaller screens the examples precede the tools. Education stays full width. Use plain headings without icons. The tech stack already has icons.
- Skills local revision, 12 Dec 2026. Leave the threat hunt outcome on Work. Keep the short cybersecurity introduction and leave the skill examples unboxed. Keep Claude Code and Codex in Full-Stack Engineering. Go directly from the introduction to the summaries without a diagram or walkthrough. Keep the four independent summaries visible. Group the nine technologies on one surface and leave the education entries unboxed.
- Skills copy (12 Dec 2026). Cover product decisions, model evaluation, full-stack development and analyst review in four short summaries. Mention coding tools only alongside the personal apps. Keep the examples public and omit internal names and evaluation results. Keep summaries within three lines on desktop.
- Skills has no generated banner; its `Capabilities` eyebrow gives hierarchy.
- One Skills hover (26 Nov 2026 consistency pass): Education cards take the quiet border and surface tint (`#c8d2d0`, `#f5f7f5`, 220ms), with no lift; the Education cards' 3D pointer tilt in `listing-effects.js` (also on the old travel cards) was removed as close to the declined decorative effects, and `verify.ps1` now rejects it. The Tech stack heading keeps its panel and takes Education's 1.1 leading.
