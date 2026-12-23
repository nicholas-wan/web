const { defineConfig } = require('@playwright/test');
// PW_PORT moves the preview server off 4321 when another checkout already
// serves there; reusing that server would test the other checkout's dist.
const port = process.env.PW_PORT || '4321';
// Balance elapsed time with four workers per runner. Playwright's --shard
// grouped the slow travel sweeps together. Files outside a and b always run
// in c, including new specs. Group a also uploads the Pages artifact.
// 23 Dec 2026: c took 188 / 192 / 197 seconds across three hosted runs,
// against medians of 111 for a and 139 for b. Move journal covers and
// page openings to a, and navigation shortcuts to b. Keep room in c
// for new specs and check the three lists against the unsplit run.
const SPLITS = {
  a: ['site-smoke', 'travel', 'travel-navigation', 'travel-review', 'work-hunt', 'journal-covers', 'page-openings'],
  b: ['projects', 'hero-finds', 'travel-loading', 'internship-peek', 'navigation-shortcuts']
};
const files = names => `[\\\\/](?:${names.map(n => n.replace(/[-.]/g, '\\$&')).join('|')})\\.spec\\.cjs$`;
const split = process.env.PW_SPLIT;
if (split && !['a', 'b', 'c'].includes(split)) throw new Error(`PW_SPLIT must be a, b or c, not "${split}"`);
const testIgnore = !split ? [] : split === 'c' ? new RegExp(files([...SPLITS.a, ...SPLITS.b])) : new RegExp(`^(?!.*${files(SPLITS[split])})`);
module.exports = defineConfig({
  testDir: '.',
  testMatch: '*.spec.cjs',
  testIgnore,
  forbidOnly: true,
  timeout: 120000,
  // The run is bound by processor time, not waiting (23 Dec 2026, 6 cores and 12 threads, 503 tests): 175 s with
  // four workers, 137 s with six, 127-131 s with eight and 128 s with twelve. Six leaves room for whatever else the
  // machine is doing; PW_WORKERS overrides it. CI's runners have four processors, so they keep four.
  workers: Number(process.env.PW_WORKERS) || (process.env.CI ? 4 : 6),
  // Every test opens its own page and shares no state, so tests of one file can
  // run on different workers. Serial files left one worker running projects.spec
  // (23 tests, about 90 s in WebKit) after the other three had finished.
  fullyParallel: true,
  // CI retries a failed test twice so one timing blip on the shared runner
  // does not fail the deploy; Playwright still reports it as flaky. Local
  // runs stay strict.
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['line'], ['github']] : 'list',
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    // Tests tagged @chromium-only check logic that does not depend on the engine
    // (state machines, redirects, markup), so WebKit skips them.
    { name: 'webkit-smoke', testMatch: /(?:site-smoke|hero-finds|gallery-accessibility|discovery|projects|travel-loading)\.spec\.cjs$/, grepInvert: /@chromium-only/, use: { browserName: 'webkit' } }
  ],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    // Every spec starts with the reader's "Hide map" choice stored. fixtures.cjs writes it,
    // since storageState here cost about half a second in every test.
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    // Recording a trace of every test cost about a fifth of the run. CI retries a failed
    // test, and that retry is traced; locally pass --trace on to the rerun.
    trace: 'on-first-retry'
  },
  webServer: {
    command: `node ../../preview-server.mjs ${port}`,
    url: `http://127.0.0.1:${port}/travel`,
    reuseExistingServer: false
  }
});
