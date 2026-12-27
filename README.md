# Nicholas Wan's website

Static personal site. `tools/site/build.ps1` builds `dist/` from the root pages and `journals/`; GitHub Actions verifies and deploys it to GitHub Pages.

## Commands

```powershell
powershell.exe -NoProfile -File tools/site.ps1 check  # clean build + verify (Windows PowerShell 5.1)
powershell.exe -NoProfile -File tools/site.ps1 test   # check + unit + browser tests: everything CI runs (after the build, verify and unit tests run beside the browser tests; about 2.5 min)
powershell.exe -NoProfile -File tools/site.ps1 quick  # build, verify, select local units and run affected browser tests
.\tools\site.ps1 build          # build only (-Clean to start fresh)
.\tools\site.ps1 verify         # verify an existing dist/
node tools/preview-server.mjs   # preview dist/ at http://localhost:4321 (plain static servers 404 the extensionless URLs)
```

CI then runs these; run them before pushing, after a build, from `tools/tests/browser` (first `npm ci` and `npx playwright install chromium webkit`):

```powershell
npm run test:unit   # every tools/tests/*.test.cjs file
npm test            # Playwright starts its own server. Set $env:PW_PORT = '4398' if 4321 is busy.
```

Browser test conventions (23 Dec 2026, when the full local run went from 332 s to about 130 s):

- Every spec requires `./fixtures.cjs`, not `@playwright/test`. The fixture stores the reader's "Hide map" choice with an init script; the config's `storageState` did the same through a hidden page in every test, about half a second each. A spec that sets its own `storageState` (`journal-map.spec.cjs`) is left alone.
- No trace is recorded unless a test is retried (`trace: 'on-first-retry'`; CI retries twice). Recording every test cost about a fifth of the run and hid three races that only showed without it. To trace a local failure, rerun it with `--trace on`.
- A test tagged `@chromium-only` is skipped by the `webkit-smoke` project. WebKit is there for iPhones, where every browser uses it (owner, 23 Dec 2026: "desktop safari is not my priority. desktop chrome, or iphone safari / chrome"). So tag a test that only uses desktop widths with a mouse, and logic that cannot differ by engine (state machines, redirects, markup). Phone and touch tests stay in WebKit, as do a few engine checks that run at the default width: date handling, the search retries, the Home fonts and the Travel crash guard.
- No test is kept only for keyboard or focus handling, reduced motion, old addresses or printing (owner, 23 Dec 2026: "im not optimizing for keyboard tests, and reduced motion, old bookmarks, print layouts"). The 20 that were only that, `print.spec.cjs` among them, were removed; tests that check those beside mouse or touch behaviour stay. The behaviour itself is unchanged, so do not remove the redirects or the print rules on the strength of this.
- `tools/site.ps1 quick` is the check before a push (owner, 23 Dec 2026: "do the tests for only page change. but if shared module change, test those relevant pages"). `tools/tests/browser/quick.cjs` takes the files changed since `origin/master`, committed or not, and runs only the tests that load them. `test-resources.json` holds what each test loads (pages, scripts, stylesheets, data, image folders), recorded from a Chromium run. A page's own file picks that page's tests; a shared file picks the tests of every page that uses it; a change to `custom.css` counts only for the route bundles whose lines changed. Docs pick nothing. Build and test tooling, the navigation and footer partials, and anything that cannot be mapped run the whole suite. `node quick.cjs --dry` in `tools/tests/browser` prints the choice without running it. CI still runs every test on every push and does not deploy on a failure, so `quick` trades a small risk of a failed deploy run for the shorter wait; use `test` before a large or risky push.
- After adding or changing tests, run `npm run quick:record` in `tools/tests/browser` (one Chromium run, about 1.5 min) and commit `test-resources.json`. Until then a spec edited since the last recording runs whole in every quick run, which is safe but slower.
- The run is limited by processor time, not waiting. Six workers is the local default (175 s with four, 137 s with six, about 129 s with eight or twelve on 6 cores); `PW_WORKERS` overrides it. Chromium on the graphics card (`--enable-gpu --use-angle=d3d11`) was tried and gave nothing (87 s against 85 s for the Chromium project) and changed one canvas reading, so it is not used.
- The Travel atlas sets `data-map-idle` on its canvas when no layout, flight or timer is pending (`travel-map.js`); `travel.spec.cjs` waits on it. Nothing on the page reads it.

CI runs browser tests on four Windows runners with `PW_SPLIT=a|b|c|d`. Group d is the squash match: it is published at its own address, so a failure there shows red on its job but does not stop the site's deploy (run the squash specs before publishing the match). The groups in `tools/tests/browser/playwright.config.cjs` balance elapsed time across the runners. Group `a` also uploads the site. Group `d` is the squash match alone: its tests play real points on two pages at once and starved the others in `c`. Group `c` picks up every file outside `a`, `b` and `d`, including new specs. Leave `PW_SPLIT` unset locally to run the full suite. When rebalancing, compare several recent runs and verify that `playwright test --list` for the three groups covers the full list exactly once.

### Test audit, 23 December 2026

The browser suite went from 469 to 453 runs across Chromium and WebKit. In consecutive six-worker runs on one local build, the revised suite took 156 seconds and the original took 187 seconds. An earlier original run took 285 seconds, so the machine's load matters.

Journal facts and caption ownership share the existing cover visits. The Work walkthrough samples 18 moments at each of the same seven widths on three pages. Home typography, Projects downloads and two successive missed squash returns share their setup too. Tests of first loads, failures and retries still start independently.

Several checks could pass when a list was empty, a timeout expired, a prior hover was still active or a download arrived before the interaction. The checks now require the expected items, the history or layout event, the specific map pin and a genuinely pending request. Album checks count each cover request, even duplicates. The squash browser test uses a repeatable opening rally. Its unit suite checks four central drives directly because a simulated match can miss the middle altogether. The globe test retains its frame sequence and reuses its canvas methods and path buffer.

Quick selection follows inline transitions into House and Pre-wedding, both image source trees into `/images/`, and shared map and journal inputs into Photo Detective. Game-only changes select the two game tests. Recording writes once per test and rejects filters, CI splits, focused tests, missing specs and edits made during a run.

#### Second review, 23 December 2026

Two Personal checks now share the same page visit as the linked galleries. The gallery tests exercise a late zoom decode after moving to the next photo, check that a zoomed swipe moves the image, and verify which fallback actually loaded. Search checks the selected journal and blocks stale pagination during typing. Travel checks the scene handoff on both sides of its deadline. Photo Detective checks the map, daily year choices, clue answer and all five shared IDs.

Four tests passed only on retry in [the first CI run of this review](https://github.com/nicholas-wan/web/actions/runs/51248605269). The atlas test now installs both request handlers before focus can warm the map. The homepage tests check the download separately from the frame-limited animation. Travel's failed download and its fallback are covered once, together with the retry. Projects checks both motion settings before reloading, then verifies the selected tab after reload. To repeat those four cases under load, run this from `tools/tests/browser` after building.

```powershell
npx playwright test --project=chromium -g "a cold atlas keyboard|Desktop rotation can be|Travel retries a failed|Work and Personal load" --repeat-each=6
```

The [next run](https://github.com/nicholas-wan/web/actions/runs/51250011198) showed two remaining timing issues. Work's first download sometimes went unobserved, and squash could play a queued shot while the test was reading the previous key. Work and Personal now hover the live link after Playwright verifies its position and wait for a successful download. Squash uses the same controlled game clock for key selection and scoring. To repeat both checks and the shared scoring path, run `npx playwright test --project=chromium -g "Work and Personal load|only keys start|a missed return awards" --repeat-each=6`.

A journal map change used to select every journal. It now runs the affected journal and Photo Detective, which also reads the map. MapLibre changes follow the published `assets/vendor/` paths. The game and its Travel invitation both use `contours.svg`, so both are included. To inspect these choices from `tools/tests/browser`, run each command separately.

```powershell
node quick.cjs --files journals/maps/travel_2025_japan.json -- --list
node quick.cjs --files vendor/maplibre-gl/maplibre-gl.js -- --list
node quick.cjs --files assets/photo-detective/contours.svg -- --list
```

Run `tools/site.ps1 quick` with a free port and `PW_SPLIT` unset. A busy port used to let another checkout supply the pages. An inherited split or a focused test could silently narrow a run. Local checks now reject those conditions. Use `npm test` directly with `PW_SPLIT` to reproduce a single CI group. The unit command discovers new test files automatically. During `npm run quick:record`, Playwright's result counts must match the unique recorded titles, including in files where only one test skipped the shared fixture. A skipped or flaky test also prevents replacing the map.

To verify, run the Windows PowerShell `test` command above with a free `PW_PORT`. From `tools/tests/browser`, run `npm run quick:record` with `PW_SPLIT` unset after changing browser tests. Check `node quick.cjs --files assets/photo-detective/rounds.js -- --list` for just the two game tests. Use `assets/js/page-transitions.js` in the same command to check both albums. For the previous intermittent hover failure, run `npx playwright test journal-map.spec.cjs -g "pointing at a route stop" --repeat-each=5`.

#### Third review, 23 December 2026

Five Chromium cases now share visits with related checks. All WebKit cases remain. Journal covers also check place filters, one Chengdu phone visit checks both one-photo controls and place tabs, and two map checks reuse the loaded maps. Personal's navigation preview also checks the House photo count. Test the map at its 1279 and 1280 pixel boundary, then hide it and reload. The suite verifies the stop names, route numbers, actual images, failed map requests and absence of a second library download.

The Work walkthrough still measures 18 positions at each of seven widths. It checks each scene after seeking, batching the layout reads in the browser. Projects delivers a late carousel event after cancellation and resets Finance while its script is still pending. Footer tests hold the script until the original photo markup has been laid out. Menu checks verify destinations and brief accidental openings. Missing cards, repeated photos and empty artwork no longer satisfy the updated checks.

On a busy WebKit run, the search retry check timed out while the photo index was still loading. The test now checks the second request and the re-enabled retry button before retrying again. It waits for the successful download before checking the results, query and focus. Run `npx playwright test discovery.spec.cjs -g "survives a second failure" --repeat-each=6` in `tools/tests/browser` to exercise both engines.

The Work and Squash hover check timed out on the hosted runner while waiting for the caption to become opaque. It now hovers the settled target and uses the same reveal check as the neighbouring test before checking opacity. The pointer must still be over the caption after the leave timer. Repeat with `npx playwright test hero-finds.spec.cjs -g "four destinations" --repeat-each=8 --workers=4`.

Two Work shortcut checks raced the scripts on the destination page. The stationary-pointer test now waits for the new navigation controls and verifies that the pointer is over Work before timing the closed menu. The demo link test waits for the destination's shortcut module before checking the scroll. Both keep the 90% visibility requirement. Run `npx playwright test navigation-shortcuts.spec.cjs -g "stationary mouse|crossing a tab" --repeat-each=5 --workers=4` to repeat them.

The iframe also waits for the Work document to reach DOMContentLoaded before checking the title. The Work and Personal hover test uses a window wide enough for the full Work picture and checks that the first hover starts each request, then verifies successful completion separately. Repeat with `npx playwright test navigation-shortcuts.spec.cjs hero-finds.spec.cjs -g "stationary mouse|Work and Personal load" --repeat-each=4 --workers=4`.

Across three hosted runs, group C took 188, 192 and 197 seconds. Journal covers and page openings moved to A. After the homepage additions, B took 196 and 208 seconds against 128 and 132 for A, so navigation shortcuts now also run in A. New specs still run in C. Compare the unsplit list to the three groups after changing this assignment. The engine, file and test title identify a run.

The quick selector compares both sides of the canvas block in `main.js` with the Git base. An edit confined to that block selects Home. Explicit `--files assets/js/main.js` has no diff and keeps shared coverage. Journal theme cards select Travel. Search vocabulary, tags and reviewed covers select Travel and the game, which reads the index. Repeated `--files` options are combined, and a misspelt flag or ambiguous base stops the run. New recordings reuse resource numbers for unchanged paths to reduce unrelated diffs when random photos change.

Run the Windows PowerShell `test` command above for full verification and `quick` before pushing. From `tools/tests/browser`, run `npm run test:unit` for selector, map and simulation checks. These examples exercise selection, the group inventory and timing-sensitive interactions.

```powershell
node quick.cjs --files journals/explore-themes.json -- --list
node quick.cjs --files journals/photo-tags.json -- --list
npx playwright test --list
foreach ($group in 'a','b','c','d') {
    $env:PW_SPLIT = $group
    npx playwright test --list
}
Remove-Item Env:PW_SPLIT
npx playwright test -g "at 1280px the map|walkthrough keeps|Desktop: a clicked|crossing a tab|defers distant|defer distant" --repeat-each=3
```

## Layout

- `assets/` styles, scripts, fonts, downloads · `images/` source media · `images-webp/` WebP overlay the build prefers
- `journals/` journal fragments, manifest, photo tags, template · `partials/` shared fragments
- `tools/` build, verify, image, map and font tooling · `docs/photo-edits.csv` photo-edit log
- `dist/` generated; never edit or commit it
- `lab/` local-only prototypes and review pages (git-ignored); lab paths named below exist only on the machine that made them

## Editing photos

Edit under `images/` (or `images-webp/`), delete its `-480`/`-800`/`-1200` siblings (`.jpg` or `.webp`), run `python .\tools\images\make-responsive-variants.py` and then the same with `--webp-tiers`, then `git checkout --` any sibling it re-encoded for a photo you didn't touch. Prefer a tile's `--focus-x`/`--focus-y` to cropping pixels. Log grades, crops and removals in `docs/photo-edits.csv` with their commit; removals never touch people.

## Owner preferences

Decided 16–17 Oct 2026; do not propose otherwise. Details are under [Behaviour contracts](#behaviour-contracts).

- Hero: desktop buttons stay 3rem icon circles that reveal their label on hover (phones keep the pills); copy is approved text; the canvas keeps its calm signals. Two buttons since 10 Nov 2026 (owner: "next to the view selected work maybe can also add a projects icon"): selected work, then Projects.
- Motion is calm and earns its place; decorative effects (magnetic buttons, spotlight grids) are declined, and there are no decorative entrance reveals; the staged hero entrance and, since 16 Dec 2026, the Personal sketches drawing themselves are the two approved exceptions.
- Pages crossfade in 220ms with no black load wait; desktop tab-page titles glide into place.
- Work keeps the contact line off the page. The full detection charts play one at a time inline, with no "simulated" note. Phishing domains leads the three charts. Its fake keeps the padlock (most phishing sites use HTTPS).
- Skills and Education were archived on 12 Dec 2026. The source and design notes are in [docs/archive/skills](docs/archive/skills/). The build keeps old Skills bookmarks working through a static redirect to Projects.
- No Work section-shortcut row (declined 18 Oct 2026).
- No homepage sections drawn as constellations (option "F", the owner's own idea; dropped 17 Nov 2026, owner: "doesnt look that professional"): the hunt lens and sonar already give the hero its own idea.
- Personal: the Notebook timeline (16 Dec 2026) keeps cards still and photos at full colour. A teal marker and changing paper colour follow the reader, and each sketch draws itself once on arrival. Galleries have no photo controls. See [Personal](docs/contracts/personal.md).
- No skip link, no change to the homepage cards' focus ring; return-to-top stays on phones (except Work, Travel, journals, Personal and Projects, where it is hidden), and steps aside once the footer is on screen so it never sits on the contact row (14 Nov 2026; at every width since the footer band of 17 Nov 2026, whose desktop icons sit at the right, where the button is).
- Every gallery or card image ships `-480`/`-800` siblings with a `sizes` matching its slot.
- Phone text never drops below 12px; section headings on a page share one style.
- No SEO, analytics or resume-PDF work.
- Not optimised for accessibility (owner, 16 Nov 2026: "key is for mobile > desktop view (with mouse)"): no accessibility audits and no keyboard-only or screen-reader-only work (focus rings, ARIA, tab order, WCAG fixes). The phone view comes first, then the desktop view used with a mouse.

## Build and deployment

Root HTML files are legacy content sources; `tools/site/build.ps1` generates `dist/`.

### Build notes

- Match CI on Windows with `powershell.exe -NoProfile -File tools/site.ps1 check`; a PowerShell 7 pass is not enough. In 5.1, `@(...)` around a root-array `ConvertFrom-Json` nests it: assign the result directly. 5.1 reads the `.ps1` files (no BOM) in the ANSI codepage, so keep `tools/site.ps1` and `tools/site/*.ps1` ASCII and write other characters as `[char]0x..` (`verify.ps1` fails on any other byte).
- Builds are incremental (`assets/fonts` and `assets/icons` are mirrored, so a removed source file also leaves `dist/`); use `build -Clean` after removing other files or to reset.
- `-Output` must be a `dist*` folder directly inside the repo, as `-Clean` empties it.
- Speed (15 Nov 2026, measured on this laptop; output byte-identical before and after): `check` 28 s to 15 s, clean build 16 s to 8 s, unchanged rebuild 13.5 s to 6 s. Windows PowerShell 5.1 is slow at per-item work, so keep hot loops (per photo, per image, per reference) free of: a scriptblock passed to `[regex]::Replace` (it was rebuilt on every call; `ConvertTo-JsonString` alone cost 6 s), `Where-Object`/`ForEach-Object`/`Select-Object` pipelines (use `foreach`, a dictionary or a `HashSet`; verify's cover lookup scanned every review per cover, about 7 s), and `Join-Path`/`Test-Path`/`Get-FileHash`/`Add-Member` (use string joins, `[IO.File]::Exists`, `Get-FileSha256` in `common.ps1` and `PSObject.Properties.Add`). To find a slow step, time a copy of the script with a stopwatch line before each top-level statement. Images in `dist/images` are hard links to their sources (15 Nov 2026, same output): fresh copies made antivirus scan each one again when verify first hashed the discovery thumbnails, about 4 s, so `check` went from 17 s to 12 s. Never edit a `dist/` image in place; that edits the source. Off the repo's volume the build copies instead. Second pass (26 Nov 2026, same laptop, median of 3, all 2,979 `dist/` files byte-identical): verify 6.8 s to 3.2 s, clean build 7.6 s to 5.9 s, unchanged rebuild 6.4 s to 4.8 s. Verify's CRLF warning ran `git ls-files --eol`, which reads every tracked file, photos included (2.4 s); it now asks only for `':(attr:text)'` paths, the same 224 lines in 0.1 s. The rest was the same per-item rule above: `Join-Path`/`Test-Path` per photo in verify's photo-index checks, the build's `Resolve-SourceImagePath` and image attributes, verify re-hashing the same assets for every page (`Get-DistAssetRef` is memoised), each tag escaped once, and `-Clean` emptying `dist/` with .NET deletes. Tried and dropped: a larger `[regex]::CacheSize` (no change). What is left is spread thin; the largest single cost is the ~2,900 hard links themselves (about 0.45 s).

### Checks and output

- Album links previously shared the Kyoto fallback. House and Pre-wedding now use their own titles, descriptions and 1200px JPEGs for chat previews. Run `tools/site.ps1 check` and check the generated `og:image` paths under `images/personal/house` and `images/personal/prewed`. The site titles and Work's text-only card stay the same.
- On a 390px portrait phone scroll past House photo 03. The living room (04) now opens to 390px, with the hallway (05) still at 351px. Check the static full width under reduced motion and after an Index jump. Rotate or use a desktop to check the original grid.

- The build fails on any generated reference to an `images/` path missing from both `images/` and `images-webp/`; it alone covers CSS `url()`, script strings and `data-poster`.
- `verify.ps1` checks HTML attributes and fails on any `<img>` without `alt`.
- The live icon directory holds the three Font Awesome masks used by `icons.css`, their licence, and the Personal Phosphor sheet. Retired icons and flag credits are kept in `docs/archive/icons/`.
- Only referenced images ship, plus `CNAME`, `robots.txt`, `sitemap.xml`, `site.webmanifest` and `favicon.ico` (Chromium always requests it).

### Responsive images

- Banner `sizes`: `266px` on DPR-3 phones (`(max-width: 736px) and (min-resolution: 2.5dppx)`, the pattern Personal uses), `100vw` on other phones and larger screens so full-width covers can use the original when needed. The 266px slot (15 Nov 2026, owner decision) gives 3x phones the `-800` tier at about 2.2x instead of `-1200` (Seoul and Guangzhou, which have no `-1200`, `-800` instead of the original): phone LCP at 390px, Slow 4G, 4x CPU, median of 5 against the previous build, Germany 3.62 to 1.32 s, Europe 2.94 to 1.14 s, Chengdu 2.59 to 1.10 s, about 75-105 KB less per page; luma SSIM of the rendered banner against the `-1200` render 0.91-0.94. The preload follows the `<img>`; Japan's phone crop `<source>` keeps `100vw`.
- Banners get a `-1200` tier (`make-responsive-variants.py --banners-only`, q82 JPEG / q80 WebP, kept only if it saves a fifth), made for DPR-3 phones; since 15 Nov 2026 those take `-800` (see the line above) and `-1200` serves 2x tablets and small laptops. Seoul and Guangzhou are excluded (2:1 art).
- Journal tiles use a density-capped `160px` phone slot. Desktop four-up tiles use their measured widths (`20vw` to 1179px, `224px` to 1365px, `240px` to 1680px, `325px` above; the real middle band is 244px, rounded down so 2x laptops take `-480` at 2.0x instead of `-800`, Nov 2026). Two-up sparse days keep `20vw`. Non-journal galleries keep `800px`.
- JPEG originals' `-480`/`-800` tiers are WebP since 5 Nov 2026 (owner-approved; originals untouched). `make-responsive-variants.py --webp-tiers` encodes each at the lowest quality whose luma SSIM matches its q78 JPEG tier (median q78-80) and switches a photo only when both tiers save a tenth: 651 of 725 photos, tiers about 24% smaller (108 to 82 MB), full journal scrolls 13-23% lighter. The build prefers a `.webp` tier beside a JPEG (`Get-TileVariantSuffix`); `verify.ps1` rejects mixed or JPEG-beside-WebP srcsets. Originals stay JPEG, as do og images (`kyoto4-800.jpg` and the banners'), the 73 photos where WebP saved too little, and `blackforest4.jpeg`, whose `-480.jpg` predates its re-crop (480x360 against a 1360x1200 original; needs a fresh tier and cover review). WebP needs Safari 14+, which the overlay already assumed.
- Journal banners' `-480`/`-800`/`-1200` tiers followed on 6 Nov 2026 (owner-approved; originals untouched), from the same `--webp-tiers` run and equal-SSIM rule. They use the tiles' tenth, not the `-1200` tier's fifth: that fifth weighs an extra file against fetching the original, while a format swap adds no file or srcset entry. Silicon Valley, Europe, Perth, USA & Canada, Germany and Japan switched (tiers 18-29% smaller; the 390px DPR-3 hero 151 to 109 KB, 84 to 59 KB, 76 to 61 KB, 213 to 171 KB); Australia's `-800` saved 8%, so its tiers stay JPEG. Seoul, Chengdu and Guangzhou were WebP already. Desktops at 1440px DPR 2 and 1920px still take the JPEG original. Phone LCP (390px DPR 3, 4x CPU, Slow 4G, median of 3) fell 3.49 to 2.56s on Silicon Valley, 4.35 to 3.90s on Germany and 2.26 to 2.16s on Perth. In Chrome the WebP tiers decode to the same SSIM as measured; after the browser's resize their luma SSIM against a lossless tier is within 0.004 of the JPEG's, with no difference visible at 2x zoom. `verify.ps1` pins each banner's tier format and checks every banner preload mirrors its `<img>` exactly.
- Phone banner crops (5 Nov 2026, owner-approved; originals untouched): `--phone-banners` writes `<stem>-phone-<width>.webp` for every srcset tier from the boxes in `tools/images/phone-banner-crops.json` (each tier resized as before, then cut to the rows a 320-736px cover-fit box can show, plus 2%; WebP from q80, SSIM at least the old tier's). The build wraps the banner in `<picture>` with a `(max-width: 736px)` source of the same widths at `100vw`, so phones keep their tier and framing, and splits the head preload by the same media query; the `<img>` and desktop are unchanged. Only Japan has them (its 10rem strip shows about two-thirds of the photo: 175 KB to 97 KB at 390px DPR 3, 415 KB to 145 KB at 430px). The rest gain no crop: Perth, USA & Canada, Australia and Germany are contain-fit up to 600px, and the phone boxes of Seoul, Silicon Valley, Chengdu and Guangzhou run from 1.41:1 to 2.64:1 across their photo's own ratio, so together they see the whole frame; Europe's band is 98% of it and WebP alone saves under a fifth.
- House uses responsive AVIF photographs and WebP fallbacks under `images/personal/house/residence-*`. Phone Index crops use WebP. Keep the photographer's originals out of Git. See [personal.md](docs/contracts/personal.md) for the crops, frame order and viewer behavior.
- **House mobile loading, 22 Dec 2026.** The full title and room fonts competed with the cover. House now lists the responsive photo preloads first and requests only the characters in use. The two fonts went from 24.4 to 7.8 KB. Image files, crops, sizes and the WebP fallback are unchanged. Run the clean check, `house.spec.cjs` and the House tests in `site-smoke.spec.cjs`. Check a cold `/house` visit in Chrome for one cover download, the two new House font subsets and no full Caslon or bold Figtree requests, including after opening the Index.
  - Nine interleaved cold loads per version on local Chrome at 390 × 844, DPR 3, 1.6 Mbps, 150 ms latency and 4× CPU slowdown gave median initial transfer of 200.3 → 183.7 KB. The title font finished at 632 → 403 ms and both first photos at 1219 → 1143 ms. Cover paint was essentially flat (1080 → 1076 ms), first contentful paint varied (452 → 476 ms) and layout shift stayed zero. All five captures at each of 320, 390, 768 and 1440px matched pixel for pixel against the approved local layout. [Local comparison](http://localhost:4521/lab/house-speed.html).
- **House room headings and mobile caption, 22 Dec 2026.** The small cover caption was hard to read and two room notes lacked photo references. The portrait phone caption now uses 13px type. Kitchen (06–08) and Bedroom (09–10) introduce their photo groups, with tighter spacing on phones. The mobile grid icon and numbered Index stay unchanged. Run the clean check and `house.spec.cjs`. At 390 × 844, check the two-line cover note, open `/house#kitchen` and `/house#bedroom`, then tap the grid to check numbers 01–10. At 1440px the headings sit to the left of the notes.
- **House cover alignment, 21 Dec 2026.** The short caption sat 31px left of the title on a 390px phone. Both now centre on the doorway at 58% from 360 through 736px in portrait. Run the clean check above and the House browser spec. In Chrome at /house, check 359px for screen centring, 360px and 736px for doorway alignment, and 737px for the original longer, centred note. Landscape and desktop retain their existing layout.
- **House and shared gallery follow-up, 21 Dec 2026.** The mobile introduction took three lines and the menu included the cover in its count. The viewer could number a photo before it arrived, swallow a new double-tap or return behind the mast after rotation. House now uses a two-line phone introduction, clearer pantry and bed notes, ten selectable photos and a last-viewed underline. At wider sizes the Index reuses loaded room photos. The shared viewer distinguishes a new press from a swipe click, marks rotation and keeps usable fitted sources. The gallery retries failed AVIF pictures using the remaining sources. A map that cannot initialise gives the space back to the journal. Both Home buttons fit short landscape screens and Finance labels stay at least 12px after phone scaling.
  - Verification on Windows Chrome passed the 18-page clean check, 26 unit tests and 145 targeted browser tests. The Work and Projects checks now wait for the page to finish its startup animation reset, sample the whole fold before reversing it and bring a lazy demo into view before checking its timestamps.
  - Run the clean check above and the lightbox unit tests. In Chrome at 390 × 844 open /house#frame-2, delay residence-21 files and press Previous. Expect the shelves and 01 until the bed and 10 appear together. Swipe, double-tap immediately, turn the screen and close. The original photo should clear the mast and the Index should underline the last photo shown. At 1440 × 900 scroll from the cover to the footer and check for one image per room. The 30 fixed-size Close and Back journeys passed locally. A full read at this desktop size transferred 203,111 image bytes, down from 252,285.
  - With phone banner AVIFs blocked, check Japan, Germany and Perth at 390px and 1440px. Disable WebGL to verify the journal reclaims the map column without changing the saved choice. Check both links at 568 × 320 on Home, all five Finance tabs at 320px, and “10 photos” in Personal. See the house, journal-covers, journal-map, gallery-swipe-close, navigation-shortcuts, page-openings and projects browser specs.
- **House review, 21 Dec 2026.** Taps could pass through the menu, the last link disappeared on short screens, the Index moved during loading and the viewer could restore an old fragment. The mast now consumes dismissals and houses the return arrow on small screens. Short landscape screens keep the room groups, all six links and a centered viewer. The Index reserves each image shape and marks the chosen picture. The phone notes follow their rooms. Desktop type, the portrait cover through 1440px, the book crop, the gallery width hints, rotated image selection, format recovery and print layout were updated together.
- **House layout kept, 21 Dec 2026.** The owner turned down two redesigns (Heroes: one photo per room filling the screen; Plates: one photo per screen) and kept the current room grids; see [personal.md](docs/contracts/personal.md). Only small refinements followed: no automatic hyphens in the notes, and the viewer shows each photo's Index number ("07 / 10").
  - Check with `powershell.exe -NoProfile -File tools/site.ps1 check` and `node tools/tests/lightbox-cache.test.cjs`. From `tools/tests/browser`, run `npx playwright test house.spec.cjs site-smoke.spec.cjs gallery-accessibility.spec.cjs --project=chromium` against the current build.
  - In Chrome, open `/house#frame-2` at 390 × 844 and tap the dim layer, then the solid bar. Both should leave the photo closed. Check Contact and the viewer at 568 × 320. At 768 × 1024, jump to Index before the photos arrive. At 1440 × 900, distinguish 06 and 07, jump to 10, scroll to 01, open it and close after Previous. Check that 01 stays put. At 390px and 1025px on tall screens, check for one cover request. Print from a fresh load and again with the viewer open using A4 portrait and 10 mm margins. Both should include the cover and all ten photos. The viewer stays open after printing.
- AVIF banner variants live beside the JPEGs for Perth, Germany and Japan. Keep the existing `<stem>-phone-<width>.avif` filenames for every width in the original srcset. Since 15 Dec 2026, Perth and Germany use these full-frame files at every width. Japan’s distinct crop follows `tools/images/phone-banner-crops.json` only up to 736px. Mirror the preferred source in the preload and retain the WebP and JPEG fallbacks.
- Rebuild these variants from the original JPEG with FFmpeg Lanczos scaling to each tier, limited range, the exact crop if applicable and yuv420p. Encode with `-c:v libaom-av1 -still-picture 1 -cpu-used 2 -aom-params tune=ssim -threads 3 -colorspace smpte170m -color_primaries bt709 -color_trc iec61966-2-1`. In ascending width order (480, 800, 1200, original), use CRF 20/21/21/21 for Perth, 17/19/21/21 for Germany and 24/23/21/23 for Japan. Compare luma SSIM against the same scaled and cropped JPEG reference used for each WebP.
- The same `160px` phone cap (24 Oct 2026) applies to Browse photos postcards (`travel-seeds.js`, `travel-discovery.js`), search tiles (`photo-search.js`) and the phone journal list photos (`travel-chronology.js`). The list photos are 224px wide, so DPR-3 phones get about 2.1x density; the owner accepted that softening for roughly 460 KB less per full scroll.
- Travel opens with three linked journal photos. Update the featured links, trip lengths and archive date range in travel.html when adding a trip. The year picker reads the archive dates. See [Travel page contracts](docs/contracts/travel.md).
- Journal animations use `data-poster`, not `poster`, which loads eagerly. `gallery.js` attaches it near the viewport; `travel-map.js` reads either. Their `<source>` ships as `data-src` too (6 Nov 2026): with `src` in the markup, WebKit froze the main thread about 3 s after load on USA & Canada (37 videos); deferred, 0.35 s.

### CSS and JavaScript

- `assets/css/custom.css` is the authored source. The build splits route blocks, each between `/* Route bundle: <name>:start */` and `/* Route bundle: <name>:end */` comments (never ordinary headings), into `home.css`, `travel-map-page.css`, `travel-journal.css`, `travel-search.css`, `travel-navigation.css`, `experience-page.css`, `personal-page.css`, `residence.css` (House), `prewed.css` (Pre-wedding's book) and `gallery.css` (masonry, lightbox and event bar; house, prewed and journals, before `travel-journal.css`); shared rules stay in generated `custom.css`. Route bundles load after `custom.css`, so a rule moved into one now follows every shared rule: check equal-specificity shared rules for the same element before moving it.
- `assets/js/main.js` is the authored, dependency-free theme shell. Its marked canvas block becomes homepage-only `canvas-background.js`, which fetches `hero-finds.js` (the hidden pictures, from its `data-finds`) after load, outside the 80 KB ceiling.
- The build inlines the stripped `page-transitions.js` in the head of every content page. Keep it small and independent of body markup. Verification counts it toward the page script budget.
- Every page carries its stylesheets inline (14 Dec 2026). House (20 Dec 2026) and Pre-wedding (21 Dec 2026) are the two pages without the three shared sheets: House inlines only `gallery.css` and `residence.css`, whose `album-residence` bundle opens with the few base rules House used from them (about 2 KB of 81 KB), and Pre-wedding only `gallery.css` and `prewed.css`, whose `album-prewed` bundle opens with its own fonts and base (`verify.ps1` checks the order). After the head is assembled, `build.ps1` replaces each `<link rel="stylesheet">` with `<style data-href="assets/css/<file>?v=<hash>">` holding the published text, its `url()` values rewritten to resolve from the site root (`ConvertTo-InlineCss` in `common.ps1`; `/`-rooted on the 404 page). The `.css` files still ship: `noscript.css` stays a link, `projects-packing.css` loads on demand (`projects.js` inserts it before the inline `projects.css`, found by `[data-href]`), and a page cached from before a deploy may still ask for them. `verify.ps1` compares every inline copy with its file, so the per-file CSS budgets bound the inline text too; the 320 KB HTML ceiling and Projects' 47 KB budget count markup only, and its page checks read pages through `Read-PageMarkup`, which empties the inline styles so a class name in a rule can never satisfy or trip a content check. Slow-phone profile (390px DPR 3, 1.6 Mbps, 150 ms, 4x CPU, median of 3 cold visits, all 18 pages, `lab/speed-dec14`): mean first paint 1004 to 701 ms, mean largest paint 1151 to 941 ms; first paint fell 208-484 ms on every page, and largest paint on 17 of the 18. A real line saves at most the one round trip, since the emulator adds a fixed delay per request and models no connection start-up. Two things follow from styles arriving with the page: fonts and lazy photos are found sooner, and the emulator splits the line evenly between them and the opening photo (Germany's banner landed at 1.63 s against 1.30 s; the live host serves by request priority, see the Loading pass under Dead ends), and Personal, House and Pre-wedding now preload their opening photo for the same reason (`Get-BannerPreloadLink`).
- Published JavaScript ships without whole-line comments (26 Nov 2026), by the rule the per-page ceiling counts with (see Dead ends); comments after code on a line stay, so write comments on their own lines. `verify.ps1`'s stale-dist check applies the same strip. Code is not otherwise minified.
- Route scripts: `game.js` and `hero-finds.js` (homepage; `tools/maps/hero-globe.py` writes the globe's land into the latter, which fetches `hero-work.js`, `hero-travel.js` and `hero-personal.js` on first hover), `squash.js` (Squash, which fetches the match, `hero-projects.js`), `anomaly-peek.js`, `internship-peek.js` and `work-hunt.js` (Work; the last is the threat hunt walkthrough), `listing-effects.js` (Travel), `journal-progress.js` (journals). Verification enforces route ownership, rejects the retired jQuery/theme-helper runtime and caps per-page JavaScript.

### Theme stylesheet

- `assets/css/main.css` is Massively with rules pruned whose selectors match nothing in the HTML, scripts or rendered DOM. `-moz-`/`-ms-` duplicates of unprefixed declarations and declarations that an identical selector in `custom.css` always overrides were removed too (5 Nov 2026); `-webkit-` ones and `vh`/`svh` fallback pairs stay.
- Base styles for `h4`–`h6`, `em`, `b`, `ol`, `blockquote`, `code`, `pre`, `hr`, `sub`, `sup`, `mark`, tables, `dl` and `iframe` are kept on purpose. Form controls and the grid, box, feature and pagination components are gone; restore their rules from `vendor/massively/` before using them.
- `tools/css/computed-style-check.py` (needs `pip install playwright` and Edge) baselines styles for `prune-main-css.py`.

### Deployment

- `.github/workflows/pages.yml` checks out `master`, runs `tools/site.ps1 check` under Windows PowerShell 5.1 and deploys `dist/`. The Pages source must remain **GitHub Actions**; the custom domain lives in Pages settings, which `CNAME` does not replace.
- Before upload, CI runs the search and lightbox Node suites, then the Playwright suites in `tools/tests/browser` (Chromium geometry, WebKit smoke) against `dist/`. A failure blocks deployment and uploads screenshots and traces.
- Local run after `site.ps1 check`: `cd tools/tests/browser`, `npm ci`, `npx playwright install chromium webkit`, `npm test`. Interactive audits may reuse the read-only `geometry.cjs`.

### Asset tooling

```powershell
python .\tools\images\make-responsive-variants.py
python .\tools\images\make-responsive-variants.py --webp-tiers   # needs scikit-image
python .\tools\images\convert-curated-webp.py
python -I .\tools\images\pick-lead-photos.py   # after adding or removing journal photos (docs/contracts/journals.md)
```

- `make-touch-icons.py` regenerates the home-screen icons from the owner-approved "NW" monogram.
- Animations ship as an H.264 MP4 plus a static `-poster.webp`. Do not add animated WebP or GIF tiles.
- `node tools/css/peek-breathe-halo.cjs` writes the Work page chips' breathing-halo keyframes into `custom.css` between the `/* peek-halo:start */` and `/* peek-halo:end */` markers; change the breath there and rerun it, never by hand.
- `tools/maps/generate-world-map.ps1` rebuilds `images/travel/world-map.svg` at `-Tolerance 0.25`, keeping every feature, sub-pixel islets included.
- Do not re-encode originals. (The one-off `tools/legacy/` capping and GIF-conversion scripts were removed on 5 Nov 2026; they are in git history.)

**Editing a photo:**

1. Delete its `-480`/`-800`/`-1200` siblings, `.jpg` and `.webp`; the tool skips existing variants. `--banners-only` restores `-1200`. A banner with `-phone-*` crops: delete those too, re-check its boxes in `phone-banner-crops.json`, then run `--phone-banners`.
2. The tool re-encodes every `-800.jpg` that has no `-800.webp`: `git checkout --` each changed sibling you did not edit.
3. Run it again with `--webp-tiers`. It turns the new JPEG tiers into WebP where that saves a tenth at equal SSIM and deletes the JPEG tiers no source names. If a Discovery cover's thumbnail changed, re-inspect its crop (see Discovery covers), update `explore-covers.json`, and rerun to prune its old `-480.jpg`.
4. Tiles are fixed `object-fit: cover` boxes, so a crop moves the framing, not the grid. Check desktop and phone; prefer `--focus-x`/`--focus-y` for framing.
5. Re-grab video posters from the tile's own MP4 at their existing size.

### Photo Detective · 22 December 2026

[Play Photo Detective](https://nicholaswan.me/play/) from the [Travel invitation](https://nicholaswan.me/travel#travel-games). The game offers four five-round modes and a shared daily challenge. The earlier detail matching and missing pieces covered part of the photograph and added a calculation. How long ago? now shows the full photograph, three actual years and optional free Trip clues. The map modes keep destinations hidden until the reveal.

- The Windows build needs Python 3.9+ on PATH as `python.exe`. Only the standard library is used. After the journal pages, search index and images are built, `tools/site/photo-detective.ps1` calls `tools/photo-detective/catalog.py`. It creates the compact draw table and a versioned JSON file per journal. A new journal enters the game automatically. Check ambiguous stops and transit against `tools/photo-detective/destinations.json`. Keep the IDs in `pool.json` stable for existing links.
- The standalone page under `/play/` uses the fonts and map projection from Travel. Edit `assets/photo-detective/` for game changes. The review harness stays outside the site. [Airport Lounge](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100806) by Kevin MacLeod (incompetech.com) is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The track was re-encoded as a 112 kbps stereo MP3. Keep the credit, licence link and change notice in Sound & music. Audio is opt-in.
- Run `powershell.exe -NoProfile -File tools/site.ps1 test`. The clean check verifies the game links, assets, script version and journal files. The initial build found 804 playable photos, 759 dated and 754 with both date and location. The two checks in `tools/tests/browser/photo-detective.spec.cjs` cover the Travel link, a repeatable daily hand, pin and year controls, audio opt-in, zoom, clues, scoring flow and sharing. To check manually at 320 px, open `/play/?mode=age`, enlarge the photo, pick a year from Trip clues and change it before locking in. On `/play/?mode=daily`, check that the guess waits for both a pin and a year.

### Photo search

- The build generates `assets/data/photo-index.json` from the journals plus:
  - `journals/tag-vocabulary.json`: controlled tags, each with a facet (place, subject, activity, food, people, animal, season, weather, time, event), synonyms and, for places, an optional `parent` (city, region, country, continent).
  - `journals/photo-tags.json`: tile id to tags. The id is the path under `images/travel/` without extension, so WebP swaps keep it; animations keep `.mp4`, as some share a still's name.
- The travel page's `data-search-index` carries the index's content-hashed URL. `verify.ps1` checks the index tile by tile and enforces a **560 KB** budget. The Discovery bootstrap has a **7 KB** budget and loads the index and atlas lazily.

```powershell
python -I .\tools\photos\seed_photo_tags.py
```

- `TRIPS` holds facts captions omit; `STOP_PHRASES` blocks false matches. The script merges: hand edits survive, ids of removed tiles are kept and reported for re-keying, and a second run changes nothing.
- The check fails if any tile has no tags or an unknown tag.

**Tagging a new journal:**

1. Add its `TRIPS` row and new places (with `parent`) or terms to the vocabulary; run the seed script; hand-correct the new entries.
2. Other facets come from Claude agent sessions viewing each photo, not a script (Nicholas declined the Anthropic API).
3. Build once, make a manifest per ~60 tiles, have each agent write `tools/photos/work/tags/<manifest>.json`, and validate it with `python -I tools/photos/validate_tags.py <file>` (vocabulary tags only, 3–14 per tile, every manifest id present).
4. Merge into `photo-tags.json`; `tools/photos/work/` is git-ignored. Add words agents wanted to the vocabulary before the next pass.

### Discovery covers

- Topics: `journals/explore-themes.json`. Covers come only from the reviewed pool in `journals/explore-covers.json`, so a new search tag cannot become a cover.
- Review each topic against the actual 8:5 card crop. Record photo id, thumbnail path, SHA-256, focal point (0–100%) and visible topics. Re-inspect a changed image's crop before updating its digest. (The 601 thumbnails that became WebP on 5 Nov 2026 were checked by rendering old and new 8:5 crops at each focal point: same framing, SSIM 0.89-0.99, a sample viewed side by side. `MONTEREY_bigsby`, a banner, followed on 6 Nov the same way: same framing, SSIM 0.95.)
- The build rejects missing photos, animations, duplicate ids, unknown topics and changed thumbnails. All covers must fit the index budget.
- Use specific topic labels such as **bubble tea**. Keep four cards per batch and the lazy-loading budgets. Postcards show place · year, no "Photo:" prefix.
- Postcard captions (21 Nov 2026): the topic in Merriweather 700, the place · year one quieter line that ends with an ellipsis rather than wrapping, both top-aligned, so titles in a row line up. Search result captions use the site serif (they were in the theme's Raleway).

### Source-of-truth rules

- Edit source files, never `dist/`.
- `build.ps1` owns the document head and cache-busting versions.
- `verify.ps1` independently checks generated content and private-artifact exclusions.
- Keep `images-webp/` tracked so CI needs no Pillow or nondeterministic recompression.

## Behaviour contracts

Fragile behaviour the markup does not reveal. Read [`AGENTS.md`](AGENTS.md) first; see [Build and deployment](#build-and-deployment), and for journals [Travel journals](#travel-journals) plus all of [`journals/_template.html`](journals/_template.html).

### Architecture

- Static Massively-theme site; root HTML is legacy source; `tools/site/build.ps1` generates `dist/`.
- Shared code: `assets/css/custom.css`, `assets/js/`, generated-page partials.
- Marker-bounded route CSS lives in `custom.css`; the build splits it into page bundles.
- `vendor/massively/sass/` is reference only.
- Journals: fragments in `journals/manifest.json`, rendered by `partials/travel-journal.html`.
- Keep public URLs, responsiveness, accessibility and visual language unless Nicholas asks.

### Contracts by page

Each page's contracts live in its own file under `docs/contracts/` (moved word for word on 26 Nov 2026, when this README was 324 KB). Read the file for the page you are changing, and `site-wide.md` for shared behaviour:

- [`site-wide.md`](docs/contracts/site-wide.md): Navigation, the bar and footer, page transitions, tokens, fonts and other behaviour every page shares.
- [`home.md`](docs/contracts/home.md): The homepage: hero, lens and sonar, About and the section cards.
- [`work.md`](docs/contracts/work.md): The Work page: case studies, anomaly charts, internship peeks and the threat hunt walkthrough.
- [`projects.md`](docs/contracts/projects.md): The Projects page: the dark showcase, the four live demos and their companion devices, and Mono Squash, the game.
- [`squash.md`](docs/contracts/squash.md): The squash match's own page, `/squash`: first screen, loading, touch and leaving.
- [`journals.md`](docs/contracts/journals.md): Every travel journal page: openings, banners, galleries, captions, routes, the strip and scrolling. Adding a journal: see Travel journals in the README and all of journals/_template.html.
- [`personal.md`](docs/contracts/personal.md): The Personal timeline and its House and Pre-wedding pages.
- [`travel.md`](docs/contracts/travel.md): The Travel page: the journals archive, the atlas, photo search and Discovery.

### Homepage Mocha and Latte

**Interaction fixes, 23 Dec 2026.** Escape now dismisses a pending or open picture, restores the cursor and releases the field to idle. Returning from the caption wakes the cats even if the pointer comes back to the same spot. Mouse movement takes over a keyboard preview from the current light position and sleeping posture. Changing reduced motion while Home is open switches to the house and stops both canvas loops. Full motion can reuse a downloaded scene.

To verify, hover over the lower-left point and press Escape without moving the pointer. Repeat with a slow first download. Move off and back, then go to **Outside work**, wait for sleep and retrace the last few pixels into the picture. Also try Tab to the cats, move the mouse into the picture and press Enter. Toggle reduced motion while the cats are open, then restore it and hover again. Run the interaction checks from `tools/tests/browser` with `npx playwright test hero-finds.spec.cjs --project=chromium -g "Mocha"`.

**23 Dec 2026.** The cats used to redraw the full contour field on every frame, even in deep sleep. Once their opening finishes, they now share the small canvas mechanism used by the Work picture. The drawing, movement clock and spacing are unchanged. The field slows between waves. After grooming and settling, the cats draw about 20 times a second and both backgrounds about ten. Moving the light wakes them at full speed.

In desktop Chrome, hover over the lower-left amber point on Home, move the light, then rest on **Outside work**. The caption stays clickable while the cats fall asleep. Move back into the picture to wake them. Resize with the pointer clear of the new point and check that the background returns to normal. Block the first `hero-personal.js` request to see the house. Unblock it, leave for a second and hover again to see the cats without reloading. Reduced motion keeps the house. On a phone, tap the point, then tap around the cats: the light goes to each tap and they bat at it.

Edit [the cat source](tools/scenes/cats/personal.src.js) and run `node tools/scenes/cats/pack.cjs` from the repository root. Add `--check` to verify the shipped file without rewriting it. From `tools/tests/browser`, run `npx playwright test hero-finds.spec.cjs --project=chromium -g "Mocha"` for retry, caption, redraw, wake and resize coverage.

### Homepage Threat Hunt

**Escape and short windows, 23 Dec 2026.** Escape now cancels a pending hover or keyboard reveal while keeping the downloaded scene available. It releases the lamp and restores the pointer even if the mouse stays on the point. To verify, hover the upper-left point in Chrome, press Escape during a slow first load and wait. The wall should stay closed. Leave and re-enter, let the monitors appear, then press Escape without moving. The pointer should return immediately and the contours should settle to about ten redraws per second between waves. At 640 × 501, check that the caption clears the top of the name.

**First hover, 23 Dec 2026.** Chrome used to pause when the background dimmed and again as the monitors and reflections appeared. The glow now fades through its colour stops, and the wall clips its gradients to the existing shapes. No warm-up runs on page load. To check, start Chrome with a fresh profile and hardware acceleration, open Home at 1440 × 900 and record the first hover over the upper-left amber point in Performance. Watch the first three seconds for frame gaps, particularly as the beam appears. A reload in the same browser can hide the original issue.

**23 Dec 2026.** The full monitor wall now draws on a small canvas once the opening finishes. The surrounding contours slow down between waves. After the final pulse, the wall, network and contours each draw about ten times a second until the pointer moves. The wall script loads on demand. A small window uses the dial when the verdict would be clipped. A failed download leaves the link working and can retry on a later hover.

To check in Chrome, hover the upper-left amber point on Home. Keep still until the leads appear, then move onto the caption. The hunt should reach “escalated” on the front monitor. Move back to the wall, pass quickly across Travel and leave both pictures. Both captions should close. At 640 × 420, check that the dial and caption clear the headline and Network shows no new `hero-work.js` request. From `tools/tests/browser`, run `npx playwright test hero-finds.spec.cjs --project=chromium` to repeat the interaction and redraw checks.

### Homepage squash

**2.39.5 · 27 Dec 2026.** The flyover starts on arrival and leaves Play available throughout. The two bots on the front screen now use match power, chase speed and shot preparation.

- Reload the [local game](http://localhost:4321/squash) with normal graphics and motion enabled. Pick Competitive while the camera moves. The flight should continue into the selected arena. Click **Replay flyover** and press **Play solo** during the sweep. Warm-up should start immediately.
- Tick **Skip flyover**, reload, then choose **Replay flyover**. This runs one pass and keeps the checkbox ticked. Low graphics and reduced motion also bypass the automatic download. Check the Network panel for `squash-opening.js`. A blocked download should still leave a working menu.
- Check the opening serve, movement and both preparations with `node --test --test-name-pattern="first screen uses match pace|aim and re-aim" tools/tests/squash.test.cjs`. Run `node tools/squash-duo/make.mjs --check` after changing the shared game. The [release history](docs/contracts/squash.md) records the measurements and the updated browser coverage.

**2.39.4 · 27 Dec 2026.** Tap U for a trickle when picking up a ball near either front corner. On the [local court](http://localhost:4321/squash), look for a short backhand finish and a first bounce just inward of the player. Holding U or playing from deep opens up the boast.

- Keep a movement key down as you press U. The player should still bank off the near side. To reverse, tap U then D on the left or U then A on the right before contact. Try both players in a linked match. On touch, slide Drop up for U and slide across toward the opposite wall to reverse.
- Open How to play → Advanced → Reverse. Tap U then D for the left feed and check the tick. Try U alone on the ordinary Boast lesson. Run `node tools/squash-lessons.cjs`, `node tools/squash-duo/make.mjs --check` and the squash unit tests matching `boast|trickle|reverse`. The [match history](docs/contracts/squash.md) records placement and verification.
- From near the front, tap L and aim across court. Watch for the ball to meet the far wall before the floor. Compare a held L, a straight lob and a serve. A serve that touches the side wall briefly lights the contact point. An open serve leaves it dark. The floor ring marks the bounce.
- Follow the opening past the rear stands to the normal menu. The back gallery has more people than the two sides combined. Slower devices reduce the opening resolution independently of the match.

**2.39.3 · 27 Dec 2026.** The racket takes a shorter path on a balanced second attempt, and Save clip uses the download arrow beside Full screen. Verify on the [local court](http://localhost:4321/squash).

- Miss a volley near the back glass while balanced and press J again. Watch the racket move into the drive without snapping back. An off-balance miss still ends the attempt. Run `node --test --test-name-pattern="a second swing near|tight volley keep|Club volley hint|a replay and a saved clip" tools/tests/squash.test.cjs` to repeat the seeded return and replay checks.
- Finish a point in Chrome. Hover over the download arrow to see the name and X shortcut. Tab to the button to check its focus ring. Click or press X to save. Check that play pauses, progress appears and the file shows the match and 3D views together. The Chromium case “Save clip pauses the match” exercises the recording.

**2.39.2 · 27 Dec 2026.** Follow a let review from both ends and choose when to refresh an older tab. Verify on the [local court](http://localhost:4321/squash).

- Press V on an eligible call. Look for the original decision in the upper left through the rear and front passes. Listen for the marker as the official ruling appears. Check that a yes let replays the point and that R still shows the ordinary replay.
- Leave a tab on this build for 15 minutes. With a newer build available, return to the visible menu or exit a match. Refresh reloads the page and Later dismisses that version for this tab. Focus changes during play must never offer or fetch an update. The browser test “the update notice checks on returning to the menu” simulates the wait and newer build.
- The build writes `version.json` for the standalone game. Check that the file matches the menu version after packaging. Tabs loaded before 2.39.2 need one manual refresh to pick up this feature.

**2.39.1 · 27 Dec 2026.** Give the receiver room to pass, stay facing the wall after a missed volley, and keep the guest’s saved match view moving. Verify on the [local court](http://localhost:4321/squash).

- Hit a loose straight drive from either back corner with the receiver up by the T. The striker should give ground, pass behind and come up once. A drive back through the middle should leave the approach open.
- At Club, queue J on a tight serve. The coach should only suggest E if the racket has room. Try E deliberately. After a miss by the wall, watch the shoulders and racket stay on that side. When “Still live” appears, try J again. “Off balance” still means the player has lost that chance.
- Try Club with Low graphics off and on to compare the timber and plain floors. At 15 frames per second, watch the waiting player lift both feet as the other strikes. The knees should bend over the landing feet.
- As Player 2, rejoin a match, play a complete point and save the rally. The match and 3D views should advance together while the live game stays paused. The reconnect test now plays that point explicitly so it has a recording even on a fast reconnect.

Run `node tools/squash-duo/make.mjs --check`, `node tools/squash-lessons.cjs` and `node --test --test-name-pattern="loose drive|down the middle|15 fps|tight volley|Club volley hint|guest clip|Club floor" tools/tests/squash.test.cjs tools/tests/squash-duo.test.cjs`. The [match history](docs/contracts/squash.md) records the replay cases and the limits of the checks.

**2.39 · 27 Dec 2026.** Clearing behind the opponent, Save clip with both views, swung volleys. On the [desktop court](http://localhost:4321/squash):

- Hit a slightly loose straight drive from a back corner while the bot is up by the T. Your player should come in by the middle, behind the bot, then up to the T, not up the wall side between the bot and the ball. The same on both sides.
- Volley near the short line with the bot behind you. Your player should stop at the nearest clear spot, not a metre past the T.
- Watch the bot after its own straight drive. It should wait about half a metre to the ball's side of the T.
- After a point press X. The match should pause as the save starts and stay paused. The file should be 1440 by 528 with the match on the left and the 3D view of the same frames on the right.
- Press R, then V. The feet in the replay should be where they were in play.
- Volley with E. There should be a backswing and a swing across that drops to the hip. A backhand drive from the back should fold over the ball.
- After any shot from the back, the body should set off at once and build up speed, with no jump.

**2.38.8 · 27 Dec 2026.** The preparation and the finish now show the shot, judged against real match footage and by blind reviewers. Only the drawing changed. On the [desktop court](http://localhost:4321/squash):

- Press L for a lob, or K for a drop on a low ball behind the short line. Your racket should be held low in front, under the ball, where a drive has it up behind the head.
- Press K on a higher ball. The backswing stays until about a quarter of a second before the ball, then the racket comes in front of the head and pushes down once.
- Press I for a kill. The racket should be about 10 cm higher than for a drive, on the same lunge.
- Drive, crosscourt and boast should look alike before the ball, and volleys show nothing.
- Watch the bot at Club or above. Its preparation should match the shot it then plays about 19 times in 20, and each finish should be one slowing move: a drive up the court, a boast out to the side wall, a drop low, a lob high.
- The picture budget for the match is 390 KB (was 388).

**2.38.7 · 27 Dec 2026.** Small fixes from a played-through review of the live game. On the [desktop court](http://localhost:4321/squash):

- Win a point, then press the top right **Exit game** during a rally, on pause, in a replay and between games. Each should ask "Exit the match?" as Q does, and Keep playing should return where you were. At 0–0, after a finished match and in a match for two it should leave at once.
- Lose a match at Club. The card should say "Next: win at Club", and move up only after a match is won there. `squash.best` now keeps match wins per level in `won`.
- On the result card the statistics should read at full strength while the card stays see-through.
- On a phone, lose a point near the front. The reason and the tip should stay readable over the service line, and over the sponsor lettering on Pro.
- The published copy has a `_headers` file: sounds, fonts and pictures are kept for a day, pages and scripts are checked on every visit. Not yet confirmed on Cloudflare's responses beyond the live check.

**2.38.6 · 27 Dec 2026.** How the players move was redrawn against real match footage, stepped frame by frame. On the [desktop court](http://localhost:4321/squash), play a few rallies at Competitive and watch the feet.

- A planted shoe should stay on its floor mark until the body has passed it, then swing to one landing spot. Just after the other player hits, both feet should land wide in a split step. After a shot the player should rise, stand tall and side-step back to the T without crossing the feet.
- On a drive the last stride should land heel first before contact and hold while the trunk comes up. Volleys lean in and reach after the ball. A dive reaches further and the player gets up over one knee. The server stands still, steps before the ball is struck and walks to the T.
- The cap is a dome with a curved peak drawn through the camera. Turn a player in the 3D replay to check it from every side.
- It is drawing only. The same seed must play out shot for shot, and `node tools/squash-lessons.cjs` must name no lesson. The engine's size limit in `tools/site/verify.ps1` went from 386 to 388 KB for it.
- Known and left for later: a dive from the front still reads as a leap, feet can stack for a frame on the way out of a volley, and drives finish with the racket high.

**2.38.5 · 27 Dec 2026.** On the [desktop court](http://localhost:4321/squash), press H for How to play.

- Advanced now has four rows: Volley (E), Volley drop (K E), Volley kill (I E) and Reverse (U A D). Open each, press its keys as the ball comes and check the tick. J alone, or E after the bounce, earns nothing. Hit it back no longer offers "Try a volley".
- Make the window short. The owner saw "Advanced · Change direction" with nothing under it: under 560 px of height Reverse sat below the fold. All 14 rows should now fit from 480 px up, and under about 450 px the list should scroll with its bar beside the rows.
- `node tools/squash-lessons.cjs` replays every lesson on the match and names any that no longer ends as recorded. Run it after any change to the play.

**2.38.4 · 27 Dec 2026.** On the [desktop court](http://localhost:4321/squash), check a close call and the new reverse boast target.

- Press V. A moving player used to appear stuck near the opening position in 3D. Watch both players approach and stop at the same spots on the normal court and then in diagonal 3D. Check the hold-up ring only appears when the players meet. Both passes run at one third speed. The wall coaching message stays out of the review. R keeps its diagonal view.
- Press H → Advanced → Reverse. Try U, A, D on the left feed. The target was high. A clean tap now aims 14 cm lower on the front wall. Check the opposite side first, then the front wall above the tin. Mirror with U, D, A from the right. U alone and a single direction still give the ordinary boasts.

**2.38.3 · 27 Dec 2026.** On the [desktop court](http://localhost:4321/squash), try the following checks on both sides. The live game has [its own address](https://mono-squash.pages.dev/).

- On a loose straight drive, the hitter used to run into the receiver’s return angle. Watch the hitter step clear for a crosscourt reply or an early volley. A drive that stays tight enough can still allow a direct return to the T. Steering still takes priority.
- A working or trickle boast used to be the only options on U. Choose U and switch between A and D before contact to play a reverse boast. From the right, press U, D, A and check the left wall first, then the front and a bounce on the right. Mirror with U, A, D from the left. Either switch order works. Try U alone and with just one direction to check the usual near-wall shot. Watch the landing diamond in solo and on both sides of a friendly match. On touch, slide Drop up to select Boast, then aim one way and across.
- Press H and open **Advanced → Reverse**. Watch the feed, then tap U, A, D before contact. The lesson awards a tick for a legal boast off the opposite side wall followed by the front. Check that a single direction earns no tick and that the basic Boast lesson still accepts U alone.
- V used to rush both angles. Review a close call and watch the same approach twice at one third speed. The decision should appear once, then play should resume. R keeps its usual speed.
- A clean shot beside the side wall used to sound like a collision. Listen for the normal string sound on a clean return and one knock on a real clip. A guest should hear it once, including after reconnecting or starting the next point. A loose ball at the front should give the same kill opportunity to either player.
- For a low reach, check the wider planted stance and return to ready. Press Space on a wide drive and replay the save. Watch the racket shoulder lead, the free arm trail and then brace, and the hips stay up until the reach. The strings should meet the ball, with the knees and elbows bending through landing and recovery. A fumble should finish short. These are changes to the drawing. The game still decides whether the player can reach the ball.

**2.38.2 · 27 Dec 2026.** On [the desktop court](http://localhost:4321/squash), **Play solo** and **Play a friend** sit side by side. Press H for **How to play**. Pick a solo difficulty with 1–4, toggle match length with B and check the selected colour. Press Enter to play. During warm-up, confirm the level and match length on the left, change colour and press Y. The panel should disappear and the court should keep keyboard focus. Start a best-of-five match and listen for the server. After a highlight, R or V should consume the pending replay so the point plays only once.

**Interactive Mono Squash project · 27 Dec 2026.** On [Projects → Mono Squash](http://localhost:4321/projects#mono-squash), choose **Volley drop**, **Boast** or **Into the nick**. Each plays part of a recorded rally at half speed and holds its last frame. Watch the contact rings on the shot path. Scrub, hide the path, change speed and choose **Full rally**. The same staged feed now runs on the Pro court. It replaces a clip with a loose central lob. The [recording notes](docs/contracts/projects.md) give the exact frames.

- With reduced motion, the poster stays up until you request playback or scrub. Test scrubbing as the first interaction. The local preview server now supports MP4 byte ranges so a seek can start mid-rally. A request for `Range: bytes=0-1` on `/images/projects/squash-rally.mp4` should return HTTP 206 with two bytes.
- Open **Court movement** next to Play. **Play both** follows a separate drive. Choose **At clearance** to see when Amber leaves the return angle, then **At contact** to compare 175 ms later. Escape returns focus to the button.

**Fast desktop check.** After building the site, run `npm run test:squash:menu` in `tools/tests/browser` for six single-worker checks covering the opening screen, shortcuts, version list, credits and multiplayer entry. Run the relevant gameplay tests separately for changes to the match.

**2.38.1 · 27 Dec 2026.** On [the local court](http://localhost:4321/squash), open **How to play** and finish **Hit it back**, then choose **Try a volley**. On the same incoming drive, J waits for the bounce and E alone asks for a soft volley drive. Try K before and after E. Both should produce a volley drop when the ball is in reach. On a phone during solo play, pick a shot first, then push the stick up afresh. Watch a drive near the T to check that the player who hit it uses the ball’s position to clear the receiver’s line.

**Replay and clips.** R uses a fixed diagonal 3D view. V shows the contact on the normal court and then in diagonal 3D before the decision. Automatic highlights keep the regular camera. On a review, the racket trail estimates clearance from the recorded swing and player positions. It does not decide the call. Check a hold-up with no swing and a close swing. Use **3D replay** from solo pause for free rotation. After a point, press X or choose **Save clip** in the header during play, pause or review. X ignores typed messages, other dialogs, repeats and modified keys. Play the download and check the last six seconds or the whole point if shorter. The 720 × 528 video targets 24 fps at 720 kbps, with the version, elapsed time and wall or bounce labels. It prefers H.264 MP4 when supported and can save WebM. It uses no audio or microphone.

**Desktop multiplayer.** Choose **Play a friend → Host a match → Play while waiting**. Exit solo to recover the same invite, or use **Stop hosting** to keep playing solo. Repeat and open the invite in a second tab. The two-player court should replace solo automatically. Send a reaction during a rally and check the rival’s popup after the point. Click it to reply, type digits, then mute and check that new messages stay hidden. Open **What’s new** for the short list, **Developer notes** for details and **Credits** for the combined audio credits.

**Local unit selection.** `tools/site.ps1 quick` now uses `npm run test:unit:quick` in `tools/tests/browser`. For isolated squash page, touch or replay edits, it runs the squash and selector tests one file at a time and skips the long automatic replay sweep. Chat and lobby edits also qualify when the generated game changes with them. Check the choice from the root with `node tools/tests/quick-units.cjs --dry --files assets/js/squash.js`. Add `assets/js/hero-projects.js` to see full selection. Changes to the engine, tutorial, shared tools or unknown files run all units, as does a missing change list. Run `tools/site.ps1 test` for full verification, including the solo, touch and two-player browser tests.

**2.38 lobby shortcut · 26 Dec 2026.** The waiting dialog intercepted F before it reached the fullscreen handler. Press F while connecting or waiting for another player to enter fullscreen, then press it again to return. The invite link can have focus. Verify with Host a match, press F twice and check that the same code stays visible. In Join a match and chat, F must still type a letter. Run `node tools/tests/squash-page.test.cjs` for the shortcut checks.

**Fast local checks · 26 Dec 2026.** From `tools/tests/browser`, run `npm run test:squash:smoke` while editing replay. It runs the three 3D probes and five paired games with replay on and off. These cover a quiet game, the first eligible point, an eight-point gap and a longer gap. If coverage shifts, run `node --test-name-pattern="a great rally replays" ../squash.test.cjs` and check the seed diagnostics. The standard unit suite and CI still use all 20 pairs with extra seeds if fewer than two highlights play.

For a bundled replay or multiplayer edit, use `node quick.cjs --dry --files assets/js/squash-replay/camera.js` or `node quick.cjs --dry --files tools/squash-duo/match.js`. Both should select the tests for the whole squash page. Adding `tools/site/build.ps1` should select every browser test. Run `node ../quick.test.cjs` for the selector checks. Keep `quick:record` unfiltered.

**2.38 · 26 Dec 2026.** A recent movement could be counted twice in a review, a refused slide could leave Drive held and Resume could pick a shot. The game now checks movement at contact, clears touch and keyboard input across transitions and confirms Exit on a scored solo pause. Multiplayer preserves action order and the first view after reconnecting. Lessons handle cancelled loads, retry failed downloads and offer an optional volley. Idle and Low graphics views do less drawing.

To verify, try a deep serve from either side, a refused slide then release, Resume with no shot selected, Exit then Cancel, and a lesson interrupted by starting a match. Join with a second tab and reconnect during a pause. Run `node tools/squash-duo/make.mjs --check`, the squash unit tests, and the Chromium cases in `hero-squash.spec.cjs` and `squash-duo.spec.cjs`. The built game and the independently published game have separate release steps.

**3D replay in 2.38.** In a solo match on `/squash`, finish one point, press Escape and choose **3D replay**. It opens paused on the first available frame of the last six seconds. Drag around the court, Shift-drag to pan and scroll to zoom. On touch, move one finger to rotate or use two to pan and pinch. Try Side, Overhead, a numbered impact, the Path toggle, a different speed and the slider. Close or Escape should return to pause at the same score. Check that a new match and two-player mode have no prior point, and that R and V still work between points.

The build combines `assets/js/squash-replay/{camera,film,evidence,paint,save,match,controls}.js` into one versioned module. Edit those sources. Run `node --test-name-pattern="3D replay" tools/tests/squash.test.cjs` for the focused probes and `powershell.exe -NoProfile -File tools/site.ps1 check` to build and verify. The stand-alone packager copies the module. Run `node tools/squash-duo/make.mjs` after changing the shared match painter, lobby or chat to refresh the generated game.

**An address of its own, 25 Dec 2026, evening.** The match is published at [mono-squash.pages.dev](https://mono-squash.pages.dev/) from `dist-squash/` (`node tools/squash-pages/make.mjs`, then a Cloudflare Pages deploy by hand); the site's `/squash` forwards there (`tools/squash-pages/away.mjs`, run by the workflow before the upload). Locally and in the tests `/squash` is still the real page. The copy's `_headers` file (written by `make.mjs`) lets browsers keep sounds, fonts and pictures for a day. The page, scripts, styles and lessons are asked about on every visit, because their file names do not change with a release (only the `?v=` does, which a `_headers` rule cannot see): never give them a long or `immutable` life. A changed sound, font or picture can take a day to reach a returning player, unless it gets a new name. The [squash contract](docs/contracts/squash.md) has the decision.

**A page of its own, 25 Dec 2026, night.** The match was at /squash on this site until that evening. To check in desktop Chrome, hover the lower-right point on the homepage, then click **Play game**: it opens `/squash` in the same tab. In the Network panel, no `hero-projects.js`, `squash.js` or `.mp3` appears on the homepage. The old [/#squash](https://nicholaswan.me/#squash) link lands on the same page. Since 25 Dec 2026 Projects lists it too, with its own logo (`images/projects/icon-squash.svg`): last in the Projects menu, and in a band under the demos on [Projects](https://nicholaswan.me/projects). Both open `/squash`; the [Projects contract](docs/contracts/projects.md) says why it is not a fifth demo. The [Squash contract](docs/contracts/squash.md) has the decisions.

**Marker's voice, level popup and closer rules, 25 Dec 2026, night.** The [Home contract](docs/contracts/home.md) has the decisions and his words. To check in desktop Chrome, open [the game](https://nicholaswan.me/squash), click **Play game** and choose a level with the arrows and Enter. The marker says who serves. Serve with J, L or I and listen: the score after each point plays on through the next serve. **Voice**, beside the sound slider, turns her off. When O lights up, press it to play the ball off the back wall. Press Escape, then C, to change the level; with points on the board it warns that the game ends. Press J while the bot is getting ready to serve: the key lights and the return is played. When a ball hugs the side wall, press early: amber swings and misses, and now and then has time to swing again. Drive a ball that is dying at the back wall: it comes out "Scooped", where U or O would do better. Tap L from the front of the court: the lob goes over the bot and dies in the corner. Compare Club and Pro between points: 11 people watch at Club, 58 at Pro.

The marker's 313 clips (80 of them for the [match for two](docs/contracts/squash.md), as Player 1 and Player 2) are in `assets/audio/marker/`, one MP3 a phrase, about 1.5 MB in all. `hero-projects.js` fetches them one by one just before they can be needed, only in a match with the sound and the voice on. Marker's voice generated with Piper from the Alba speech corpus (Valentini-Botinhao, Yamagishi; University of Edinburgh), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Base voice: Hi-Fi TTS dataset (NVIDIA), CC BY 4.0. The clips were trimmed, levelled and encoded as MP3 at 24 kbit/s. Keep this credit, the `LICENSE.txt` published beside the clips and its part of the Credits card on `/squash`. The licence note bars uses derogatory to the speaker.

The applause is six recordings in `assets/audio/crowd/` (about 139 KB in all): a rally clip and an end-of-game clip for each level. They are cut from public-domain (CC0) recordings on Freesound, 878720 by Robo9418, 245639 by nickrave and 199277 by KentVideoProduction, so no credit is owed. `hero-projects.js` fetches the two it can need, one at a time, in a match with the sound on. `verify.ps1` keeps them off every page but `/squash`. A cheer joins the applause for the player's own nick and for a rally of 30 shots: four more clips in the same folder (`cheer-a`, `cheer-b`, `cheer-b2`, `cheer-c`, 2.1 s and 26 KB each, about 103 KB in all), cut from the same kind of public-domain (CC0) recordings on Freesound: `cheer-a` and `cheer-c` from 264377 by HowardV, `cheer-b` and `cheer-b2` from 199277 by KentVideoProduction. They are fetched one a shot once the level's applause is in. `LICENSE.txt` in the folder says which recording each file was cut from.

The bang of a ball driven into the back wall is one clip, `assets/audio/court/back-wall.mp3` (2.9 KB, since 2.34), built from three recordings on Freesound: 799447 by copyc4t ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), 725672 by mskohl and 418549 by 14FPanskaBubik_Lukas (both CC0). They were trimmed, filtered, laid over each other, levelled and encoded as MP3 at 64 kbit/s. Keep this credit, the `LICENSE.txt` published beside the clip and its part of the Credits card on `/squash`.

**Dive, decision card, stands and sound, 25 Dec 2026.** The [Home contract](docs/contracts/home.md) has the decisions and his words. To check in desktop Chrome, open [the game](https://nicholaswan.me/squash), click **Play game** and serve with J. When the bot's shot is just too far to run to, press Space: amber dives, and a ring at the feet fills while it gets up. Lose a point: R shows the shot that decided it once, and V shows it once and ends on the OFFICIAL DECISION card. Between points the stands beside the court light up. Win or lose a game to see the card's "Next: win at" line.

**The match he played, 24 Dec 2026.** The owner played a lab build through the day and asked for it to ship. The [Home contract](docs/contracts/home.md) lists the twelve changes and his words for each; the [review](docs/history/squash-review.md#the-match-he-played-24-december-2026) has the numbers, the blind scores against Pro Squash Series and the comparison with the professional game.

To check in desktop Chrome, open [the game](https://nicholaswan.me/squash) and click **Play game**. All three levels are open. Serve with J and lose a point on purpose: the wall says why, and R and V appear at the lower left. R replays the point and any key ends it. V runs the review and ends on the decision card; the V under the score goes only when the call stands. Hold I across the court from in front of the short line for a nick. Hold L to full power on a ball you are stretching for: when the shot could go out, the out line turns red. Drag the slider beside the speaker. Press nothing before a serve: both players stand still. Win or lose a game to see the wall, the card and "Next game · J".

The lab keeps each change as a patch (`lab/squash-realism/logic_*.py`). Since 25 Dec 2026, night, `ship.py --root <checkout> --with <trials>` rebuilds the game, its two test files, the marker's clips and the size limit from the 25 Dec commit and the patches named. It stops if a pair does not match or if a later commit changed those files by hand. Once `hero-projects.js` is edited directly, it has to be given a new base commit before it is used again.

**Realism pass, 23 Dec 2026, night.** [Compare before and after on localhost](http://localhost:4830/) (`node lab/squash-realism/serve.mjs`) or [play the working page](http://localhost:4830/after/index#squash). The pass applies the day's research on the real sport, one fix at a time. Each drawing on the comparison page runs the old and new flight code from the same swing on one clock.

- **Cut is backspin.** A kill, drop or lob now comes down off the front wall. It used to kick up and carry. To check, press **Play game**, serve with J and tap I on the bot's return: the ball should dip after the wall and first bounce about two metres out. The [measurements](docs/history/squash-review.md#realism-pass-23-december-2026) cover landings, rally length and winners by shot.
- **Both players are right-handed.** A player waits square to the front wall, turns to the left wall for a backhand and to the right wall for a forehand, and the racket stays in the right hand. It used to jump to whichever hand was nearer the ball. To check, open [the hand section](http://localhost:4830/#hand), or play a rally and watch the cap's peak and the shoes: they point where the body faces. The figure is a jointed body drawn in the page's line art; [the blind scores and measurements](docs/history/squash-review.md#right-handed-players) say why that look was chosen over a coloured kit.

**Second review, 23 Dec 2026.** [Play in desktop Chrome on localhost](http://localhost:4796/index#squash) or [watch the paired replays](http://localhost:4796/compare#serve). Click **Play game** and press J. Tap K as the bot swings to see amber prepare for a volley. On a later return, wait until the gold ring nearly runs out. If the player cannot reach the ball, “Chasing” replaces “Ready” and the red target disappears. The guide estimates a clean shot. A tired or rushed swing may still miss.

After winning a point, wait for the service box to light, then tap L followed by J. The decision stays visible and the last serve plays once. A/D changes the box only after winning back the serve or at the start. A let repeats the same box. [Review footwork, interference, repeated lobs and test results](docs/history/squash-review.md#contact-and-recovery).

**Serve and rally review, 23 Dec 2026.** [Play in desktop Chrome](http://localhost:4786/index#squash) or [watch matched replays](http://localhost:4786/compare#box). Click **Play game**, tap A and immediately press J. The lit box moves left, the player carries the ball across and the serve goes out once. While the ball travels to the bot, tap K, then J and A. The key and caption confirm your latest choice, which you can still change before contact. Escape pauses a rally and preserves your choice and power. A play key resumes.

Tap K for a soft drop or hold it for a faster, deeper one. Tap L for height or hold it for a flatter lob. The gold arc runs down between floor bounces. Miss a return on Club to see the coach explain what to try next. At game over, [compare hits, winners and errors by shot](http://localhost:4786/compare#result). After a loss, click Play again and change difficulty before the first serve. The bot should still serve first. See the [checks and match samples](docs/history/squash-review.md#serve-and-rally-review) for details.

**Audit, 23 Dec 2026.** The match was audited against [Pro Squash Series](https://squashtour.itch.io/pro-squash-series), the 2025 World Squash rules and a headless simulator, then scored blind by fresh reviewers over three rounds. Open [the working page](http://localhost:4682/index#squash) and [the before and after](http://localhost:4684/) (`python lab/squash-audit/server.py`). You now serve first with a choice of serve and box, a held key trades control for pace, both players tire, every shot can miss and lights the line it broke, the side walls stand full height, the bot reads habits and makes its own mistakes, Club has a coach, Escape pauses before it leaves, an unattended match holds itself and the game ends on a result card. The players and rackets are drawn from match photographs, and the waiting player floats to the ball's side of the T. Where the dated notes below disagree, this paragraph and the key table hold. Method, numbers and scores are in the [annotated review](docs/history/squash-review.md#audit-23-december-2026).

**Desktop performance, 23 Dec 2026.** The Play game control used to wait for most of a 1.4-second animation. The [matched reveal](http://localhost:4682/compare#speed) shows it fading in during the shorter fold. To check loading in Chrome, start on the homepage with cache disabled, hover the court and look for `hero-projects.js` in Network. Expect zero requests until activation and one across two launches in that tab. Check the Performance panel during a rally, after Tab and after Escape. The underlying canvas stops under the dialog. The waiting pose draws occasionally, active rallies run at display speed and a paused match stops drawing. The homepage resumes when you exit.

**23 Dec 2026.** Open [the desktop squash preview](http://localhost:4682/index#squash) and click **Play game**, or hover the lower-right point on the homepage. The preview draws nine lines and a serve. Clicking the court focuses Play game. Only that button downloads the match. A failed request offers a retry. Only the separate SquashBot link opens Projects. Touch and reduced motion keep the plain court.

The [Play button replay](http://localhost:4682/launch) shows the former dead area. Cross the back-left corner slowly, pause, then click the taller button. Moving away or resizing during a slow download should still open the game. Use [the control comparison](http://localhost:4682/compare#controls) to check the space above the front wall and compare the two sets of keys with a keyboard.

Start on **Club**, **Competitive** or **Pro** (Pro was locked behind a Competitive win until 24 Dec 2026). Club reacts later, chases more slowly and takes fewer loose balls early. Pro keeps the original opponent’s pace. Choose again after the match. The browser saves only personal bests (`squash.best`), the sound level (`squash.vol`) and whether the marker speaks (`squash.voice`).

Check [the serve and arm](http://localhost:4682/compare#serve) as the first ball is struck. The server plants a wider stance and the racket grip sits outside the shoulder. The elbow bends as the body lunges. [Neutral drives, drops, kills and lobs](http://localhost:4682/compare#straight) go to the side of contact. Try K without aiming, then A or D and K. The first bounce should move to the requested side. Serves still go diagonally.

Try [the working boast](http://localhost:4682/compare#angle) with U alone. A short bank used to trap it on the same side. From the right, watch for the right wall first, then the middle of the front wall just above the tin and the red target on the left. Press D to keep it short on the right. The mirror applies from the left. The two-wall route follows [England Squash coaching guidance](https://engsquash.accelerate.sport/es_blog_articles/coaching-the-boast/).

To check [T recovery](http://localhost:4682/compare#recover), play J and release the movement keys. Amber used to wait wide after hitting. The player now clears the incoming opponent and returns toward the T, standing slightly off it while the other player needs the hitting angle. WASD still steers and a selected shot starts pursuit.

The previous pointer gestures could turn several different shots into drops and a wide movement could interrupt play. The full court now uses the keyboard. Amber is you, mint is the bot.

| Keys | Action |
| --- | --- |
| 1–4 / B / H before play | Pick the level, change match length or open How to play |
| F / Y | Toggle full screen / skip warm-up |
| J / K / L | Drive / drop / lob |
| U | Tap in a front corner for a trickle. Hold for a working boast. After U, tap D from the left or A from the right for a reverse before contact. |
| I | Kill |
| J / L / I on your serve | Safe length serve / lob serve / hard serve. The lob faults less often than the hard serve. |
| E before the first bounce | Try a volley. E alone taps a drive. A shot chosen before or after E keeps its own power. Change it until contact. E cannot start a serve, interrupt a dive or replace a back-wall boast. |
| Hold a shot key | More pace, less control. A tap is soft and tight. The ring under amber fills and turns red past two thirds |
| Space | Dive for a ball you cannot run to. It costs half the legs and about a second and a half. A shot key picks the shot. Space alone lobs. |
| O | Back wall boast, when the key is lit |
| Arrow keys | Move like WASD |
| R / V between points | Replay the point / review the call from two angles at 0.33× |
| X | Save up to six seconds of the last point as a silent clip |
| T in a two-player match | Open chat when play stops. Enter sends and Escape keeps the draft. Numbers type normally in the field. |
| 1 / 2 / 3 / 4 outside the chat field | 👋 / 👏 / 🔥 / 😅 in a two-player match. The four reaction buttons do the same. |
| Shift + 1–4 / 5–8 | Send the eight quick phrases. The chat panel lists them all. |
| A / D | Aim any shot left / right. Aim J across the court for a crosscourt. |
| WASD | Move early to set up the return or recover. A or D picks the service box, once, when you win the serve back |
| Escape | Pause the match. Press again to resume. The Resume button also resumes without selecting a shot. |
| C / R during solo pause | Change level / restart |
| Q while paused | Exit the match. Confirm the loss of a solo score before leaving. |
| 3D replay while paused | Revisit the last completed solo point. Escape returns to pause. |
| H / N while paused | Open How to play / the version notes. Escape closes the card. |
| G while paused | Low graphics, for a slow phone or computer |

Choose once per incoming ball. Tap A or D before or after picking a shot, or hold a direction across returns. You can change either choice until contact. The circle marks the incoming bounce. A red diamond previews the first bounce of your return using the same flight model. It can shift on a late reach or disappear if the bot volleys. The [Pro Squash Series controls](https://squashtour.itch.io/pro-squash-series) inspired directional aiming and the target. Assisted footwork closes on the ball, with a longer reach just before the second bounce. Moving or clicking the mouse has no effect on shots. Leaving keyboard focus pauses the match. Return to the court and press a play key to resume.

The [desktop match view](http://localhost:4682/compare#layout) groups the score and server at the upper left, movement and aiming at the lower left and shots at the lower right. After the game a card gives the result, your longest rally and fastest shot, a table of winners and errors for both players, your volleys and dives, and the percentage of live rally time within one metre of the T. The board also shows the speed of the last shot and a legs bar for each player. The speaker beside Exit game mutes synthesized racket, wall, floor, glass and tin impacts. Audio starts on a play key, pauses with the game and closes on exit. Try muting mid-rally and check that a second click restores sound without moving focus.

Both players clear the receiver's route. The bot recovers towards the T, aims for straight length down the wall and steps in earlier on consecutive drives. It can take a loose ball short when the player is deep or drive behind a player who has moved forward. The tactics draw on [elite match analysis](https://www.jssm.org/volume12/iss1/cap/jssm-12-66.pdf#page=3) and [SquashSkills on straight drives](https://blog.squashskills.com/-/zero-to-hero-key-technical-elements-mastering-the-fundamentals-of-squash/). Reaction times and shot selection are game tuning.

Lobs used to fall near the T at volley height. The [lob comparison](http://localhost:4682/compare#lob) shows the higher, deeper arc. The court uses the WSF edge measurements, with the drawn stripes centred 25 mm from those edges. Ball physics use the regulation radius. The drawn core has a visibility minimum, with a separate glow. See the [annotated review](docs/history/squash-review.md) for measurements, review notes and reproducible checks.

**Local checks**

- In Chrome's Network panel, open `/squash`. Confirm that `hero-projects.js` appears once and is reused on re-entry. In the [aiming replay](http://localhost:4682/compare#aim), the red diamond switches from right to left when D changes to A. In the [paired keyboard replay](http://localhost:4682/compare#keys), J changes to K before contact. In [Tactics](http://localhost:4682/compare#tactics), follow mint's drive and recovery.
- On `/squash` press a movement key and miss a serve. Check the two-bounce call and 0–1 score through the next serve. The winner serves, alternating boxes while retaining serve. A let replays the point. A stroke awards one point. Play to 11, win by two. The result remains until Play again or Exit game. You serve first, and the winner of a game serves first in the next. A player who wins the serve back picks the box with A or D; the bot takes the box closest to it. There is no let on the return of serve. See [World Squash rules 2 and 5](https://worldsquashofficiating.com/rules-of-squash/).
- Run the Windows PowerShell 5.1 clean check above. From `tools/tests/browser`, run `npm run test:unit` and `npx playwright test hero-finds.spec.cjs hero-squash.spec.cjs`. These cover ball and court physics, scoring, interference, bot tactics, keyboard input, loading and the globe. The paired views use the local review server only.

**First frame and globe.** The previous dark cover hid the network while the four points were fading in. The cover now matches the background and fades sooner. Both sets of contours use the same sampling, the gaps follow point brightness and the detailed outlines are prepared when needed. In [First load](http://localhost:4682/compare#startup), use Replay to compare both openings. On the [globe](http://localhost:4682/compare#globe), hold near Tokyo, move vertically through the rim and reverse. The country highlight should follow the pointer without steering the camera sideways. The automated test repeats this at 30, 60 and 120 Hz. Since 23 Dec 2026 each route also draws its trip's landmark beside its place ([home contract](docs/contracts/home.md)); `globe.test.cjs` checks that every one stays on the globe at four sizes, clear of its place and of the others, through dusk, night and waking, and that the tour draws one on every trip.

The [WSF court specification, sections 4 and 5](https://polskisquash.pl/wp-content/uploads/2018/04/170118-court-specifications-small.1485261194.pdf) sets the 9.75 × 6.40 m court, standard 480 mm tin, 1.78 m service line and 4.57 to 2.13 m slope. [World Squash rules 5, 6 and 8](https://worldsquashofficiating.com/rules-of-squash/) inform service, returns, the second bounce and interference. Covering the middle draws on [research on the T area](https://pubmed.ncbi.nlm.nih.gov/19551552/).

The [WSF competition ball specification](https://www.klubben.no/media/multicase/documents/wsf_ball-specifications.pdf) gives 40 mm, 24 g and 25–30% rebound height from 2.54 m at 45 °C. The regression fixture rebounds about 28.2%. Normal restitution falls with impact speed, guided by [Berencsi and Kossa, figure 6](https://pp.bme.hu/me/article/download/18381/9200). Flight uses gravity and [quadratic drag](https://www.physics.usyd.edu.au/~cross/TRAJECTORIES/Sports%20Balls.pdf) with a smooth-sphere estimate of 0.47. The fitted restitution curve, tangential friction, cut, reaction times, reach and assistance are gameplay estimates. The simplified player model can call a let or stroke but cannot reproduce a referee's judgement.

### Homepage Travel globe

The second review on 23 Dec 2026 found that Menu could take a Travel tap in a short window. A quick pass across another point could also leave the globe open. The layout now reserves room beside Menu, the picture closes independently of the next hover, and resizing restores the network brightness. Escape dismisses even a pending hover. Small movements can reach a neighbouring city after dusk. Resting on the caption lets the globe dim, and a settled touch preview slows the background. The opening reuses the same circle coordinates across lines.

- On the [second local comparison](http://localhost:4794/compare#menu), watch the tap land beside Menu at 844 × 540. On the [working homepage](http://localhost:4794/index), try the centre of Travel at 375 × 480 and 900 × 540. The first tap should reveal the globe, the next should fly to a city, and the caption should open Travel.
- Try [nearby cities](http://localhost:4794/compare#near), [crossing Squash](http://localhost:4794/compare#cross) and [resting on the caption](http://localhost:4794/compare#caption). Look for Düsseldorf after Paris, the field returning after the pointer leaves, and the redraw counter slowing over the caption. Resize an open picture and check that the background brightens again.
- The browser checks below cover short screens, caption rest, nearby cities, cancellation during a download, and a fast pass between points. Run them on an unused preview port.

On 23 Dec 2026, a stationary first hover could miss a city, a failed download stayed failed until reload, and the whole field kept redrawing at full speed at night. The globe now waits until opening finishes before starting its idle timer. Both canvas layers slow to about 20 redraws per second at night and stop when covered by the sticky navigation. The globe reuses its grid and skips the contour transition once fully open. The plain view and tour now share the same raised routes, including both long flights to North America.

- Compare [first hover](http://localhost:4746/compare) and [steering and night](http://localhost:4746/compare#night) in the local review. On the [working homepage](http://localhost:4746/index), hover on the upper-right point, move up and right toward Tokyo and stop. The gate should stay lit at night. Move again to wake the globe. Scroll to About and back to check that both layers resume.
- At 1280 × 720 the selected city appears below Travel. At 1440 × 900 its name stays on the globe. Revisit a city within six seconds and again after eight to compare the drawing speeds. On a phone the first tap shows the plain globe and the second opens Travel.
- Run `node tools/tests/globe.test.cjs` for steering, landmarks, replay timing and route geometry. After building, run `npx playwright test hero-finds.spec.cjs --project=chromium` from `tools/tests/browser`. It checks recovery from a failed download, a stationary landing, redraw frequency and waking. The [Home contract](docs/contracts/home.md) records the details.

### Dead ends and hidden dependencies

- **No SEO, analytics or resume-PDF work (owner decision, Jul 2026):** no og tags, structured data or tracking. The League "1 year internship" note is intentional.
- **Declined from the Oct 2026 site critique:** every item is in [Owner preferences](#owner-preferences); do not propose them again.
- **Phone main-thread time: measured, mostly the page itself (24 Oct 2026, do not retry blindly).** At 4x CPU on a 390px phone, journals block for about 140-315ms after load, mostly the first full layout and the first style pass of markup the scripts add. `content-visibility: auto` on `section.guangzhou-day` was tried and dropped: blocking time was the same with days skipped, laid out, or removed entirely. What did help, by A/B against the previous build: `page-transitions.js` skips its per-heading style reads on phones (titles are only named at 981px+), far galleries no longer measure on load, and `travel-seeds.js` skips its mid-parse layout read on phones (Japan 310 -> 263ms, Guangzhou 239 -> 209ms, USA & Canada 344 -> 315ms, Travel 207 -> 187ms).
- **Experience page load: measured, fast (25 Oct 2026).** Cold, gzip, a 390px phone on Slow 4G at 4x CPU: first and largest paint 1.15s (a write-up paragraph), CLS 0, about 130ms blocking, 288 KB. Fonts are 65% of the bytes (three Merriweather faces about 45 KB each); the main-thread time is mostly `main.js` forcing the page's first layout, which would happen anyway. The one change taken: `internship-peek.js` warms the scenes' Figtree and League faces (about 24 KB) after `load` instead of during it (load 1.87s to 1.73s). The A/B peek's redraw added about 1.6 KB gzipped.
- **Internship peek runtime: measured, fine (25 Oct 2026, do not retry blindly).** At 4x CPU on a 1366 laptop all three scenes hold 60fps with no long frames; about 1.5-2.5s of main-thread style, layout and paint per 7.5s story. Removing either SVG filter (`spLift`, the chips' shadow; `lgMono`, the League photo's greyscale) changed nothing measurable, and with no card open the page renders no frames at all (the anomaly charts' hidden pulses do not tick).
- **Animation audit, 26 Nov 2026: measured (`lab/anim-audit`, do not retry blindly).** Every page walked one screen at a time on a 390px phone at 4x CPU and a 1440 laptop at 2x, GPU raster on (headless Chrome defaults to software raster, which overstated Home's canvas 7x: 80% against 11%). Home, Projects, Skills, Personal, journals, House and Prewed: at most 11% of the main thread and a steady 60fps. Work: up to 27% on phones. Cyber Detection's first chip breathed whenever the card's top showed, below the fold too, and the closed series chart's pulse rings ticked while hidden; both fixed in `anomaly-peek.js` (laptop, top of the page: 9% to under 1%). Travel's phone rows are the one heavy spot: one scene alone takes 34-88% (Europe 88, Perth 82, USA & Canada 63, Chengdu 56 with three moving parts), and two or three together reach 95-100%, at 30fps on the screen holding Europe, Perth and USA & Canada. The time is Chromium's Layerize, re-sorting the page's paint into layers on every animated frame (1.0-1.7 s of each 2.5 s), not Paint (about 0.2 s). Tried and dropped: `content-visibility: auto` on the rows (cut one scene alone by half, but the real screen got busier, 79% to 97-99%; it also clips the sage glow unless `overflow-clip-margin: 32px`), `will-change: transform` on each tile or its svg (fixed the 30fps screen, made two others 10-20 points busier; on `.is-active` tiles only, worse everywhere) and `contain: paint` (no change). Per scene, parts count is not the cost (Europe with 8 of its 22 stars twinkling costs the same as with all 22; removing Europe's and Guangzhou's `contrast()` filter, or USA & Canada's streak blur and water mask, saved nothing); Perth's one sliding gust mask (`perthc2-g` inside `#pt3-m`) was nearly all of Perth's cost alone (61% to 1% held still). A lighter gust that carries its ripples and dims the boathouse reflection instead (`lab/perth-gust`, v5) cut Perth alone by about two thirds and scored level with live in blind reviews (7.5 against 7), but on the real 390x844 screen, where Perth plays beside Europe, it changed nothing: 99-100% busy either way at 4x, and 60-75% with no dropped frames either way at 2x. Not shipped; the scenes stay as approved.
- **Keeping ETags across deploys: tried, does not work (15 Nov 2026, do not retry).** Each deploy re-downloads unchanged images and fonts for returning visitors, because every ETag changes. A CI step set each `dist/` file's mtime from its content hash before the Pages upload (the archive keeps mtimes). After the deploy, `Last-Modified` was still the deploy time (09:31:36 GMT for both an image and a font) and the ETag `"6af97bf8-e6a"` is that time in hex plus the size: Pages stamps files when it publishes, whatever the archive says. Only a CDN in front of Pages would change this, which is a hosting decision.
- **Build size: measured, no easy win (do not retry).**
  - JPEGs are q40–42; recompressing is break-even or worse (1600px cap enlarges them).
  - JPEG→WebP refuted (net growth) for the q40–42 originals; only the 9 banners (q82) have headroom. The q78 `-480`/`-800` tiers did have headroom and became WebP on 5 Nov 2026, the banners' tiers on 6 Nov (see Responsive images).
  - Sep 2026 wins were selection: `20vw` slot with `-480` tiles, deferred animation posters, simplified world map, circus globe WebP → MP4.
- **History was squashed to one commit on 22 Sep 2026.** Partial `git filter-repo` rewrites missed the ~350 MB floor; only a squash reached it.
  - Pre-squash history (all refs): `C:/Users/nicho/Projects/web-before-squash.bundle`; restore with `git clone` on it, else deletable.
  - Do not track `dist/` or GIFs again; see [Build and deployment](#build-and-deployment).
- **`.gitattributes` pins text to LF; do not remove it (Jul 2026).** CI's `core.autocrlf=true` CRLF pushed JS/CSS past `verify.ps1` budgets on CI only, silently stalling deploys. Budgets assume LF.
- **Published CSS has no comments (Nov 2026).** The build strips every CSS comment except `/*! ... */` (the Font Awesome licence in `icons.css`) and hashes the stripped text, which cut gzipped CSS by about a third. Sources keep their comments, so write them freely and never delete them to save bytes.
  - `verify.ps1` budgets measure the stripped output.
  - Verify checks bundle ownership by selector. Never pin comment text; it is not in `dist`.
- **`travel-map-page.css` sits about 6 KB below its 49 KB (50,176 LF bytes) `verify.ps1` budget once stripped (Nov 2026).**
  - No large CSS on the travel/atlas route.
  - If needed, bump the budget with a dated rationale comment (like the 40 → 42 note).
- **Keep travel JavaScript deferred (Oct 2026).** Initial travel bundle loads `travel-discovery.js`, not the atlas; 80 KB initial ceiling (81,920 bytes of a page's `<script src>` files, measured since 17 Nov 2026 with comments left out: whole `//` lines and `/* */` blocks that start a line; since 26 Nov 2026 the build strips those same comments from the published files (`Remove-JsCommentLines`, `common.ps1`; gzipped JavaScript about 159 to 124 KB across the site, sources keep every comment), and `check` prints each page's code size and bytes left); `travel-discovery.js` 7 KB (submit interception and IME state must precede the module); atlas 64 KB, near viewport; search 30 KB, on interaction. The photo viewer (`gallery-viewer.js`, 18 Dec 2026) loads after `load` or at the first press on a photo, outside the ceiling like `place-card.js`. Do not restore eager atlas or search scripts.
- **Photo-tags reseed: tried, not committed (17 Nov 2026, do not rerun as is).** Rerunning `tools/photos/seed_photo_tags.py` added 953 tags, many wrong: "tokyo" gained 8 Hakone photos, "zebra" gained zebra-crossing photos, "home" went from 2 to 40 results and "nicholas" from 20 to 170. Fix the seeder's place guessing and keyword matching before any rerun.
- **Speed research, 14 Dec 2026: what was taken and what was not (do not retry blindly).** Taken: inline stylesheets, the phone menu following its link at once, the opening-photo preload on Personal, House and Pre-wedding, and a menu-open warm-up for browsers without working Speculation Rules (see CSS and JavaScript above and `docs/contracts/site-wide.md`).
  - Prerender (Speculation Rules `prerender`): still not used. Chrome requested the page (`Sec-Purpose: prefetch;prerender`) but the click was served as `navigational-prefetch` with `activationStart` 0 in the Playwright harness on 13 and 14 Dec, so an activation was never observed; and a prerendered page runs its scripts while hidden, which would play Home's entrance, the Work chart sequences and the Projects demos before anyone sees them. `prerender_until_script`, which stops at the first script, fits this site better but is an origin trial (Chrome 144+), not a shipped feature: revisit when it is.
  - Warming on touch for Safari and Firefox: dropped. A `fetch()` begun at touchstart cannot finish before the click on a slow line, and unlike Chromium's prefetch the navigation cannot adopt it mid-flight, so the page would download twice. Only the phone menu warms (seconds of lead). Playwright's WebKit keeps no document cache at all (a plain link back to a `max-age=600` page refetched it), so that the tap reuses the fetched copy is confirmed in Chrome only, not in Safari.
  - `HTMLScriptElement.supports('speculationrules')` is true in WebKit 27, which still prefetched nothing here (no request on menu open or on tap). Do not use it to mean "this browser prefetches".
  - A service worker (cached shell, Static Routing API) was not taken: it only helps return visits, and a stale page after a deploy is a worse failure than a slow one on a site that changes this often.
  - Brotli or Zstandard, HTTP/3, cache lifetimes past ten minutes, 103 Early Hints and compression dictionaries all need control of the host. GitHub Pages answered `Content-Encoding: gzip` to a request offering `br, zstd`, with `Cache-Control: max-age=600` on every file (14 Dec 2026). They belong to the Cloudflare Pages migration, which is a separate decision.
- **Loading pass, 17 Nov 2026: measured, not shipped (do not retry blindly).** Phone 390px DPR 3 at 4x CPU, DevTools throttling, cold, median of 5-7 against the same build. The photo index and atlas already wait for use; nothing on Travel fetches them on load.
  - Reading `scrollY` lazily in `main.js` (it forces the first layout at eval): the layout only moves to the next script that reads one (`projects.js`, `personal-timeline.js`, the canvas); first paint was 28-96ms later on Home, Projects and Japan, 44ms sooner on Skills.
  - Holding back journal gallery tiles until the banner lands: blocking them entirely took desktop Japan's LCP from 1120 to 664ms under DevTools throttling, which shares bandwidth evenly. On a test server that serves by request priority, as Fastly does for Pages, it changed nothing (1548 and 1564ms): the High banner already goes first. Not worth deferring markup images for. House, 20 Dec 2026: the same pattern. Its first spread sits inside lazy loading's reach on phones and shares the line with the cover; holding the photos until the cover arrived moved phone LCP 1276 to 924ms under DevTools throttling, the even-sharing case this note describes, so it was not taken.
  - Raising House photo quality (20 Dec 2026): AVIF q80 for every gallery file and desktop cover cost 1.8x the bytes and a blind reviewer could not tell it from q65/q70 in the page at phone, laptop or desktop density. The grain it keeps shows only in 100% file crops. Judge any re-encode in the page at device density (contract: `docs/contracts/personal.md`, House).
  - Deferring `world-map.svg` on desktop Travel (it starts inside lazy loading's reach, about 89 KB before LCP): blocking it moved LCP 696 to 660ms, ranges overlapping.
  - `content-visibility: auto` on the three lower Projects cards: first paint 1144 to 1200ms, within noise.
  - On Projects phones first paint (about 1.1s on Fast 4G) is main-thread time: parsing the four demos and one 300ms layout at 4x CPU, not bytes.
- **`.travel-gallery__item--tall` looks unused, isn't.** It pairs with the `guangzhou-gallery__brick--tall` compat class (the only one in markup); step 5 of [Travel journals](#travel-journals) mandates the pair; removing it unstyles future journals.

### Working with these contracts

- Change behaviour in source and update `tools/site/verify.ps1` assertions in the same change.
- Bump shared CSS/JS cache versions through `tools/site/build.ps1`, the sole source of asset versions.
- Validate in generated `dist/`; for visual changes check desktop and mobile layout, crops, overflow, navigation, focus and reduced motion.

## Travel journals

- `partials/travel-journal.html` is the shared shell; `journals/_template.html` is the content contract.
- `data-nav-label` gives a long heading a short pill label; the full heading stays its accessible name.
- Postcard covers and tags: see Photo search and Discovery covers under [Build and deployment](#build-and-deployment).
- Journals are `contentOnly` fragments, never the retired full-page format. Guangzhou is the reference.

**To add a journal:**

1. Copy `journals/_template.html` to `journals/travel_YYYY_destination.html`.
2. Keep only content: no `<html>`, `<head>`, navigation, footer, script or stylesheet markup.
3. Keep the template's compatibility classes; the `guangzhou-*` aliases carry the styling. Scripts and styles select a journal's parts by the `guangzhou-*` name alone (17 Dec 2026: every journal carries it, while Australia, Japan and Guangzhou lack most `travel-*` twins), so never select by a `travel-*` twin or by both.
4. Pick a cover without embedded text. Set `--hero-focus-x` and `--hero-focus-y` on the banner, plus `--hero-phone-y` if needed. Point `story-scene` at the chapter containing that scene. Keep `--focus-x` and `--focus-y` for gallery photos.
5. Use `travel-gallery__item--tall guangzhou-gallery__brick--tall` only for vertical collages spanning exactly two desktop rows.
6. Add one ordered `journals/manifest.json` entry with `contentOnly: true`, `source` set to the fragment, and the metadata. Give the visit its own `theme` and draw a small `journal-sketch` inside `journal-intro`. See [journal covers](docs/contracts/journals.md) for colour roles and repeat visits. A desktop map beside the story is optional: add `journals/maps/<slug>.json` (see "Pinned map" in the same file).
7. Add map points in `assets/js/travel-map.js`.
8. Run the clean build and verification.

## Fonts

### Pre-wedding hardcover and page turns

On 21 Dec 2026 the album gained a separate hinged front cover. The previous book started open. The navy prototype requested two cover files on phones and lost the original cover photo from the viewer. The new ivory board uses that photograph once, above a botanical N and Y mark. The original 25 photos, names and date are unchanged. See [Personal](docs/contracts/personal.md) for the page grouping and motion rules.

The 21 Dec 2026 turn revision fixes the delayed change in stack thickness and the pale flash through a panorama. The stack now thins during lift and grows on landing, including when a drag reverses. A thumbnail jump turns a block of pages together on desktop. On a phone, the neighbouring print fans out slightly underneath. Both layouts leave the strip clear.

The next pass separated the paper, backing board and contact shadow at the bottom. The front artwork and cover swing are unchanged. The page treatment follows [PikPerfect’s mounted album pages](https://www.pikperfect.com/photo-books/premium-layflat-albums) and the [University of Edinburgh’s description of cover overhangs](https://lob.is.ed.ac.uk/node/3816). The moving shadow widens with the gap below a print, following [NVIDIA’s explanation of soft shadows](https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-8-summed-area-variance-shadow-maps). The browser uses precomputed gradients and keyframes.

When the page stood upright, it could disappear into the fold for a frame. The revised turn gives the image and its margins a shallow three-dimensional bend. The lower corner leads slightly as the middle passes over the spine. At the middle of a single print, the bend reaches 1.75% of its width on a spread and 1.2% on a phone. Larger desktop stacks bend less with each additional print. Phone jumps keep the two prints on the same clock. The cover and turn durations are unchanged.

The interior review found three pairs of small landscape prints with large blank bands above and below. The reservoir now has facing portraits, the skyline walk pairs a portrait with a wider view, and the hilltop uses two square prints. The fold falls between the profiles in the reservoir close-up and beside the couple in the rooftop view. On portrait screens the two-photo pages vary the height of each print. The thumbnail strip uses the same frames and focal points. All crops are screen-only. The photo order, viewer, print originals, cover and page turns are unchanged.

The page around the book previously showed the whole thumbnail strip on arrival and two nearby Personal timeline links after closing. It now opens with an invitation over a softly shaded tabletop. On two-page screens, Pages lets a returning reader jump directly into the album. Portrait screens show the strip after opening. The reading position follows the change from the reservoir to Marina Bay. The existing Personal sketch of the couple in Singapore replaces the repeated link below the closed book.

The ending previously repeated the front artwork and View again opened the first spread. Replaying from the footer left the page scrolled down, so the wheel stopped turning pages. The final board now closes from the right and carries the couple’s initials. View again brings the book back into view and turns the closed album over to its original front. The closing labels use 12px type with their original hit areas. Chrome could also swallow the first tap after a fast swipe. The album now handles single-finger horizontal turns while leaving vertical scrolling and pinch gestures to the browser.

The zoom viewer used to compete with the cover on a cold phone visit. The phone now prepares the first spread before requesting the gallery scripts. Opening early starts the viewer setup straight away and preserves a tap while the scripts load. Hidden thumbnails wait for the first turn. Image files, responsive sizes and crops stay unchanged.

On 22 Dec 2026, nine interleaved cold Chrome visits per version at 390 × 844, DPR 3, 1.6 Mbps, 150ms latency and 4× CPU slowdown gave median cover paint of 740 → 704ms, first spread decoded at 1338 → 1249ms and initial transfer of 224.6 → 210.5 KB. The idle viewer scripts finished at 1543ms instead of 1024ms. An early turn starts their download straight away. Both the cover and first spread matched pixel for pixel on phone and desktop. These are local measurements.

- Compare the [mobile loading study](http://localhost:4521/lab/speed.html) and [working album](http://localhost:4521/prewed). In Chrome at 390 × 844 and 3× density, disable the cache and check for one 0053-800.avif cover request. On an untouched visit, 0012 and 0023 should finish before gallery.js starts. Open the book and tap the first photo immediately. Check that it opens in the viewer. The prewed.spec.cjs test also holds back a print and the gallery script to check request order and the first tap.
- In [The last turn](http://localhost:4521/lab/replay.html), compare the two endings on Desktop and Phone at normal speed and one-third speed. On [the working album](http://localhost:4521/prewed), press End and advance once. Scroll down to the footer and choose View again. Check that the front lands at the top, with no spread visible. Scroll up or swipe right to undo the flip, then try Last page. Replay once more and scroll down to open the first spread. On a phone, swipe left on the final photo and tap View again as soon as it appears. Check that one tap returns to the front. With reduced motion the same actions skip the animation.

- In the local review worktree, use [Around the album](http://localhost:4521/lab/setting.html) to compare both screen layouts through the footer. On [the working page](http://localhost:4521/prewed), try Pages on desktop, dismiss it, then jump from the cover to a thumbnail. Check that 07 / 15 and 08 / 15 show different locations. At 320 × 568, use Open album and both arrows, and check that the position stays visible. Close the last page, scroll to the sketch, and try View again. The album still opens by tapping the cover or dragging it.
- In the local worktree, compare [the interior before and after](http://localhost:4521/lab/edition.html) with the [working book](http://localhost:4521/prewed). At 1280 × 800 check spreads 6, 7, 10, 11 and 13. Switch to 390 × 844 and check pages 7, 10, 11 and 14. The strip should match the open page. Rotate on the skyline walk, open a cropped photograph and close the viewer. Check for the same pair after both actions and for all 25 full photographs in print.
- Run the Windows PowerShell 5.1 clean check above. From `tools/tests/browser`, run `npx playwright test prewed.spec.cjs site-smoke.spec.cjs` with a free `PW_PORT`.
- Open [Over the binding](http://localhost:4521/lab/flex.html) for matched playback against the 6410f7b build. Select Single turn and Pause upright. Look for a sliver of the curved print above the hinge and a lightly shaded reverse on a phone. Compare the nine-page jump and the reverse turn at quarter speed. Check the [enlarged frames](http://localhost:4521/lab/flex.html#details) at both sizes. The browser smoke tests sample the bend and confirm the sheet settles flat.
- The local review at [Light and paper](http://localhost:4521/lab/lift.html) compares the 3f946a5 snapshot with the working album. Use the slider and quarter speed to check the shadows between moving prints, then check the [bottom edge](http://localhost:4521/lab/lift.html#details) for a rounded join under the binding and visible backing under the paper. Use both the desktop and phone controls.
- With motion enabled, jump from the fifth thumbnail to the fourteenth and back. The departing edge should thin near the start, with no change after landing. Pull a page partway and let it return. The stack should regain its original thickness. At 1511 × 983, turn through the reservoir and blue train spreads in both directions and check the fold for flashes. In the local review worktree, `/lab/edges.html` on port 4521 has matched playback and a time slider.
- In Chrome at 390 × 844 and 1440 × 900, reload `/prewed`. Check for one `0053` request and a centred cover with both faces clear of the hinge. Open by tapping or dragging the cover. Go back from the first spread, jump to the last thumbnail and advance to the Personal timeline link. Try the strip and menu at 568 × 320. Closing the viewer should return to the last photograph viewed. Printing from the closed book includes all 25 photos.
- `prewed.html` owns the board, photo sets and turns. Change presentation only in the `album-prewed` bundle in `assets/css/custom.css`. The shared `Get-BannerPreloadLink` uses the cover's first AVIF source. Keep that source and the fallback on the same landscape composition. The old 4:5 phone files remain in source but no longer ship.

The cover sets "Nicholas & Yingxian" in Merriweather 300 italic from `assets/fonts/merriweather-300-italic-names.woff2` (2.6 KB). Run `python -I tools/fonts/subset-prewed.py` after changing the names and copy the printed range into the matching `@font-face`. The full face is declared first under the same family for letters outside the subset. The smoke test fails if the 32 KB face is fetched.

### Wordmark (retired)

The Joseph Sophia wordmark (`tools/fonts/josephsophia.otf`, private-use swash glyphs) named the couple on the old Pre-wedding page. It retired on 21 Dec 2026, when the book set the names in Merriweather italic, and its 12 KB subset no longer ships. To cut it again (`pip install fonttools brotli`):

```powershell
pyftsubset tools/fonts/josephsophia.otf --unicodes="U+0020,U+0061,U+0063,U+0067,U+0068,U+0069,U+006C,U+006E,U+006F,U+0078,U+0079,U+E01C,U+E03E,U+E03F" --layout-features='*' --flavor=woff2 --output-file=assets/fonts/josephsophia-wordmark.woff2
```

### Source Sans Pro 700

`tools/fonts/latin/source-sans-pro-700-latin.woff2` is a static 700 instance of Source Sans 3 VF, matching the 900 cut's "latin" range and features; `subset-latin.py` (below) cuts it to the shipped `assets/fonts/` file:

```powershell
python -I tools/fonts/subset-source-sans.py <path-to-SourceSans3VF-Upright> --weight 700 --output tools/fonts/latin/source-sans-pro-700-latin.woff2
```

- Source: <https://github.com/adobe-fonts/source-sans/releases> (`VAR/SourceSans3VF-Upright.ttf`); not tracked.
- `verify.ps1` caps the shipped cut at 14 KB so neither the variable font nor the full latin instance ships.
- Keep its `main.css` overrides when regenerating: `ascent-override: 98.4%; descent-override: 27.3%; line-gap-override: 0%`.
- `main.css` declares a size-adjusted Arial fallback so cold loads do not reflow headings.

### Latin subsets

Since 15 Nov 2026 the latin faces (Merriweather 300/700 and both italics, Raleway 400, Source Sans Pro 700 and 900) are cut to the characters the site sets: 237,452 to 168,468 bytes for the seven, a journal's fonts 94 to 70 KB on a phone and 139 to 101 KB on a desktop, Home and Travel 117 to 83 KB, Work 163 to 115 KB. Text renders identically: the same platform font for every glyph on all 19 pages at 1440 and 390, and 0 differing pixels on Home, Work, Skills, Guangzhou, Chengdu and Japan at both widths in Chromium and WebKit.

```powershell
python -I tools/fonts/subset-latin.py
```

- The full files are kept, unpublished, in `tools/fonts/latin/` as the source (`SOURCES.md` there says where each came from). Outlines, hinting, metrics and features are copied unchanged.
- The set is always all of ASCII (U+0000-007F), U+00A0, the combining marks U+0300-036F (dropping them broke the pinyin on Guangzhou) and General Punctuation U+2000-206F, plus every other character of Google's latin range that a built `.html`, `.js`, `.json`, `.svg` or `.css` contains (HTML entities decoded in all but `.css`, since scripts set them through `innerHTML`; `·`-style escapes read in `.js`, `.json` and inline `<script>` elements, `\b7`-style ones in `.css`; both cases because of `text-transform`). The script also sets the seven faces' `unicode-range` in `main.css` to Google's latin range narrowed to that set.
- `verify.ps1` reads the same files the same way and fails when any of them contains a character of that range, as text, entity or escape, missing from the faces' `unicode-range`, naming the character and the file: a new word with a new letter (ñ, ø) would otherwise render that letter in Georgia or Arial. Build, run the script, rebuild. It caps the cuts at 37 KB (Merriweather), 20 KB (Raleway), 14 KB (Source Sans 700) and 13 KB (900), below the full files.
- The one gap: text typed into Travel's search box can still hold a letter the site never sets; that letter falls back, as any letter outside the latin range always did.

### Latin-ext subsets

Since 8 Nov 2026 the latin-ext faces (Merriweather 300/700 and both italics, Raleway 400, Source Sans Pro 900) ship as `assets/fonts/*-latin-ext-used.woff2`: only the latin-ext letters the site sets, about 2-4.5 KB each. Today that is the pinyin tone vowels and the Japanese long vowels (ā ē ě ī ō ū ǎ ǐ ǒ ǔ ǚ ǜ) plus their capitals, because `text-transform` sets titles such as Nagoya-jō in caps. The full Google files (17-41 KB) were fetched at top priority beside the journal banner for a few letters; on a slow phone this cut Japan's fonts from 134 to 99 KB and Guangzhou's from 152 to 104 KB, with text pixel-identical in Chromium and WebKit.

- The full files are kept, unpublished, in `tools/fonts/latin-ext/` as the source. Outlines, hinting, metrics and features are copied unchanged.
- `verify.ps1` scans every built `.html`, `.js`, `.json`, `.svg` and `.css` (HTML entities decoded in all but `.css`, both cases of each letter) and fails when a latin-ext character is missing from the subsets' shared `unicode-range`; without it the letter would quietly render in Georgia or Arial. When it fails, build, then regenerate the fonts and the `main.css` ranges, then rebuild:

```powershell
python -I tools/fonts/subset-latin-ext.py
```

- Raleway has no caron vowels (ǎ ǐ ǒ ǔ ǚ ǜ), so they fall back as they always did; the script notes it.
- Characters outside Google's latin and latin-ext ranges (arrows, Greek, CJK, Korean, Vietnamese) never used the web fonts and still fall back to system fonts.

### Figtree (Shopee peek, SquashBot and Nag-bot demos)

`assets/fonts/figtree-{400,500,700}-ascii.woff2` are static ASCII instances of the Figtree variable font, declared in `internship-peek.css` for the Shopee scene and in `projects.css` for the app demos (Shopee's own face is not free; Figtree is its nearest free match):

```powershell
python -I tools/fonts/subset-figtree.py <path-to-Figtree[wght].ttf>
```

- Source: <https://github.com/google/fonts/tree/main/ofl/figtree> (`Figtree[wght].ttf`, SIL OFL); not tracked.
- `verify.ps1` caps each at 8 KB so the variable font never ships. `internship-peek.js` requests all three on load, because phone cards stay `display: none` until tapped.
- The chips' boxes and keyframes, the title highlight and the badge were measured from Figtree's layout; if the listing text or its font changes, re-measure them (each chip must land exactly on its row word; the peek spec checks it).

### Libre Caslon (House title)

House preloads `assets/fonts/libre-caslon-400-house.woff2` (6.6 KB) for the title, credits, prose, caption and Index. It is cut from `libre-caslon-400-latin.woff2` (Libre Caslon Text 400, SIL OFL, licence alongside). The Kitchen and Bedroom headings use `figtree-700-house.woff2` (1.2 KB) from `figtree-700-ascii.woff2`. After a copy edit, run `python -I tools/fonts/subset-house.py` with fontTools and Brotli and match the printed ranges to the `album-residence` CSS. Keep the original faces first so new letters have a fallback.

The emphasized word “outside” uses a 3.4 KB subset of [Libre Caslon Text Italic 400](https://fonts.gstatic.com/s/librecaslontext/v5/DdT678IGsGw1aF1JU10PUbTvNNaDMfq91-c.ttf) under the same licence. To also refresh the italic, run `python -I tools/fonts/subset-house.py path/to/LibreCaslonText-Italic.ttf`.

House's signature ("Nicholas Wan", in both cases) comes from `assets/fonts/raleway-400-signature.woff2` (4.6 KB), cut from `raleway-400-latin.woff2` by `python -I tools/fonts/subset-house.py`, which reads the name from `house.html` and prints the `unicode-range` for the cut's `@font-face` in the `album-residence` bundle. The full face is declared first under the same family, so a letter outside the cut falls back to it. On a cold phone load the 18 KB face had downloaded at the highest priority beside the cover photo. The House smoke test fails if the full face is fetched.

### Home hero and Projects heading

Run `python -I tools/fonts/subset-home.py` after refreshing any source font. The script reads the checked-in Archivo and Merriweather 300 italic Latin files and writes two Home-only WOFF2 files. Archivo keeps variable weight at normal width and covers printable ASCII plus the middle dot, including every letter in the scramble. The italic cut covers just the letters in Wan and a space. Expand these sets before changing the hero to use other characters. The two files total 20,632 bytes, down from 86,792. The original files still serve Projects and body text.

The same script reads the About headings, name, bio and three link descriptions from `index.html` for four small `about-*.woff2` files. Rebuild them after changing those lines. The full faces remain as fallbacks. The browser suite checks for accidental full Latin downloads on Home.

The script also cuts the letters in `Side projects` from Merriweather 700 Latin. Update the string with the Projects title and the corresponding `unicode-range` in `assets/css/projects.css`, then rebuild the cut if it changes.

### Archivo (Projects)

`assets/fonts/archivo-latin.woff2` is the Archivo variable font (wdth 62-125, wght 100-900, SIL OFL) cut to the characters Projects sets, declared in `projects.css` for the card titles, reasons, rail and Packing demo (15 Nov 2026: 90,104 to 54,436 bytes, renders pixel-identical):

```powershell
python -I tools/fonts/subset-archivo.py <path-to-archivo-latin.woff2>
```

- Source: Google Fonts' latin subset of Archivo (gstatic v25), see `assets/fonts/archivo-SOURCES.md`; not tracked.
- The set is printable ASCII (every month and weekday name, digit and sign the demos' calendar dates can print) plus the non-ASCII characters in the Projects sources that Archivo has (`U+00A0 00A3 00B0 00B7 00D7 00E9 00F7 2013 2014 2018 2019 201C 201D 2022 2026 2039 203A 2192 2212`); the arrows and emoji in the demos were never in Archivo and fall back as before. New Archivo text outside that set needs the character added and the script rerun.
- Keep both axes: the Packing boarding pass sets `font-stretch` 85% and 110%, which Chrome applies to the variable `wdth` axis although the `@font-face` names no stretch range, so a width-pinned cut (24-32 KB) renders differently.
- `verify.ps1` caps it at 56 KB so the full file never ships again.

### League peek lettering

The League phone's lettering is live text (outlines filled like shapes looked soft at this size; owner: "the league font doesnt look as clear", "dont hand draw. it has to be high quality") in glyph-only subsets of the nearest free matches, about 6.6 KB in all, declared in `internship-peek.css`:

```powershell
python -I tools/fonts/subset-league.py <dir with the variable fonts>
```

- `playfair-900-italic-league.woff2` (stacked mark), `librebaskerville-400-league.woff2` (name) and `librebaskerville-400-italic-league.woff2` (detail line and labels), from <https://github.com/google/fonts/tree/main/ofl/playfairdisplay> and <https://github.com/google/fonts/tree/main/ofl/librebaskerville> (SIL OFL); not tracked.
- They hold only the scene's characters: if its wording changes, add the new characters to `TEXT` in the script and rerun. `verify.ps1` caps each at 6 KB.

## Vendor theme

`vendor/maplibre-gl/` is MapLibre GL JS 5.6.0 (3-Clause BSD, licence beside it), copied unchanged from the npm package for the journals' pinned map; the build publishes it to `assets/vendor/maplibre-gl/`. To upgrade, replace the three files and `$mapLibraryVersion` in `build.ps1`.

`vendor/massively/` is uncompiled upstream Massively Sass, for reference only; edits there do not affect the site, whose theme CSS is `assets/css/main.css`. Add any Sass workflow explicitly.
