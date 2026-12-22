// The quick browser run (23 Dec 2026): only the tests that load what changed.
//
//   node quick.cjs            run the tests for the files changed since origin/master
//   node quick.cjs --dry      print the choice without running anything
//   node quick.cjs --files assets/js/work-hunt.js work.html     choose for these files
//   node quick.cjs --base <ref>                                 compare with another commit
//   node quick.cjs --record   rerun Chromium and rewrite test-resources.json
//   Anything after "--" goes to Playwright (for example -- --project=chromium).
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
const flag = name => args.includes(name);
const valuesAfter = name => {
  const at = args.indexOf(name);
  if (at < 0) return null;
  const end = args.findIndex((value, index) => index > at && value.startsWith('--'));
  return args.slice(at + 1, end < 0 ? undefined : end);
};

const specFiles = () => fs.readdirSync(here).filter(name => name.endsWith('.spec.cjs')).sort();
const specHash = name => crypto.createHash('sha1').update(fs.readFileSync(path.join(here, name), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);
const playwright = (list, env) => spawnSync(process.execPath, [cli, 'test', ...list, ...extra], { cwd: here, stdio: 'inherit', env: { ...process.env, ...env } }).status;

// A request path as the built file it serves. Images are kept by folder: one
// source photo becomes several sizes and formats beside each other.
function builtFile(pathname) {
  let file = decodeURIComponent(pathname);
  if (file.endsWith('/')) file += 'index.html';
  else if (!path.posix.extname(file)) file += '.html';
  return /^\/images(?:-webp)?\//.test(file) ? path.posix.dirname(file) + '/' : file;
}

function record() {
  const log = path.join(os.tmpdir(), `pw-record-${process.pid}.jsonl`);
  fs.rmSync(log, { force: true });
  const status = playwright(['--project=chromium'], { PW_RECORD: log });
  if (status !== 0) {
    console.error('\nThe recording run failed, so test-resources.json was left as it was.');
    return status || 1;
  }
  const tests = {};
  for (const line of fs.readFileSync(log, 'utf8').split('\n').filter(Boolean)) {
    const [file, titles, pathname] = JSON.parse(line);
    (tests[`${file} › ${titles.join(' › ')}`] ||= new Set()).add(builtFile(pathname));
  }
  fs.rmSync(log, { force: true });
  const resources = [...new Set(Object.values(tests).flatMap(set => [...set]))].sort();
  const index = new Map(resources.map((name, at) => [name, at]));
  const out = { specs: Object.fromEntries(specFiles().map(name => [name, specHash(name)])), resources, tests: {} };
  for (const key of Object.keys(tests).sort()) out.tests[key] = [...tests[key]].map(name => index.get(name)).sort((a, b) => a - b);
  const text = '{\n"specs": ' + JSON.stringify(out.specs) + ',\n"resources": ' + JSON.stringify(out.resources) + ',\n"tests": {\n'
    + Object.entries(out.tests).map(([key, list]) => JSON.stringify(key) + ': ' + JSON.stringify(list)).join(',\n') + '\n}\n}\n';
  fs.writeFileSync(mapFile, text);
  console.log(`\nRecorded ${Object.keys(out.tests).length} tests and ${resources.length} files in test-resources.json.`);
  return 0;
}

const git = (...list) => execFileSync('git', list, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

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

// Some stylesheets are written into the page or fetched only on a cue, so no test asks for the file itself.
// The built pages still name it; those pages' tests count as loading it.
function pagesNaming(built) {
  const dist = path.join(root, 'dist');
  if (!/^\/(assets|vendor)\//.test(built) || !fs.existsSync(dist)) return [];
  return fs.readdirSync(dist).filter(name => name.endsWith('.html') && fs.readFileSync(path.join(dist, name), 'utf8').includes(built.slice(1))).map(name => '/' + name);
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
// Scripts the build writes into the pages instead of serving as files.
const INLINED = { 'assets/js/page-transitions.js': name => name === '/assets/js/main.js', 'assets/js/travel-seeds.js': name => name === '/travel.html' };

// What one changed file selects: { all }, { none }, { spec } or { match }, each with the reason shown.
// A match that no recorded test loads falls back to `unused` ('all' or 'none').
function ruleFor(file, base, explicit) {
  const name = path.posix.basename(file);
  if (file === 'tools/tests/browser/test-resources.json') return { none: 'the recording itself' };
  if (/^tools\/tests\/browser\/[^/]+\.spec\.cjs$/.test(file)) return { spec: name };
  if (/^tools\/tests\/[^/]+\.test\.cjs$/.test(file)) return { none: 'a unit test, which always runs' };
  if (/^(docs|\.claude|\.github)\//.test(file) || /\.(md|txt)$/i.test(file) || /^\.[a-z]+$/.test(file) || file === 'CNAME') return { none: 'not part of the built pages' };
  if (file.startsWith('tools/')) return { all: 'build, check or test tooling' };
  if (file === 'journals/_template.html') return { none: 'the template is not built' };
  if (/^journals\/travel_[^/]+\.html$/.test(file)) return { match: built => built === '/' + name || built === '/travel.html', why: 'this journal and the Travel page', unused: 'all' };
  if (file.startsWith('journals/')) return { match: built => built === '/' + file || built === '/travel.html' || journalPage(built), why: 'Travel and every journal', unused: 'all' };
  if (file.startsWith('partials/')) return PARTIALS[name] ? { match: PARTIALS[name], why: 'the pages built from this partial', unused: 'all' } : { all: 'a partial on every page' };
  if (/^[^/]+\.html$/.test(file)) return { match: built => built === '/' + file, why: 'this page', unused: 'all' };
  if (file === 'assets/css/custom.css') {
    const targets = explicit ? null : customCssTargets(base);
    if (!targets) return { all: 'the shared stylesheet' };
    return { match: withNamingPages(targets), why: targets.map(target => path.posix.basename(target)).join(', '), unused: 'all' };
  }
  if (INLINED[file]) return { match: INLINED[file], why: 'the pages it is written into', unused: 'all' };
  if (/^images(-webp)?\//.test(file)) return { match: built => built === '/' + path.posix.dirname(file) + '/', why: 'tests that load this image folder', unused: 'none' };
  if (/^(assets|vendor)\//.test(file)) return { match: withNamingPages(['/' + file]), why: 'tests that load it or a page naming it', unused: /\.(js|css|json|html|svg)$/.test(file) ? 'all' : 'none' };
  if (!file.includes('/')) return { match: built => built === '/' + file, why: 'tests that load it', unused: 'none' };
  return { all: 'not a file this script knows how to map' };
}

function choose() {
  if (!fs.existsSync(mapFile)) return { all: true, lines: ['test-resources.json is missing: run "node quick.cjs --record".'] };
  const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
  const loads = Object.entries(map.tests).map(([key, list]) => [key, list.map(at => map.resources[at])]);
  const explicit = valuesAfter('--files');
  let base = (valuesAfter('--base') || [])[0];
  if (!base && !explicit) {
    try { base = git('merge-base', 'HEAD', 'origin/master').trim(); } catch (error) { return { all: true, lines: ['origin/master is not known here, so everything runs.'] }; }
  }
  const files = explicit ? explicit.map(file => file.replace(/\\/g, '/')) : changedFiles(base);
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
  if (flag('--record')) return record();
  const choice = choose();
  console.log(choice.lines.join('\n'));
  if (choice.all) {
    console.log('\nRunning the whole browser suite.');
    return flag('--dry') ? 0 : playwright([], {});
  }
  if (!choice.specs.length && !choice.tests.length) {
    console.log('\nNo browser tests to run for this change.');
    return 0;
  }
  const whole = choice.specs.length ? `${choice.specs.length} whole spec${choice.specs.length === 1 ? '' : 's'}` : '';
  const some = choice.tests.length ? `${choice.tests.length} of ${choice.total} recorded tests` : '';
  console.log(`\nRunning ${[whole, some].filter(Boolean).join(' and ')}, in Chromium and where they apply in WebKit.`);
  if (flag('--dry')) {
    console.log([...choice.specs, ...choice.tests].join('\n'));
    return 0;
  }
  // Playwright's --test-list takes "file › title" lines; a bare file name selects the whole file.
  const list = path.join(os.tmpdir(), `pw-quick-${process.pid}.txt`);
  fs.writeFileSync(list, [...choice.specs, ...choice.tests].join('\n') + '\n');
  try { return playwright(['--test-list', list], {}); }
  finally { fs.rmSync(list, { force: true }); }
}

process.exit(main() || 0);
