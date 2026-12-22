// The shared test object: every spec requires this file instead of
// '@playwright/test'.
//
// The pinned journal map (journal-map.js) shows by default from 1280px and
// draws tiles from another host. Every test starts with the reader's own
// "Hide map" choice stored, so pages keep their built layout and stay off the
// network. The config used to store it through storageState, which opens a
// hidden page in every new context to write localStorage: about half a second
// per test (23 Dec 2026: 18 short tests took 25.7 s with it and 16.7 s
// without). An init script writes the same value before any page script runs.
// It writes once per tab, so a choice a test makes afterwards survives its
// reloads. A spec that sets its own storageState (journal-map.spec.cjs uses
// an empty one, to see the map as a new reader does) is left alone. Playwright
// merges test.use() options into newContext() after this wrapper is called,
// so the automatic fixture below reads the option and tells the wrapper.
const base = require('@playwright/test');

function hideJournalMap() {
  try {
    if (sessionStorage.getItem('pw-journal-map-seeded')) return;
    sessionStorage.setItem('pw-journal-map-seeded', '1');
    localStorage.setItem('journal-map-hidden', '1');
  } catch (error) {
    // about:blank and other opaque origins have no storage.
  }
}

let seed = true;

// While PW_RECORD names a file (quick.cjs --record sets it), note each of the
// site's own files a test asks for. quick.cjs turns that into
// test-resources.json, which picks the tests to run for a change. A missing
// address counts as the 404 page, which is what the reader is served.
function recordLoads(context) {
  let info;
  try { info = base.test.info(); } catch (error) { return; }
  const fs = require('fs');
  const origin = new URL(info.project.use.baseURL).origin;
  const seen = new Set();
  const note = pathname => {
    if (seen.has(pathname)) return;
    seen.add(pathname);
    fs.appendFileSync(process.env.PW_RECORD, JSON.stringify([info.titlePath[0], info.titlePath.slice(1), pathname]) + '\n');
  };
  context.on('request', request => {
    const url = new URL(request.url());
    if (url.origin === origin) note(url.pathname);
  });
  context.on('response', response => {
    if (response.status() === 404 && response.request().resourceType() === 'document' && new URL(response.url()).origin === origin) note('/404.html');
  });
}

const test = base.test.extend({
  browser: [async ({ browser }, use) => {
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (options, ...rest) => {
      const context = await newContext(options, ...rest);
      if (seed && (!options || options.storageState === undefined)) await context.addInitScript(hideJournalMap);
      if (process.env.PW_RECORD) recordLoads(context);
      return context;
    };
    await use(browser);
    browser.newContext = newContext;
  }, { scope: 'worker' }],
  journalMapChoice: [async ({ storageState }, use) => {
    seed = storageState === undefined;
    await use();
  }, { auto: true }]
});

module.exports = { ...base, test };
