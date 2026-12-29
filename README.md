# Nicholas Wan’s portfolio

[Live site](https://nicholaswan.me/) · [Deployment status](https://github.com/nicholas-wan/web/actions/workflows/pages.yml)

The portfolio is a static site on GitHub Pages. Edit the root HTML, shared fragments in `partials/`, and source files in `assets/` and `journals/`. The build generates `dist/`. Keep it out of Git.

## Local preview

From the repository root, use Windows PowerShell 5.1 and Node.js.

```powershell
powershell.exe -NoProfile -File tools/site.ps1 check
node.exe tools/preview-server.mjs
```

Open [localhost:4321](http://localhost:4321/). The preview server resolves extensionless URLs such as `/travel`. Pass a different port as the last argument if needed.

## Build and deployment

Install test dependencies once and after lockfile changes.

```powershell
Push-Location tools/tests/browser
npm ci
npx playwright install chromium webkit
Pop-Location
```

Tests start a separate server. Choose a free port and use one local browser worker.

```powershell
$env:PW_PORT = '4398'
$env:PW_WORKERS = '1'
powershell.exe -NoProfile -File tools/site.ps1 quick
```

| Task | Purpose |
| --- | --- |
| `build` | Regenerate the site while editing. |
| `check` | Rebuild from scratch and verify pages, links, assets and size limits. |
| `quick` | Before a push, verify the build, run unit tests and check affected browser cases. |
| `test` | Run the full suite after broad changes or edits to shared tooling. |

After changing browser tests, run `npm run quick:record` in `tools/tests/browser` and commit the refreshed `test-resources.json`. Push to `master` to start the Pages workflow. All three browser groups must pass before deployment.

## Editing the site

- **Layout.** The build owns the document head, cache versions and generated navigation. Keep route-specific styles inside their marked blocks in `assets/css/custom.css`.
- **Photos.** Edit originals under `images/` or `images-webp/`. Adjust the focal point before cropping. Remove only the changed photo’s old 480, 800 and 1200 px variants. Regenerate them with `python tools/images/make-responsive-variants.py`, then run it with `--webp-tiers`. Check the diff for unrelated images. Keep generated WebP sources tracked and record edits in `docs/photo-edits.csv`.
- **Mono Squash.** The game builds and ships separately. Web owns its project card, menu links and redirect. Verify that `/#squash` opens the game and `/squash#example` keeps the invite fragment.

## Travel journals

1. Copy `journals/_template.html` to `journals/travel_YYYY_destination.html`. Keep the content fragment and compatibility classes. The shared shell supplies the surrounding page.
2. Set the banner focus and add an ordered entry in `journals/manifest.json` with `contentOnly: true`. Add the destination to `assets/js/travel-map.js`.
3. Update photo tags and the controlled vocabulary in `journals/`. Use approved covers from `journals/explore-covers.json`. Rebuild and check the phone crop, search results, gallery and map.

## Owner preferences

Check the phone layout first, then desktop with a mouse. Keep phone text at least 12 px, preserve the existing navigation and avoid unnecessary decorative motion. Keep public URLs stable. Leave analytics, SEO and résumé downloads out of scope.

## Dead ends and hidden dependencies

- Keep LF line endings. CRLF can put otherwise unchanged assets over the CI size limits.
- Only referenced images ship. Check the generated page before diagnosing a missing image.
- Published CSS loses ordinary comments. Check selectors when verifying bundle ownership.
- Journal tall tiles need both the travel and Guangzhou classes. Animated journal media uses `data-poster` so offscreen previews load lazily.
