# Web portfolio

Keep game releases, relay tooling, recordings and gameplay tests in Mono Squash. Preserve the portfolio card and /squash redirect with invitation fragments.

- Work on `master` unless the user requests another branch. Preserve unrelated changes and existing public URLs.
- Edit source files, never `dist/`; it is generated and ignored.
- Always give Nicholas a direct, clickable link for inspecting web changes in Chrome. Label localhost previews and live pages clearly, and deep-link to the affected view when possible.
- For every frontend change, serve annotated before-and-after mockups side by side on localhost. Explain what changed and where to look, include matched playback for motion changes, and link to the working page. Verify the Chrome link, leave the preview running for inspection, and include the localhost URL in the final reply.
- `tools/site.ps1 check` is the clean build plus verification. CI also runs the unit and browser tests on every push and does not deploy if one fails. Before pushing, run `tools/site.ps1 quick`: build, verification, unit tests and only the browser tests that load the changed files (set `PW_PORT` if port 4321 is taken). `tools/site.ps1 test` runs everything CI runs; use it for build, tooling or wide changes. Use one local browser worker. After adding or changing tests, run `npm run quick:record` in `tools/tests/browser` and commit `test-resources.json`.
- On Windows, run these with `powershell.exe -NoProfile -File tools/site.ps1 check` (or `quick`, `test`) to match CI's Windows PowerShell 5.1. A PowerShell 7 pass alone is insufficient: their `ConvertFrom-Json` pipeline enumeration differs for root arrays.
- Read the README's "Owner preferences" and "Dead ends and hidden dependencies", then the page's file in `docs/contracts/` (and `site-wide.md` for anything shared) before changing site content, behavior, layout, travel journals, the atlas, or shared assets. Their recorded UX decisions are intentional constraints. Record new decisions in the same file.
- Read the README's "Build and deployment" section before build, image-pipeline, deployment, or repository-size work.
- Read the README's "Travel journals" section and the complete `journals/_template.html` before structurally changing or adding a journal.
- Commit and push completed, verified work to `master` by default. Nicholas has given standing authorization to push this repository.
