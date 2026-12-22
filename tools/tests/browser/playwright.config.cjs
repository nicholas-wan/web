const { defineConfig } = require('@playwright/test');
// PW_PORT moves the preview server off 4321 when another checkout already
// serves there; reusing that server would test the other checkout's dist.
const port = process.env.PW_PORT || '4321';
// Balance elapsed time with four workers per runner. Playwright's --shard
// grouped the slow travel sweeps together. Files outside a and b always run
// in c, including new specs. Group a also uploads the Pages artifact.
// In December the median browser step took 201 / 169 / 333 seconds before
// moving discovery to a and travel loading and route photos to b.
// 22 Dec 2026: c had grown to 334 of 574 tests as new specs landed in it, and
// its browser step took 450 s (median of 20 runs) against 247 and 273. Work
// hunt and travel review moved to a; hero finds, prewed and journal covers to
// b. Weighted by each file's time in CI, the groups come to about 360 s each.
// Keep c the lightest group, since every new spec lands there.
const SPLITS = {
  a: ['travel', 'travel-navigation', 'discovery', 'discovery-mix', 'work-hunt', 'travel-review'],
  b: ['projects', 'internship-peek', 'travel-loading', 'journal-route-photos', 'hero-finds', 'prewed', 'journal-covers']
};
const files = names => `[\\\\/](?:${names.map(n => n.replace(/[-.]/g, '\\$&')).join('|')})\\.spec\\.cjs$`;
const split = process.env.PW_SPLIT;
if (split && !['a', 'b', 'c'].includes(split)) throw new Error(`PW_SPLIT must be a, b or c, not "${split}"`);
const testIgnore = !split ? [] : split === 'c' ? new RegExp(files([...SPLITS.a, ...SPLITS.b])) : new RegExp(`^(?!.*${files(SPLITS[split])})`);
module.exports = defineConfig({
  testDir: '.',
  testMatch: '*.spec.cjs',
  testIgnore,
  timeout: 120000,
  // Four everywhere: six failed one or two tests on every busy local run; four passed 3 of 3 in 142-147 s (15 Nov 2026).
  workers: 4,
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
    { name: 'webkit-smoke', testMatch: /(?:site-smoke|hero-finds|gallery-accessibility|discovery|projects|travel-loading)\.spec\.cjs$/, use: { browserName: 'webkit' } }
  ],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    // The pinned journal map (journal-map.js) shows by default from 1280px and draws tiles from
    // another host. Every spec starts with the reader's own "Hide map" choice stored, so pages
    // keep their built layout and stay off the network; journal-map.spec.cjs clears it.
    storageState: { cookies: [], origins: [{ origin: `http://127.0.0.1:${port}`, localStorage: [{ name: 'journal-map-hidden', value: '1' }] }] },
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: `node ../../preview-server.mjs ${port}`,
    url: `http://127.0.0.1:${port}/travel`,
    reuseExistingServer: !process.env.CI
  }
});
