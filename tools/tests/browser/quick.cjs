// The quick browser run (23 Dec 2026): only the tests that load what changed.
//
//   node quick.cjs            run the tests for the files changed since origin/master
//   node quick.cjs --dry      print the choice without running anything
//   node quick.cjs --files assets/js/work-hunt.js work.html     choose for these files
//   node quick.cjs --base <ref>                                 compare with another commit
//   node quick.cjs --record   rerun Chromium and rewrite test-resources.json
//   Outside --record, anything after "--" goes to Playwright (for example -- --project=chromium).
//
// The full suite takes about two minutes on this machine and is bound by its
// processor, so the wait before a push is cut by running less. CI still runs
// every test on every push and does not deploy if one fails.
//
// test-resources.json records, for each test, the site's own files it loaded
// in a Chromium run: pages, scripts, stylesheets, data and image folders
// (fixtures.cjs writes them while PW_RECORD is set). A changed source file
// maps to the built files it becomes, and a test runs when it loaded one.
// So a page's own file selects that page's tests, and a shared file selects
// the tests of every page that uses it.
//
// Whatever cannot be mapped runs the whole suite. A spec edited since the last
// recording runs whole, because its recorded loads may be stale; rerun
// --record after adding or changing tests to make the choice narrow again.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync, spawnSync } = require('child_process');

const here = __dirname;
const root = path.resolve(here, '..', '..', '..');
const mapFile = path.join(here, 'test-resources.json');
const cli = path.join(here, 'node_modules', '@playwright', 'test', 'cli.js');
const argv = process.argv.slice(2);
const split = argv.indexOf('--');
const extra = split < 0 ? [] : argv.slice(split + 1);
const args = split < 0 ? argv : argv.slice(0, split);

const specFiles = () => fs.readdirSync(here).filter(name => name.endsWith('.spec.cjs')).sort();
const specHash = name => crypto.createHash('sha1').update(fs.readFileSync(path.join(here, name), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);
const playwright = (list, env) => {
  const result = spawnSync(process.execPath, [cli, 'test', ...list, ...extra], {
    cwd: here, stdio: 'inherit', windowsHide: true, env: { ...process.env, ...env }
  });
  if (result.error) throw result.error;
  return result.status ?? 1; // A child killed by a signal has no exit code.
};

// A request path as the built file it serves. Images are kept by folder: one
// source photo becomes several sizes and formats beside each other.
function builtFile(pathname) {
  let file = decodeURIComponent(pathname);
  if (file.endsWith('/')) file += 'index.html';
  else if (!path.posix.extname(file)) file += '.html';
  return /^\/images(?:-webp)?\//.test(file) ? path.posix.dirname(file) + '/' : file;
}

function checkOptions(args, extra, split) {
  if (split) throw new Error('Unset PW_SPLIT for quick runs. Use npm test directly to reproduce one CI group.');
  if (args.includes('--record') && (extra.length || args.length !== 1)) {
    throw new Error('Recording needs the full Chromium suite. Use --record without filters.');
  }
  // Ignoring a misspelt option or a second --files used to leave a clean
  // checkout reporting success without running the requested checks.
  const options = {};
  for (let at = 0; at < args.length; at++) {
    const arg = args[at];
    if (arg === '--record') options.record = true;
    else if (arg === '--dry') options.dry = true;
    else if (arg === '--base') {
      if (options.base || !args[at + 1] || args[at + 1].startsWith('-')) throw new Error('--base needs exactly one revision.');
      options.base = args[++at];
    } else if (arg === '--files') {
      if (at + 1 === args.length || args[at + 1].startsWith('--')) throw new Error('--files needs at least one changed file.');
      options.files ||= [];
      while (at + 1 < args.length && !args[at + 1].startsWith('--')) {
        const file = args[++at].replace(/\\/g, '/');
        if (!file.trim()) throw new Error('Empty file name in --files.');
        options.files.push(path.posix.normalize(file));
      }
    } else throw new Error('Unknown quick argument ' + arg + '. Pass Playwright options after --.');
  }
  if (options.base && options.files) throw new Error('Choose either --base or --files.');
  return options;
}

const hashes = () => Object.fromEntries(specFiles().map(name => [name, specHash(name)]));
function record() {
  const specs = hashes();
  const log = path.join(os.tmpdir(), `pw-record-${process.pid}.jsonl`);
  const report = log + '.json';
  fs.rmSync(log, { force: true });
  try {
    const status = playwright(['--project=chromium', '--reporter=list,json'], { PW_RECORD: log, PLAYWRIGHT_JSON_OUTPUT_FILE: report });
    if (status !== 0) {
      console.error('\nThe recording run failed, so test-resources.json was left as it was.');
      return status;
    }
    if (JSON.stringify(hashes()) !== JSON.stringify(specs)) throw new Error('Specs changed during recording. Rerun quick:record.');
    return saveRecording(log, specs, JSON.parse(fs.readFileSync(report, 'utf8')).stats);
  } finally {
    fs.rmSync(log, { force: true });
    fs.rmSync(report, { force: true });
  }
}

// A spec can mix fixture tests with a plain Playwright test, or skip just
// one title. Checking only the file names would silently lose that test.
function checkCoverage(specs, tests, stats) {
  const keys = Object.keys(tests);
  const recorded = new Set(keys.map(key => key.split(' › ')[0]));
  const missing = Object.keys(specs).filter(file => !recorded.has(file));
  if (missing.length) throw new Error('No recorded loads for ' + missing.join(', ') + '. Check that each spec uses fixtures.cjs.');
  if (stats.skipped || stats.flaky || stats.unexpected || stats.expected !== keys.length) {
    throw new Error(`Incomplete recording: ${keys.length} unique tests, ${stats.expected} expected, ${stats.skipped} skipped, ${stats.flaky} flaky. Check fixtures.cjs and skipped tests.`);
  }
}

// Photos and game hands vary from run to run. Sorting the whole table
// renumbered hundreds of unchanged tests when one new folder appeared.
// Keep surviving indices, fill gaps, then append any new paths.
function resourceTable(paths, previous = []) {
  const pending = new Set(paths);
  const kept = previous.slice(0, pending.size).map(name => pending.delete(name) ? name : null);
  const added = [...pending].sort();
  let next = 0;
  const table = kept.map(name => name ?? added[next++]);
  return table.concat(added.slice(next));
}

function saveRecording(log, specs, stats) {
  const tests = {};
  for (const line of fs.readFileSync(log, 'utf8').split('\n').filter(Boolean)) {
    const [file, titles, paths] = JSON.parse(line);
    const files = tests[`${file} › ${titles.join(' › ')}`] ||= new Set();
    for (const pathname of paths) files.add(builtFile(pathname));
  }
  checkCoverage(specs, tests, stats);
  let previous;
  if (fs.existsSync(mapFile)) {
    // A fresh recording can also repair an interrupted write or merge.
    try {
      const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
      if (Array.isArray(map?.resources)) previous = map.resources;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  const resources = resourceTable(Object.values(tests).flatMap(set => [...set]), previous);
  const index = new Map(resources.map((name, at) => [name, at]));
  const out = { specs, resources, tests: {} };
  for (const key of Object.keys(tests).sort()) out.tests[key] = [...tests[key]].map(name => index.get(name)).sort((a, b) => a - b);
  const text = '{\n"specs": ' + JSON.stringify(out.specs) + ',\n"resources": ' + JSON.stringify(out.resources) + ',\n"tests": {\n'
    + Object.entries(out.tests).map(([key, list]) => JSON.stringify(key) + ': ' + JSON.stringify(list)).join(',\n') + '\n}\n}\n';
  fs.writeFileSync(mapFile, text);
  console.log(`\nRecorded ${Object.keys(out.tests).length} tests and ${resources.length} files in test-resources.json.`);
  return 0;
}

const git = (...list) => execFileSync('git', list, { cwd: root, windowsHide: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

function changedFiles(base) {
  const tracked = git('diff', '--name-only', '--no-renames', '-z', base).split('\0');
  const untracked = git('ls-files', '--others', '--exclude-standard', '-z').split('\0');
  return [...new Set([...tracked, ...untracked].filter(Boolean))].sort();
}

// custom.css is cut into one stylesheet per route between "Route bundle"
// markers (the table is in tools/site/build.ps1). Only the bundles whose
// lines changed count; lines outside every block stay in custom.css itself.
function customCssTargets(base) {
  const source = fs.readFileSync(path.join(root, 'assets/css/custom.css'), 'utf8').split('\n');
  const bundleOf = {};
  for (const match of fs.readFileSync(path.join(root, 'tools/site/build.ps1'), 'utf8').matchAll(/Bundle = '([^']+)'; Name = '([^']+)'/g)) bundleOf[match[2]] = match[1];
  const owner = [];
  let open = null;
  source.forEach((line, at) => {
    const mark = line.match(/Route bundle: ([a-z0-9-]+):(start|end)/);
    if (mark && mark[2] === 'start') open = mark[1];
    owner[at + 1] = open;
    if (mark && mark[2] === 'end') open = null;
  });
  const targets = new Set();
  const diff = git('diff', '-U0', '--no-renames', base, '--', 'assets/css/custom.css');
  // A removed boundary can change the old bundle as well as its new neighbour.
  if (/^[+-].*Route bundle:/m.test(diff)) return null;
  for (const hunk of diff.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(hunk[1]), count = hunk[2] === undefined ? 1 : Number(hunk[2]);
    // A pure deletion names the line before the gap; take both sides of it.
    const from = count ? start : Math.max(start, 1), to = count ? start + count - 1 : Math.min(start + 1, source.length);
    for (let line = from; line <= to; line += 1) {
      const name = owner[line];
      if (name && !bundleOf[name]) return null;
      targets.add('/assets/css/' + (name ? bundleOf[name] : 'custom.css'));
    }
  }
  return targets.size ? [...targets] : null;
}

// Inline styles, lazy scripts and offscreen images may never be requested.
// Include the tests of built pages that name them.
let pages;
function pagesNaming(built) {
  const dist = path.join(root, 'dist');
  if (!/^\/(assets|vendor|images)\//.test(built) || !fs.existsSync(dist)) return [];
  // The build is fixed for this invocation. Read each page once even if a
  // patch touches several scripts and route bundles.
  pages ??= fs.readdirSync(dist).filter(name => name.endsWith('.html'))
    .map(name => ['/' + name, fs.readFileSync(path.join(dist, name), 'utf8')]);
  return pages.filter(([, html]) => html.includes(built.slice(1))).map(([name]) => name);
}
function withNamingPages(targets) {
  const all = new Set(targets);
  for (const target of targets) pagesNaming(target).forEach(page => all.add(page));
  return built => all.has(built);
}
const journalPage = name => /^\/travel_[^/]+\.html$/.test(name);
const PARTIALS = {
  'travel-journal.html': journalPage,
  'travel-chronology.html': name => name === '/travel.html',
  'travel-shortcuts.html': name => name === '/travel.html',
  'experience-redirect.html': name => name === '/experience.html',
  'skills-redirect.html': name => name === '/skills.html'
};
// build.ps1 inlines transitions even on the albums, which do not load main.js.
// photo-detective.ps1 also copies the atlas projection and recolours its map.
const gamePage = name => name === '/play/index.html';
const travelPage = name => name === '/travel.html';
const INLINED = {
  'assets/js/page-transitions.js': name => /^\/[^/]+\.html$/.test(name),
  'assets/js/travel-seeds.js': travelPage,
  'journals/explore-themes.json': travelPage
};

// build.ps1 extracts the marked block into Home's canvas-background.js.
// Compare both sides, including deletions. Missing, repeated or moved
// boundaries must not hide a change to the shared script.
function canvasOnly(before, after) {
  const pattern = /\/\*Canvas\*\/[\s\S]*?\/\*Canvas end\*\//;
  const shared = text => {
    const parts = text.split(pattern);
    if (parts.length !== 2 || parts.some(part => /\/\*Canvas(?: end)?\*\//.test(part))) return null;
    return parts;
  };
  const a = shared(before), b = shared(after);
  return !!(a && b && a[0] === b[0] && a[1] === b[1] && before !== after);
}

// What one changed file selects: { all }, { none }, { spec } or { match }, each with the reason shown.
// A match that no recorded test loads falls back to `unused` ('all' or 'none').
function ruleFor(file, base, explicit) {
  const name = path.posix.basename(file);
  if (file === 'tools/tests/browser/test-resources.json') return { none: 'the recording itself' };
  if (/^tools\/tests\/browser\/[^/]+\.spec\.cjs$/.test(file)) return { spec: name };
  if (/^tools\/tests\/[^/]+\.test\.cjs$/.test(file)) return { none: 'a unit test, which always runs' };
  if (/^(docs|\.claude|\.github)\//.test(file) || /\.(md|txt)$/i.test(file) || /^\.[a-z]+$/.test(file) || file === 'CNAME') return { none: 'not part of the built pages' };
  // These inputs are bundled, so a browser never requests the source name.
  // Select the whole court even if nobody opened the lazy module while recording.
  const replay = /^assets\/js\/squash-replay\/(camera|controls|evidence|film|match|paint|save)\.js$/.test(file);
  const opening = file === 'assets/js/squash-replay/camera.js' || /^assets\/js\/squash-opening\/(surface|stadium|rig|opening)\.js$/.test(file);
  const duo = /^tools\/squash-duo\/(chat\.js|lobby\.js|match\.js|make\.mjs)$/.test(file);
  if (replay || opening || duo) {
    if (!fs.existsSync(path.join(root, file))) return { all: 'removed squash bundle input' };
    const targets = ['/squash.html'];
    if (replay) targets.push('/assets/js/squash-replay.js');
    if (opening) targets.push('/assets/js/squash-opening.js');
    if (duo) targets.push('/assets/js/squash-duo.js');
    return { match: withNamingPages(targets), why: 'the squash page and its generated scripts', unused: 'all' };
  }
  if (file.startsWith('assets/js/squash-opening/')) return { all: 'unknown opening input' };
  if (file.startsWith('assets/js/squash-replay/')) return { all: 'unknown replay input' };
  if (file.startsWith('tools/')) return { all: 'build, check or test tooling' };
  if (file === 'journals/_template.html') return { none: 'the template is not built' };
  if (INLINED[file]) return { match: INLINED[file], why: 'the pages it is written into', unused: 'all' };
  if (/^journals\/(photo-tags|tag-vocabulary|explore-covers)\.json$/.test(file)) {
    return { match: built => travelPage(built) || gamePage(built) || built === '/assets/data/photo-index.json', why: 'Travel search and the photo deck', unused: 'all' };
  }
  if (/^journals\/maps\/travel_[^/]+\.json$/.test(file)) {
    const page = '/' + name.replace(/\.json$/, '.html');
    return { match: built => built === page || built === '/assets/data/maps/' + name || gamePage(built), why: 'this journal map and the photo deck', unused: 'all' };
  }
  if (/^journals\/travel_[^/]+\.html$/.test(file)) return { match: built => built === '/' + name || built === '/travel.html' || gamePage(built), why: 'this journal, Travel and the photo deck', unused: 'all' };
  if (file.startsWith('journals/')) return { match: built => built === '/' + file || built === '/travel.html' || journalPage(built) || gamePage(built), why: 'Travel, every journal and the photo deck', unused: 'all' };
  if (file.startsWith('partials/')) return PARTIALS[name] ? { match: PARTIALS[name], why: 'the pages built from this partial', unused: 'all' } : { all: 'a partial on every page' };
  if (/^[^/]+\.html$/.test(file)) return { match: built => built === '/' + file, why: 'this page', unused: 'all' };
  if (file === 'assets/css/custom.css') {
    const targets = explicit ? null : customCssTargets(base);
    if (!targets) return { all: 'the shared stylesheet' };
    return { match: withNamingPages(targets), why: targets.map(target => path.posix.basename(target)).join(', '), unused: 'all' };
  }
  if (file === 'assets/js/main.js' && !explicit && base &&
      canvasOnly(git('show', base + ':' + file), fs.readFileSync(path.join(root, file), 'utf8'))) {
    return { match: built => built === '/index.html' || built === '/assets/js/canvas-background.js', why: 'only the homepage canvas changed', unused: 'all' };
  }
  if (file === 'assets/photo-detective/contours.svg') return { match: built => built === '/travel.html' || built === '/play/contours.svg' || gamePage(built), why: 'the game and its invitation on Travel', unused: 'all' };
  if (file.startsWith('assets/photo-detective/')) return { match: gamePage, why: 'Photo Detective', unused: 'all' };
  if (file.startsWith('vendor/maplibre-gl/')) return { match: withNamingPages(['/assets/' + file]), why: 'journals using MapLibre', unused: 'all' };
  if (file === 'assets/js/travel-map.js') return { match: withNamingPages(['/' + file, '/play/index.html']), why: 'the atlas and the game projection', unused: 'all' };
  if (/^images(-webp)?\//.test(file)) {
    // Both source trees publish under /images/.
    const image = '/' + file.replace(/^images-webp\//, 'images/');
    const folder = path.posix.dirname(image) + '/';
    // A recording sees just one random hand, not every possible game photo.
    const targets = [folder, ...pagesNaming(image)];
    if (image.startsWith('/images/travel/')) targets.push('/play/index.html');
    return { match: built => targets.includes(built), why: 'the image folder, referring pages and any travel deck', unused: 'none' };
  }
  if (/^(assets|vendor)\//.test(file)) return { match: withNamingPages(['/' + file]), why: 'tests that load it or a page naming it', unused: /\.(js|css|json|html|svg)$/.test(file) ? 'all' : 'none' };
  if (!file.includes('/')) return { match: built => built === '/' + file, why: 'tests that load it', unused: 'none' };
  return { all: 'not a file this script knows how to map' };
}

function choose({ files: explicit, base }) {
  if (!fs.existsSync(mapFile)) return { all: true, lines: ['test-resources.json is missing: run "node quick.cjs --record".'] };
  const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
  const loads = Object.entries(map.tests).map(([key, list]) => [key, list.map(at => map.resources[at])]);
  if (!base && !explicit) {
    try { base = git('merge-base', 'HEAD', 'origin/master').trim(); } catch (error) { return { all: true, lines: ['origin/master is not known here, so everything runs.'] }; }
  }
  const files = explicit || changedFiles(base);
  const lines = [explicit ? 'Files given:' : `Changed since ${base.slice(0, 8)} (${files.length} file${files.length === 1 ? '' : 's'}):`];
  const tests = new Set(), specs = new Set();
  let all = false;
  const stale = specFiles().filter(name => map.specs[name] !== specHash(name));
  for (const file of files) {
    const rule = ruleFor(file, base, Boolean(explicit));
    let note;
    if (rule.none) note = `no browser tests (${rule.none})`;
    else if (rule.all) { all = true; note = `the whole suite (${rule.all})`; }
    else if (rule.spec) { specs.add(rule.spec); note = 'this spec, whole'; }
    else {
      const hit = loads.filter(([, built]) => built.some(rule.match)).map(([key]) => key);
      if (hit.length) { hit.forEach(key => tests.add(key)); note = `${hit.length} test${hit.length === 1 ? '' : 's'} (${rule.why})`; }
      else if (rule.unused === 'all') { all = true; note = 'the whole suite (no recorded test loads it, so it cannot be narrowed)'; }
      else note = 'no browser tests (no recorded test loads it)';
    }
    lines.push(`  ${file}  ->  ${note}`);
  }
  if (!files.length) lines.push('  nothing');
  // Stale specs matter only when something else already asks for tests.
  if (!all && (tests.size || specs.size)) {
    const added = stale.filter(name => !specs.has(name));
    added.forEach(name => specs.add(name));
    if (added.length) lines.push(`Changed since the last recording, so run whole: ${added.join(', ')}. "node quick.cjs --record" narrows this again.`);
  }
  const picked = [...tests].filter(key => !specs.has(key.split(' › ')[0]));
  return { all, lines, specs: [...specs].sort(), tests: picked.sort(), total: loads.length };
}

function main() {
  const options = checkOptions(args, extra, process.env.PW_SPLIT);
  if (options.record) return record();
  const choice = choose(options);
  console.log(choice.lines.join('\n'));
  if (choice.all) {
    console.log('\nRunning the whole browser suite.');
    return options.dry ? 0 : playwright([], {});
  }
  if (!choice.specs.length && !choice.tests.length) {
    console.log('\nNo browser tests to run for this change.');
    return 0;
  }
  const whole = choice.specs.length ? `${choice.specs.length} whole spec${choice.specs.length === 1 ? '' : 's'}` : '';
  const some = choice.tests.length ? `${choice.tests.length} of ${choice.total} recorded tests` : '';
  console.log(`\nRunning ${[whole, some].filter(Boolean).join(' and ')}, in Chromium and where they apply in WebKit.`);
  if (options.dry) {
    console.log([...choice.specs, ...choice.tests].join('\n'));
    return 0;
  }
  // Playwright's --test-list takes "file › title" lines; a bare file name selects the whole file.
  const list = path.join(os.tmpdir(), `pw-quick-${process.pid}.txt`);
  fs.writeFileSync(list, [...choice.specs, ...choice.tests].join('\n') + '\n');
  try { return playwright(['--test-list', list], {}); }
  finally { fs.rmSync(list, { force: true }); }
}

if (require.main === module) process.exitCode = main();
module.exports = { builtFile, canvasOnly, checkOptions, checkCoverage, resourceTable, ruleFor };
